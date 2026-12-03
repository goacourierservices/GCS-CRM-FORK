import { Hono } from 'hono';
import { z } from 'zod';
import {
  complaintSubmissionSchema,
  feedbackSchema,
  formatInIST,
  normalizeEmail,
  parseAndValidatePhone,
  SUPPORTED_COUNTRY_CODES,
} from '@gcs/shared';
import type { HonoVariables } from '../types.js';
import { generateNextTicketNumber } from '../services/ticketNumberService.js';
import { calculateSlaDeadlines } from '../services/slaService.js';
import { queueNotification } from '../services/notificationService.js';
import { maskPhoneNumber, sendWhatsAppOtp } from '../services/whatsappService.js';
import { recordAuditLog } from '../services/auditService.js';
import {
  createSignedDownloadPath,
  getAttachmentConfig,
  saveValidatedAttachments,
  validateAttachments,
  type UploadedFileInput,
} from '../services/attachmentService.js';
import { generateOtpCode, sha256Hex, signJwt, verifyAttachmentToken } from '../lib/crypto.js';
import { generateTicketReferencePdf, loadTicketClosureData } from '../services/closurePdfService.js';
import { requireCustomerTrackAuth } from '../middleware/auth.js';

export const publicRoutes = new Hono<{ Variables: HonoVariables }>();

publicRoutes.get('/config', async (c) => {
  const db = c.get('db');
  const env = c.get('env');

  const [branding, attachmentCfg, categories, subcategories, settingsRows] = await Promise.all([
    db.queryOne<{ value: Record<string, unknown> }>(`SELECT value FROM system_settings WHERE key = 'branding'`),
    getAttachmentConfig(db),
    db.query<{ id: string; name: string; description: string | null }>(
      `SELECT id, name, description FROM categories WHERE is_active = TRUE ORDER BY sort_order ASC, name ASC`
    ),
    db.query<{ id: string; category_id: string; name: string }>(
      `SELECT id, category_id, name FROM subcategories WHERE is_active = TRUE ORDER BY sort_order ASC, name ASC`
    ),
    db.queryOne<{ value: Record<string, unknown> }>(`SELECT value FROM system_settings WHERE key = 'ticket_policy'`),
  ]);

  const subsByCat = new Map<string, Array<{ id: string; name: string }>>();
  for (const s of subcategories) {
    const arr = subsByCat.get(s.category_id) ?? [];
    arr.push({ id: s.id, name: s.name });
    subsByCat.set(s.category_id, arr);
  }

  const brandingValue: Record<string, unknown> = { ...(branding?.value ?? {}) };
  if (env.GCS_SUPPORT_EMAIL_EXPLICIT) {
    brandingValue.supportEmail = env.GCS_SUPPORT_EMAIL;
  }
  if (env.GCS_SUPPORT_PHONE) {
    brandingValue.supportPhone = env.GCS_SUPPORT_PHONE;
  }
  if (env.GCS_MANAGEMENT_EMAIL_EXPLICIT) {
    brandingValue.managementEmail = env.GCS_MANAGEMENT_EMAIL;
  }

  return c.json({
    branding: brandingValue,
    attachments: attachmentCfg,
    ticketPolicy: settingsRows?.value ?? {},
    realtimeUrl: env.NEON_REALTIME_URL || null,
    countryCodes: SUPPORTED_COUNTRY_CODES,
    categories: categories.map((cat) => ({
      id: cat.id,
      name: cat.name,
      description: cat.description,
      subcategories: subsByCat.get(cat.id) ?? [],
    })),
  });
});

publicRoutes.post('/tickets/check-duplicate', async (c) => {
  const db = c.get('db');
  const body = await c.req.json().catch(() => ({}));
  const email = typeof body.email === 'string' ? normalizeEmail(body.email) : '';
  const trackingNumber = typeof body.trackingNumber === 'string' ? body.trackingNumber.trim() : '';

  if (!email) return c.json({ hasPotentialDuplicate: false, matches: [] });

  const matches = await db.query<{
    ticket_number: string;
    subject: string;
    status: string;
    created_at: string;
  }>(
    `SELECT t.ticket_number, t.subject, t.status, t.created_at
     FROM tickets t
     JOIN customers cust ON cust.id = t.customer_id
     WHERE cust.email = $1
       AND t.created_at > NOW() - INTERVAL '7 days'
       AND ($2 = '' OR LOWER(COALESCE(t.tracking_number, '')) = LOWER($2))
     ORDER BY t.created_at DESC
     LIMIT 3`,
    [email, trackingNumber]
  );

  return c.json({
    hasPotentialDuplicate: matches.length > 0,
    matches: matches.map((m) => ({
      ticketNumber: m.ticket_number,
      subject: m.subject,
      status: m.status,
      createdAt: m.created_at,
    })),
  });
});

