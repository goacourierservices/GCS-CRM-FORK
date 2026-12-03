import { normalizeEmailLineBreaks, wrapHelpdeskEmailHtml } from '@gcs/shared';
import type { DbClient } from '../db/types.js';
import type { AppEnv } from '../lib/env.js';

export interface EmailAttachmentPayload {
  filename: string;
  contentBase64: string;
  contentType?: string;
}

type SmtpTransporter = {
  sendMail(options: {
    from: string;
    replyTo?: string;
    to: string;
    subject: string;
    text: string;
    html: string;
    attachments?: Array<{
      filename: string;
      content: Uint8Array;
      contentType?: string;
    }>;
  }): Promise<{ messageId?: string }>;
};

const transporterCache = new Map<string, SmtpTransporter>();

async function getDirectSmtpTransporter(env: AppEnv): Promise<SmtpTransporter> {
  const cacheKey = `${env.GMAIL_SMTP_HOST}:${env.GMAIL_SMTP_PORT}:${env.GMAIL_SMTP_USER}`;
  const cached = transporterCache.get(cacheKey);
  if (cached) return cached;

  const nodemailerMod = await import('nodemailer');
  const createTransport = nodemailerMod.default?.createTransport ?? nodemailerMod.createTransport;
  const transporter = createTransport({
    host: env.GMAIL_SMTP_HOST,
    port: env.GMAIL_SMTP_PORT,
    secure: env.GMAIL_SMTP_PORT === 465,
    requireTLS: env.GMAIL_SMTP_PORT !== 465,
    auth: {
      user: env.GMAIL_SMTP_USER,
      pass: env.GMAIL_SMTP_APP_PASSWORD,
    },
  }) as SmtpTransporter;

  transporterCache.set(cacheKey, transporter);
  return transporter;
}

export interface QueueNotificationInput {
  ticketId?: string | null;
  eventType: string;
  templateKey: string;
  recipientEmail: string;
  recipientName?: string | null;
  idempotencyKey: string;
  variables: Record<string, string>;
  attachments?: EmailAttachmentPayload[];
  extraBody?: string;
  customSubject?: string;
  customBody?: string;
}

function base64ToUint8Array(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? '');
}

const BACKOFF_MINUTES = [1, 5, 15, 60, 180];

export function hasEmailProviderConfigured(env: AppEnv): boolean {
  return Boolean(env.EMAIL_SERVICE_URL || (env.GMAIL_SMTP_USER && env.GMAIL_SMTP_APP_PASSWORD));
}

/**
 * Queues a notification record idempotently and attempts asynchronous/non-blocking delivery.
 * Ticket creation NEVER depends on email delivery succeeding (SRS Section 5.5).
 */
export async function queueNotification(
  db: DbClient,
  env: AppEnv,
  input: QueueNotificationInput
): Promise<{ notificationId: string | null; sent: boolean; error?: string; unconfigured?: boolean }> {
  const tpl =
    input.customSubject && input.customBody
      ? null
      : await db.queryOne<{ subject_template: string; body_template: string }>(
          `SELECT subject_template, body_template FROM email_templates WHERE key = $1`,
          [input.templateKey]
        );

  const subject =
    input.customSubject ||
    (tpl
      ? renderTemplate(tpl.subject_template, input.variables)
      : `GCS Helpdesk Notification – ${input.variables.ticketNumber || ''}`);
  const renderedTemplate =
    input.customBody ||
    (tpl
      ? renderTemplate(normalizeEmailLineBreaks(tpl.body_template), input.variables)
      : JSON.stringify(input.variables, null, 2));
  const body = input.extraBody ? `${renderedTemplate}\n\n${input.extraBody}` : renderedTemplate;

  const payload = {
    ...input.variables,
    renderedBody: body,
    ...(input.attachments && input.attachments.length > 0 ? { attachments: input.attachments } : {}),
  };

  const inserted = await db.queryOne<{ id: string }>(
    `INSERT INTO notifications (
       ticket_id, event_type, template_key, recipient_email, recipient_name,
       subject, payload, idempotency_key, status
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, 'PENDING')
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING id`,
    [
      input.ticketId ?? null,
      input.eventType,
      input.templateKey,
      input.recipientEmail,
      input.recipientName ?? null,
      subject,
      JSON.stringify(payload),
      input.idempotencyKey,
    ]
  );

  if (!inserted) {
    return { notificationId: null, sent: false };
  }

  // Best-effort immediate dispatch (errors are caught and recorded for bounded retry)
  const dispatchResult = await dispatchSingleNotification(db, env, inserted.id).catch((err) => ({
    sent: false,
    error: err instanceof Error ? err.message : 'Unknown email dispatch error',
    unconfigured: !hasEmailProviderConfigured(env) && env.APP_ENV === 'production',
  }));

  return { notificationId: inserted.id, ...dispatchResult };
}