publicRoutes.post('/tickets', async (c) => {
  const db = c.get('db');
  const env = c.get('env');
  const storage = c.get('storage');
  const rateLimiter = c.get('rateLimiter');
  const ip = c.get('clientIp');

  const rl = rateLimiter.check(`submit:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return c.json({ error: `Submission rate limit reached. Please wait ${rl.resetInSeconds} seconds.` }, 429);
  }

  const contentType = c.req.header('content-type') || '';
  let fields: Record<string, unknown> = {};
  const files: UploadedFileInput[] = [];

  if (contentType.includes('multipart/form-data')) {
    const form = await c.req.formData();
    fields = {
      customerName: form.get('customerName'),
      phoneCountryCode: form.get('phoneCountryCode') || '+91',
      phone: form.get('phone'),
      email: form.get('email'),
      trackingNumber: form.get('trackingNumber') || undefined,
      categoryId: form.get('categoryId'),
      subcategoryId: form.get('subcategoryId') || undefined,
      subject: form.get('subject'),
      description: form.get('description'),
      confirmDuplicate: form.get('confirmDuplicate') === 'true',
      website: form.get('website') || undefined,
    };

    for (const entry of form.getAll('attachments')) {
      if (entry && typeof entry === 'object' && 'arrayBuffer' in entry) {
        const fileObj = entry as File;
        if (fileObj.size > 0 || fileObj.name) {
          files.push({
            filename: fileObj.name || 'attachment',
            bytes: new Uint8Array(await fileObj.arrayBuffer()),
          });
        }
      }
    }
  } else {
    fields = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  }

  // Honeypot spam guard
  if (typeof fields.website === 'string' && fields.website.trim().length > 0) {
    return c.json({ error: 'Spam check triggered.' }, 400);
  }

  const parsed = complaintSubmissionSchema.safeParse(fields);
  if (!parsed.success) {
    return c.json(
      {
        error: 'Please check the form fields and fix validation errors.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      400
    );
  }

  const phoneCheck = parseAndValidatePhone(parsed.data.phone, parsed.data.phoneCountryCode);
  if (!phoneCheck.valid) {
    return c.json(
      {
        error: phoneCheck.error || 'Invalid mobile number.',
        fieldErrors: { phone: [phoneCheck.error || 'Invalid mobile number.'] },
      },
      400
    );
  }

  // Validate category & optional subcategory
  const category = await db.queryOne<{ id: string; name: string; default_department_id: string | null }>(
    `SELECT id, name, default_department_id FROM categories WHERE id = $1 AND is_active = TRUE`,
    [parsed.data.categoryId]
  );
  if (!category) {
    return c.json({ error: 'Selected complaint category does not exist or is inactive.' }, 400);
  }

  if (parsed.data.subcategoryId) {
    const sub = await db.queryOne<{ id: string }>(
      `SELECT id FROM subcategories WHERE id = $1 AND category_id = $2 AND is_active = TRUE`,
      [parsed.data.subcategoryId, category.id]
    );
    if (!sub) {
      return c.json({ error: 'Selected subcategory does not belong to the chosen category.' }, 400);
    }
  }

  // Validate attachment content via magic bytes
  const fileCheck = await validateAttachments(db, files);
  if (!fileCheck.valid) {
    return c.json({ error: fileCheck.error }, 400);
  }

  // Soft duplicate warning if not yet confirmed
  if (!parsed.data.confirmDuplicate) {
    const recentDup = await db.queryOne<{ ticket_number: string }>(
      `SELECT t.ticket_number
       FROM tickets t
       JOIN customers c ON c.id = t.customer_id
       WHERE c.email = $1
         AND LOWER(t.subject) = LOWER($2)
         AND t.created_at > NOW() - INTERVAL '24 hours'
       LIMIT 1`,
      [parsed.data.email, parsed.data.subject]
    );
    if (recentDup) {
      return c.json(
        {
          code: 'POTENTIAL_DUPLICATE',
          duplicateTicketNumber: recentDup.ticket_number,
          error: `A similar complaint (${recentDup.ticket_number}) was recently submitted. Submit again only if this is a separate issue.`,
        },
        409
      );
    }
  }

  const deadlines = await calculateSlaDeadlines(db, 'NORMAL', new Date());

  // Atomic transaction (SRS Section 4.5 & 20.2)
  const created = await db.transaction(async (tx) => {
    const existingCustomer = await tx.queryOne<{ id: string }>(
      `SELECT id FROM customers WHERE email = $1 AND full_phone = $2`,
      [parsed.data.email, phoneCheck.fullPhone]
    );

    let customerId = existingCustomer?.id;
    if (customerId) {
      await tx.execute(`UPDATE customers SET full_name = $2, updated_at = NOW() WHERE id = $1`, [
        customerId,
        parsed.data.customerName,
      ]);
    } else {
      const custRow = await tx.queryOne<{ id: string }>(
        `INSERT INTO customers (full_name, phone_country_code, phone_number, full_phone, email)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [
          parsed.data.customerName,
          phoneCheck.countryCode,
          phoneCheck.nationalNumber,
          phoneCheck.fullPhone,
          parsed.data.email,
        ]
      );
      customerId = custRow!.id;
    }

    const ticketNumber = await generateNextTicketNumber(tx, new Date(), env.APP_TIMEZONE);

    const ticketRow = await tx.queryOne<{ id: string; created_at: string }>(
      `INSERT INTO tickets (
         ticket_number, customer_id, tracking_number, category_id, subcategory_id,
         subject, description, priority, status, department_id, first_response_due_at, due_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'NORMAL', 'NEW', $8, $9, $10)
       RETURNING id, created_at`,
      [
        ticketNumber,
        customerId,
        parsed.data.trackingNumber ?? null,
        category.id,
        parsed.data.subcategoryId ?? null,
        parsed.data.subject,
        parsed.data.description,
        category.default_department_id,
        deadlines.firstResponseDueAt.toISOString(),
        deadlines.dueAt.toISOString(),
      ]
    );

    const ticketId = ticketRow!.id;

    await tx.execute(
      `INSERT INTO status_history (ticket_id, from_status, to_status, changed_by_type, changed_by_name, reason)
       VALUES ($1, NULL, 'NEW', 'CUSTOMER', $2, 'Complaint submitted via Customer Portal')`,
      [ticketId, parsed.data.customerName]
    );

    const savedFiles = await saveValidatedAttachments({
      tx,
      storage,
      ticketId,
      uploadedByType: 'CUSTOMER',
      isPrivate: false,
      files,
      detectedTypes: fileCheck.detectedTypes ?? [],
    });

    await recordAuditLog(tx, {
      actorType: 'CUSTOMER',
      actorId: customerId,
      actorName: parsed.data.customerName,
      action: 'TICKET_CREATED',
      entityType: 'ticket',
      entityId: ticketId,
      ipAddress: ip,
      details: { ticketNumber, category: category.name, attachmentCount: savedFiles.length },
    });

    return {
      ticketId,
      ticketNumber,
      customerId,
      createdAt: ticketRow!.created_at,
      attachments: savedFiles,
    };
  });

  // Queue notifications AFTER ticket commit (SRS Section 5.5)
  const branding = await db.queryOne<{ value: { supportEmail?: string; supportPhone?: string } }>(
    `SELECT value FROM system_settings WHERE key = 'branding'`
  );
  const supportEmail =
    (env.GCS_SUPPORT_EMAIL_EXPLICIT ? env.GCS_SUPPORT_EMAIL : branding?.value?.supportEmail) ||
    env.GCS_SUPPORT_EMAIL;
  const supportPhone = env.GCS_SUPPORT_PHONE || branding?.value?.supportPhone || '+91 832 270 0000';
  const createdAtIST = formatInIST(created.createdAt);

  await queueNotification(db, env, {
    ticketId: created.ticketId,
    eventType: 'NEW_TICKET',
    templateKey: 'CUSTOMER_ACK',
    recipientEmail: parsed.data.email,
    recipientName: parsed.data.customerName,
    idempotencyKey: `new-ticket-cust-${created.ticketId}`,
    variables: {
      customerName: parsed.data.customerName,
      ticketNumber: created.ticketNumber,
      createdAtIST,
      categoryName: category.name,
      subject: parsed.data.subject,
      trackingNumber: parsed.data.trackingNumber || 'Not provided',
      trackUrl: `${env.APP_URL}/track?ticket=${encodeURIComponent(created.ticketNumber)}`,
      supportEmail,
      supportPhone,
    },
  });

  await queueNotification(db, env, {
    ticketId: created.ticketId,
    eventType: 'NEW_TICKET',
    templateKey: 'INTERNAL_NEW_TICKET',
    recipientEmail: supportEmail,
    recipientName: 'GCS Support Inbox',
    idempotencyKey: `new-ticket-staff-${created.ticketId}`,
    variables: {
      ticketNumber: created.ticketNumber,
      customerName: parsed.data.customerName,
      customerPhone: phoneCheck.fullPhone,
      customerEmail: parsed.data.email,
      trackingNumber: parsed.data.trackingNumber || 'Not provided',
      categoryName: category.name,
      subject: parsed.data.subject,
      description: parsed.data.description,
      createdAtIST,
      staffUrl: `${env.APP_URL}/staff/tickets/${created.ticketId}`,
    },
  });

  return c.json(
    {
      ticketId: created.ticketId,
      ticketNumber: created.ticketNumber,
      status: 'NEW',
      createdAt: created.createdAt,
      createdAtIST,
      attachments: created.attachments,
    },
    201
  );
});

// OTP Request for Customer Ticket Tracking (SRS Section 11)
publicRoutes.post('/track/request-otp', async (c) => {
  const db = c.get('db');
  const env = c.get('env');
  const rateLimiter = c.get('rateLimiter');
  const ip = c.get('clientIp');

  const rl = rateLimiter.check(`otp-req:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return c.json({ error: `Too many OTP requests. Retry in ${rl.resetInSeconds}s.` }, 429);
  }

  const schema = z.object({
    ticketNumber: z.string().trim().min(5),
    contact: z.string().trim().min(4),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: 'Ticket number and registered email or mobile number are required.' }, 400);
  }

  const ticketNum = parsed.data.ticketNumber.toUpperCase();
  const contactInput = parsed.data.contact.trim();

  const row = await db.queryOne<{
    ticket_id: string;
    ticket_number: string;
    customer_id: string;
    customer_name: string;
    customer_email: string;
    full_phone: string;
    phone_number: string;
  }>(
    `SELECT t.id AS ticket_id, t.ticket_number, c.id AS customer_id, c.full_name AS customer_name,
            c.email AS customer_email, c.full_phone, c.phone_number
     FROM tickets t
     JOIN customers c ON c.id = t.customer_id
     WHERE UPPER(t.ticket_number) = $1`,
    [ticketNum]
  );

  if (!row) {
    return c.json({ error: 'Ticket not found or contact details do not match.' }, 404);
  }

  const isEmail = contactInput.includes('@');
  const normalizedInput = isEmail ? normalizeEmail(contactInput) : contactInput.replace(/[\s\-().]/g, '');
  const strippedInputDigits = normalizedInput.replace(/^\+/, '');
  const matchesEmail = isEmail && row.customer_email === normalizedInput;
  const matchesPhone =
    !isEmail &&
    (row.full_phone === normalizedInput ||
      row.phone_number === normalizedInput ||
      `+91${row.phone_number}` === normalizedInput ||
      row.full_phone.replace(/^\+/, '') === strippedInputDigits);

  if (!matchesEmail && !matchesPhone) {
    await recordAuditLog(db, {
      actorType: 'ANONYMOUS',
      action: 'TRACK_OTP_CONTACT_MISMATCH',
      entityType: 'ticket',
      entityId: row.ticket_id,
      ipAddress: ip,
    });
    return c.json({ error: 'Ticket not found or contact details do not match.' }, 404);
  }

  const otp = generateOtpCode();
  const otpHash = await sha256Hex(`${row.ticket_id}:${otp}`);
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();

  const challenge = await db.queryOne<{ id: string }>(
    `INSERT INTO otp_challenges (ticket_id, channel, destination, otp_hash, expires_at)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [
      row.ticket_id,
      isEmail ? 'EMAIL' : 'PHONE',
      isEmail ? row.customer_email : row.full_phone,
      otpHash,
      expiresAt,
    ]
  );

  if (isEmail) {
    // Send OTP to registered email (Gmail SMTP / Email Service)
    const emailDispatch = await queueNotification(db, env, {
      ticketId: row.ticket_id,
      eventType: 'OTP_VERIFICATION',
      templateKey: 'OTP_VERIFICATION',
      recipientEmail: row.customer_email,
      recipientName: row.customer_name,
      idempotencyKey: `otp-${challenge!.id}`,
      variables: {
        customerName: row.customer_name,
        ticketNumber: row.ticket_number,
        otpCode: otp,
      },
    });

    if (!emailDispatch.sent) {
      await db.execute(`DELETE FROM otp_challenges WHERE id = $1`, [challenge!.id]);
      await recordAuditLog(db, {
        actorType: 'SYSTEM',
        action: 'TRACK_OTP_EMAIL_FAILED',
        entityType: 'ticket',
        entityId: row.ticket_id,
        ipAddress: ip,
        details: { error: emailDispatch.error, unconfigured: emailDispatch.unconfigured },
      });
      return c.json(
        {
          error: emailDispatch.unconfigured
            ? 'Email verification service is not configured yet. Please contact support or verify via your registered WhatsApp number.'
            : 'Unable to send verification email right now. Please try again shortly.',
        },
        emailDispatch.unconfigured ? 503 : 502
      );
    }

    const maskedEmail = row.customer_email.replace(/(^.).*(@.*$)/, '$1***$2');
    return c.json({
      challengeId: challenge!.id,
      channel: 'EMAIL',
      maskedDestination: maskedEmail,
      expiresInSeconds: 600,
    });
  }

  // Mobile number entered -> deliver OTP on WhatsApp
  const waResult = await sendWhatsAppOtp(env, {
    toPhone: row.full_phone,
    customerName: row.customer_name,
    ticketNumber: row.ticket_number,
    otpCode: otp,
  });

  if (!waResult.sent) {
    await db.execute(`DELETE FROM otp_challenges WHERE id = $1`, [challenge!.id]);
    await recordAuditLog(db, {
      actorType: 'SYSTEM',
      action: 'TRACK_OTP_WHATSAPP_FAILED',
      entityType: 'ticket',
      entityId: row.ticket_id,
      ipAddress: ip,
      details: { provider: waResult.provider, error: waResult.error },
    });
    return c.json(
      {
        error:
          waResult.provider === 'unconfigured'
            ? 'WhatsApp OTP service is not configured yet. Please verify using your registered email address.'
            : 'Unable to send WhatsApp verification code right now. Please try again or verify using your registered email.',
      },
      waResult.provider === 'unconfigured' ? 503 : 502
    );
  }

  await recordAuditLog(db, {
    actorType: 'SYSTEM',
    action: 'TRACK_OTP_WHATSAPP_SENT',
    entityType: 'ticket',
    entityId: row.ticket_id,
    ipAddress: ip,
    details: { provider: waResult.provider },
  });

  return c.json({
    challengeId: challenge!.id,
    channel: 'WHATSAPP',
    maskedDestination: maskPhoneNumber(row.full_phone),
    expiresInSeconds: 600,
  });
});