export async function dispatchSingleNotification(
  db: DbClient,
  env: AppEnv,
  notificationId: string
): Promise<{ sent: boolean; error?: string; unconfigured?: boolean }> {
  const row = await db.queryOne<{
    id: string;
    recipient_email: string;
    recipient_name: string | null;
    subject: string;
    payload: { renderedBody?: string; attachments?: EmailAttachmentPayload[] };
    idempotency_key: string;
    attempt_count: number;
    max_attempts: number;
    status: string;
  }>(
    `SELECT id, recipient_email, recipient_name, subject, payload, idempotency_key, attempt_count, max_attempts, status
     FROM notifications WHERE id = $1`,
    [notificationId]
  );

  if (!row || row.status === 'SENT') return { sent: true };

  const attemptNumber = row.attempt_count + 1;
  await db.execute(
    `UPDATE notifications SET status = 'PROCESSING', attempt_count = $2, updated_at = NOW() WHERE id = $1`,
    [row.id, attemptNumber]
  );

  try {
    let providerMessageId = `local-dev-${row.id}`;
    const plainText = normalizeEmailLineBreaks(row.payload?.renderedBody || '');
    const attachments = Array.isArray(row.payload?.attachments)
      ? row.payload.attachments.filter((att) => att?.filename && att?.contentBase64)
      : [];

    let delivered = false;
    let serviceError: Error | null = null;

    if (env.EMAIL_SERVICE_URL) {
      try {
        const baseUrl = env.EMAIL_SERVICE_URL.endsWith('/')
          ? env.EMAIL_SERVICE_URL
          : `${env.EMAIL_SERVICE_URL}/`;
        const sendUrl = new URL('send', baseUrl).toString();
        const response = await fetch(sendUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Email-Service-Secret': env.EMAIL_SERVICE_SECRET || '',
            'X-Idempotency-Key': row.idempotency_key,
          },
          body: JSON.stringify({
            to: row.recipient_email,
            toName: row.recipient_name,
            subject: row.subject,
            text: plainText,
            idempotencyKey: row.idempotency_key,
            ...(attachments.length > 0 ? { attachments } : {}),
          }),
        });

        if (!response.ok) {
          const errText = await response.text();
          throw new Error(`Email service HTTP ${response.status}: ${errText.slice(0, 300)}`);
        }
        const resJson = (await response.json()) as { messageId?: string };
        providerMessageId = resJson.messageId || providerMessageId;
        delivered = true;
      } catch (err) {
        serviceError = err instanceof Error ? err : new Error('Email service request failed');
      }
    }

    if (!delivered && env.GMAIL_SMTP_USER && env.GMAIL_SMTP_APP_PASSWORD) {
      const transporter = await getDirectSmtpTransporter(env);
      const info = await transporter.sendMail({
        from: `"GCS Helpdesk" <${env.GMAIL_SMTP_USER}>`,
        replyTo: env.GCS_SUPPORT_EMAIL_EXPLICIT ? env.GCS_SUPPORT_EMAIL : env.GMAIL_SMTP_USER,
        to: row.recipient_name ? `"${row.recipient_name}" <${row.recipient_email}>` : row.recipient_email,
        subject: row.subject,
        text: plainText,
        html: wrapHelpdeskEmailHtml(row.subject, plainText),
        ...(attachments.length > 0
          ? {
              attachments: attachments.map((att) => ({
                filename: att.filename,
                content: base64ToUint8Array(att.contentBase64),
                contentType: att.contentType || 'application/pdf',
              })),
            }
          : {}),
      });
      providerMessageId = info.messageId || providerMessageId;
      delivered = true;
    } else if (!delivered && serviceError) {
      throw serviceError;
    }

    if (!delivered) {
      if (env.APP_ENV === 'development' || env.APP_ENV === 'test') {
        console.info(`[GCS Email Dev Sink] To: ${row.recipient_email} | Subject: ${row.subject}`);
      } else {
        throw new Error('Email delivery service is not configured on the server.');
      }
    }

    await db.execute(
      `UPDATE notifications SET status = 'SENT', sent_at = NOW(), last_error = NULL, updated_at = NOW() WHERE id = $1`,
      [row.id]
    );
    await db.execute(
      `INSERT INTO notification_logs (notification_id, attempt_number, status, provider_message_id)
       VALUES ($1, $2, 'SENT', $3)`,
      [row.id, attemptNumber, providerMessageId]
    );
    return { sent: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown email dispatch error';
    const isPermanent = attemptNumber >= row.max_attempts;
    const backoffMin = BACKOFF_MINUTES[Math.min(attemptNumber - 1, BACKOFF_MINUTES.length - 1)];
    const nextAttemptAt = new Date(Date.now() + backoffMin * 60_000).toISOString();

    await db.execute(
      `UPDATE notifications
       SET status = $2, last_error = $3, next_attempt_at = $4, updated_at = NOW()
       WHERE id = $1`,
      [row.id, isPermanent ? 'FAILED_PERMANENT' : 'RETRYING', message, nextAttemptAt]
    );
    await db.execute(
      `INSERT INTO notification_logs (notification_id, attempt_number, status, error_details)
       VALUES ($1, $2, $3, $4)`,
      [row.id, attemptNumber, isPermanent ? 'FAILED_PERMANENT' : 'RETRYING', message]
    );
    return {
      sent: false,
      error: message,
      unconfigured: !hasEmailProviderConfigured(env),
    };
  }
}

export async function processDueNotifications(db: DbClient, env: AppEnv, limit = 25): Promise<number> {
  const due = await db.query<{ id: string }>(
    `SELECT id FROM notifications
     WHERE status IN ('PENDING', 'RETRYING')
       AND next_attempt_at <= NOW()
     ORDER BY created_at ASC
     LIMIT $1`,
    [limit]
  );

  let processed = 0;
  for (const item of due) {
    await dispatchSingleNotification(db, env, item.id);
    processed++;
  }
  return processed;
}