publicRoutes.post('/track/verify-otp', async (c) => {
  const db = c.get('db');
  const env = c.get('env');
  const ip = c.get('clientIp');

  const schema = z.object({
    challengeId: z.string().uuid(),
    otp: z.string().trim().length(6),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: 'Valid challenge ID and 6-digit OTP are required.' }, 400);
  }

  const challenge = await db.queryOne<{
    id: string;
    ticket_id: string;
    otp_hash: string;
    attempts: number;
    expires_at: string;
    verified_at: string | null;
    ticket_number: string;
    customer_id: string;
  }>(
    `SELECT oc.id, oc.ticket_id, oc.otp_hash, oc.attempts, oc.expires_at, oc.verified_at,
            t.ticket_number, t.customer_id
     FROM otp_challenges oc
     JOIN tickets t ON t.id = oc.ticket_id
     WHERE oc.id = $1`,
    [parsed.data.challengeId]
  );

  if (!challenge || challenge.verified_at) {
    return c.json({ error: 'OTP challenge is invalid or already used.' }, 400);
  }
  if (new Date(challenge.expires_at).getTime() < Date.now()) {
    return c.json({ error: 'OTP has expired. Please request a new code.' }, 400);
  }
  if (challenge.attempts >= 5) {
    return c.json({ error: 'Maximum OTP attempts exceeded. Please request a new code.' }, 429);
  }

  const candidateHash = await sha256Hex(`${challenge.ticket_id}:${parsed.data.otp}`);
  if (candidateHash !== challenge.otp_hash) {
    await db.execute(`UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = $1`, [challenge.id]);
    return c.json({ error: 'Incorrect verification code.' }, 400);
  }

  await db.execute(`UPDATE otp_challenges SET verified_at = NOW() WHERE id = $1`, [challenge.id]);

  const token = await signJwt(
    {
      sub: challenge.customer_id,
      typ: 'customer_track',
      ticketId: challenge.ticket_id,
      ticketNumber: challenge.ticket_number,
    },
    env.JWT_SECRET,
    60 * 30 // 30-minute customer viewing session
  );

  await recordAuditLog(db, {
    actorType: 'CUSTOMER',
    actorId: challenge.customer_id,
    action: 'TRACK_OTP_VERIFIED',
    entityType: 'ticket',
    entityId: challenge.ticket_id,
    ipAddress: ip,
  });

  return c.json({ token, ticketNumber: challenge.ticket_number });
});

// Customer-visible ticket view ONLY — strictly excludes internal_notes, partner_followups, private attachments, staff contacts (SRS 2.1 & 11)
publicRoutes.get('/track/ticket', requireCustomerTrackAuth, async (c) => {
  const session = c.get('customerSession')!;
  const db = c.get('db');
  const env = c.get('env');

  const ticket = await db.queryOne<{
    id: string;
    ticket_number: string;
    tracking_number: string | null;
    subject: string;
    description: string;
    status: string;
    resolution_category: string | null;
    resolution_summary: string | null;
    resolution_action: string | null;
    resolved_at: string | null;
    closed_at: string | null;
    created_at: string;
    updated_at: string;
    category_name: string;
    subcategory_name: string | null;
  }>(
    `SELECT t.id, t.ticket_number, t.tracking_number, t.subject, t.description, t.status,
            t.resolution_category, t.resolution_summary, t.resolution_action,
            t.resolved_at, t.closed_at, t.created_at, t.updated_at,
            cat.name AS category_name, sub.name AS subcategory_name
     FROM tickets t
     JOIN categories cat ON cat.id = t.category_id
     LEFT JOIN subcategories sub ON sub.id = t.subcategory_id
     WHERE t.id = $1 AND t.customer_id = $2`,
    [session.ticketId, session.customerId]
  );

  if (!ticket) {
    return c.json({ error: 'Ticket not found.' }, 404);
  }

  const [comments, attachments, feedback, statusHistory] = await Promise.all([
    db.query<{
      id: string;
      sender_type: string;
      sender_name: string;
      message: string;
      communication_type: string;
      created_at: string;
    }>(
      `SELECT id, sender_type,
              CASE WHEN sender_type = 'EMPLOYEE' THEN 'GCS Support Team' ELSE sender_name END AS sender_name,
              message, communication_type, created_at
       FROM ticket_comments
       WHERE ticket_id = $1
       ORDER BY created_at ASC`,
      [ticket.id]
    ),
    db.query<{
      id: string;
      original_filename: string;
      mime_type: string;
      size_bytes: number;
      uploaded_by_type: string;
      created_at: string;
    }>(
      `SELECT id, original_filename, mime_type, size_bytes, uploaded_by_type, created_at
       FROM attachments
       WHERE ticket_id = $1 AND is_private = FALSE
       ORDER BY created_at ASC`,
      [ticket.id]
    ),
    db.queryOne<{ resolved_confirmed: boolean; rating: number; comments: string | null; created_at: string }>(
      `SELECT resolved_confirmed, rating, comments, created_at FROM feedback WHERE ticket_id = $1`,
      [ticket.id]
    ),
    db.query<{ to_status: string; created_at: string }>(
      `SELECT to_status, created_at FROM status_history WHERE ticket_id = $1 ORDER BY created_at ASC`,
      [ticket.id]
    ),
  ]);

  const signedAttachments = await Promise.all(
    attachments.map(async (att) => ({
      ...att,
      downloadUrl: await createSignedDownloadPath(att.id, env.ATTACHMENT_SIGNING_SECRET),
    }))
  );

  return c.json({
    ticket: {
      id: ticket.id,
      ticketNumber: ticket.ticket_number,
      trackingNumber: ticket.tracking_number,
      categoryName: ticket.category_name,
      subcategoryName: ticket.subcategory_name,
      subject: ticket.subject,
      description: ticket.description,
      status: ticket.status,
      resolutionCategory: ticket.resolution_category,
      resolutionSummary: ticket.resolution_summary,
      resolutionAction: ticket.resolution_action,
      resolvedAt: ticket.resolved_at,
      closedAt: ticket.closed_at,
      createdAt: ticket.created_at,
      updatedAt: ticket.updated_at,
    },
    comments,
    attachments: signedAttachments,
    feedback,
    statusTimeline: statusHistory,
  });
});

publicRoutes.post('/track/reply', requireCustomerTrackAuth, async (c) => {
  const session = c.get('customerSession')!;
  const db = c.get('db');
  const env = c.get('env');
  const storage = c.get('storage');

  const contentType = c.req.header('content-type') || '';
  let message = '';
  const files: UploadedFileInput[] = [];

  if (contentType.includes('multipart/form-data')) {
    const form = await c.req.formData();
    message = String(form.get('message') || '').trim();
    for (const entry of form.getAll('attachments')) {
      if (entry && typeof entry === 'object' && 'arrayBuffer' in entry) {
        const f = entry as File;
        if (f.size > 0 || f.name) {
          files.push({ filename: f.name || 'evidence', bytes: new Uint8Array(await f.arrayBuffer()) });
        }
      }
    }
  } else {
    const body = (await c.req.json().catch(() => ({}))) as { message?: string };
    message = String(body.message || '').trim();
  }

  if (message.length < 2 || message.length > 4000) {
    return c.json({ error: 'Reply message must be between 2 and 4,000 characters.' }, 400);
  }

  const fileCheck = await validateAttachments(db, files);
  if (!fileCheck.valid) {
    return c.json({ error: fileCheck.error }, 400);
  }

  const ticket = await db.queryOne<{
    id: string;
    ticket_number: string;
    status: string;
    assigned_to: string | null;
    waiting_started_at: string | null;
    customer_name: string;
    assignee_email: string | null;
    assignee_name: string | null;
  }>(
    `SELECT t.id, t.ticket_number, t.status, t.assigned_to, t.waiting_started_at,
            c.full_name AS customer_name, p.email AS assignee_email, p.full_name AS assignee_name
     FROM tickets t
     JOIN customers c ON c.id = t.customer_id
     LEFT JOIN profiles p ON p.id = t.assigned_to
     WHERE t.id = $1 AND t.customer_id = $2`,
    [session.ticketId, session.customerId]
  );

  if (!ticket) return c.json({ error: 'Ticket not found.' }, 404);
  if (ticket.status === 'CLOSED') {
    return c.json({ error: 'This ticket is formally closed. Please contact support to reopen if needed.' }, 400);
  }

  await db.transaction(async (tx) => {
    const commentRow = await tx.queryOne<{ id: string }>(
      `INSERT INTO ticket_comments (ticket_id, sender_type, sender_name, message, communication_type)
       VALUES ($1, 'CUSTOMER', $2, $3, 'CUSTOMER_REPLY')
       RETURNING id`,
      [ticket.id, ticket.customer_name, message]
    );

    await saveValidatedAttachments({
      tx,
      storage,
      ticketId: ticket.id,
      commentId: commentRow!.id,
      uploadedByType: 'CUSTOMER',
      isPrivate: false,
      files,
      detectedTypes: fileCheck.detectedTypes ?? [],
    });

    // If ticket was awaiting customer, resume IN_PROGRESS and record waiting minutes
    if (ticket.status === 'AWAITING_CUSTOMER') {
      const addedWaitMin = ticket.waiting_started_at
        ? Math.max(0, Math.round((Date.now() - new Date(ticket.waiting_started_at).getTime()) / 60_000))
        : 0;
      await tx.execute(
        `UPDATE tickets
         SET status = 'IN_PROGRESS', waiting_started_at = NULL, waiting_minutes = waiting_minutes + $2, updated_at = NOW()
         WHERE id = $1`,
        [ticket.id, addedWaitMin]
      );
      await tx.execute(
        `INSERT INTO status_history (ticket_id, from_status, to_status, changed_by_type, changed_by_name, reason)
         VALUES ($1, 'AWAITING_CUSTOMER', 'IN_PROGRESS', 'CUSTOMER', $2, 'Customer replied to information request')`,
        [ticket.id, ticket.customer_name]
      );
    } else {
      await tx.execute(`UPDATE tickets SET updated_at = NOW() WHERE id = $1`, [ticket.id]);
    }
  });

  await queueNotification(db, env, {
    ticketId: ticket.id,
    eventType: 'CUSTOMER_RESPONDED',
    templateKey: 'CUSTOMER_RESPONDED',
    recipientEmail: ticket.assignee_email || env.GCS_SUPPORT_EMAIL,
    recipientName: ticket.assignee_name || 'GCS Support Team',
    idempotencyKey: `cust-reply-${ticket.id}-${Date.now()}`,
    variables: {
      customerName: ticket.customer_name,
      ticketNumber: ticket.ticket_number,
      message,
      staffUrl: `${env.APP_URL}/staff/tickets/${ticket.id}`,
    },
  });

  return c.json({ ok: true });
});

publicRoutes.post('/track/reopen', requireCustomerTrackAuth, async (c) => {
  const session = c.get('customerSession')!;
  const db = c.get('db');
  const env = c.get('env');

  const schema = z.object({ reason: z.string().trim().min(5, 'Please explain why you want to reopen this complaint.').max(1000) });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Valid reason required.' }, 400);
  }

  const ticket = await db.queryOne<{
    id: string;
    ticket_number: string;
    status: string;
    resolved_at: string | null;
    customer_name: string;
  }>(
    `SELECT t.id, t.ticket_number, t.status, t.resolved_at, c.full_name AS customer_name
     FROM tickets t
     JOIN customers c ON c.id = t.customer_id
     WHERE t.id = $1 AND t.customer_id = $2`,
    [session.ticketId, session.customerId]
  );

  if (!ticket) return c.json({ error: 'Ticket not found.' }, 404);
  if (ticket.status !== 'RESOLVED') {
    return c.json({ error: 'Only RESOLVED tickets can be reopened by customers.' }, 400);
  }

  const policyRow = await db.queryOne<{ value: { reopenWindowDays?: number } }>(
    `SELECT value FROM system_settings WHERE key = 'ticket_policy'`
  );
  const windowDays = policyRow?.value?.reopenWindowDays ?? 14;
  if (ticket.resolved_at && Date.now() - new Date(ticket.resolved_at).getTime() > windowDays * 86_400_000) {
    return c.json({ error: `Reopening window (${windowDays} days) has expired.` }, 400);
  }

  await db.transaction(async (tx) => {
    await tx.execute(
      `UPDATE tickets SET status = 'REOPENED', reopen_count = reopen_count + 1, updated_at = NOW() WHERE id = $1`,
      [ticket.id]
    );
    await tx.execute(
      `INSERT INTO status_history (ticket_id, from_status, to_status, changed_by_type, changed_by_name, reason)
       VALUES ($1, 'RESOLVED', 'REOPENED', 'CUSTOMER', $2, $3)`,
      [ticket.id, ticket.customer_name, parsed.data.reason]
    );
    await tx.execute(
      `INSERT INTO ticket_comments (ticket_id, sender_type, sender_name, message, communication_type)
       VALUES ($1, 'CUSTOMER', $2, $3, 'REOPEN_REQUEST')`,
      [ticket.id, ticket.customer_name, parsed.data.reason]
    );
    await recordAuditLog(tx, {
      actorType: 'CUSTOMER',
      actorId: session.customerId,
      actorName: ticket.customer_name,
      action: 'TICKET_REOPENED_BY_CUSTOMER',
      entityType: 'ticket',
      entityId: ticket.id,
      ipAddress: c.get('clientIp'),
      details: { reason: parsed.data.reason },
    });
  });

  await queueNotification(db, env, {
    ticketId: ticket.id,
    eventType: 'TICKET_REOPENED',
    templateKey: 'TICKET_REOPENED',
    recipientEmail: env.GCS_SUPPORT_EMAIL,
    recipientName: 'GCS Support Team',
    idempotencyKey: `reopen-${ticket.id}-${Date.now()}`,
    variables: {
      ticketNumber: ticket.ticket_number,
      reason: parsed.data.reason,
      staffUrl: `${env.APP_URL}/staff/tickets/${ticket.id}`,
    },
  });

  return c.json({ ok: true, status: 'REOPENED' });
});

publicRoutes.post('/track/feedback', requireCustomerTrackAuth, async (c) => {
  const session = c.get('customerSession')!;
  const db = c.get('db');

  const parsed = feedbackSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: 'Please select whether resolved and a rating from 1 to 5.' }, 400);
  }

  const ticket = await db.queryOne<{ id: string; status: string }>(
    `SELECT id, status FROM tickets WHERE id = $1 AND customer_id = $2`,
    [session.ticketId, session.customerId]
  );
  if (!ticket) return c.json({ error: 'Ticket not found.' }, 404);
  if (!['RESOLVED', 'CLOSED'].includes(ticket.status)) {
    return c.json({ error: 'Feedback can be submitted once the ticket is resolved.' }, 400);
  }

  const flagged = !parsed.data.resolvedConfirmed || parsed.data.rating <= 2;

  await db.execute(
    `INSERT INTO feedback (ticket_id, customer_id, resolved_confirmed, rating, comments, flagged_for_review)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (ticket_id) DO UPDATE SET
       resolved_confirmed = EXCLUDED.resolved_confirmed,
       rating = EXCLUDED.rating,
       comments = EXCLUDED.comments,
       flagged_for_review = EXCLUDED.flagged_for_review`,
    [ticket.id, session.customerId, parsed.data.resolvedConfirmed, parsed.data.rating, parsed.data.comments ?? null, flagged]
  );

  return c.json({ ok: true, flaggedForReview: flagged });
});

publicRoutes.get('/tickets/:id/reference-pdf', async (c) => {
  const ticketId = c.req.param('id')!;
  const token = c.req.query('token') || '';
  const exp = Number(c.req.query('exp') || '0');
  const env = c.get('env');
  const db = c.get('db');

  const valid = await verifyAttachmentToken(`refpdf:${ticketId}`, exp, token, env.ATTACHMENT_SIGNING_SECRET);
  if (!valid) {
    return c.json({ error: 'Ticket reference PDF link is invalid or expired.' }, 403);
  }

  const data = await loadTicketClosureData(db, ticketId);
  if (!data) {
    return c.json({ error: 'Ticket not found.' }, 404);
  }

  const pdf = generateTicketReferencePdf(data, {
    timeZone: env.APP_TIMEZONE,
    supportEmail: env.GCS_SUPPORT_EMAIL,
    supportPhone: env.GCS_SUPPORT_PHONE,
  });

  const disposition = c.req.query('download') === '1' ? 'attachment' : 'inline';
  return new Response(new Uint8Array(pdf.bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${disposition}; filename="${pdf.filename}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
});
