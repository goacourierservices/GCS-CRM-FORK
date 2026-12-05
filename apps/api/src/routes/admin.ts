import { Hono } from 'hono';
import { z } from 'zod';
import { formatTicketNumber, getZonedParts, PERMISSIONS } from '@gcs/shared';
import type { DbClient } from '../db/types.js';
import type { HonoVariables } from '../types.js';
import { requireEmployeeAuth, requirePermission } from '../middleware/auth.js';
import { hashPassword } from '../lib/crypto.js';
import { recordAuditLog } from '../services/auditService.js';
import { dispatchSingleNotification, processDueNotifications } from '../services/notificationService.js';

const DEMO_SEED_EMAILS = [
  'admin@goacourierservices.com',
  'manager@goacourierservices.com',
  'margao.bm@goacourierservices.com',
  'sneha@goacourierservices.com',
  'vikram@goacourierservices.com',
];

async function deleteEmployeeProfile(
  tx: DbClient,
  targetUserId: string,
  actingAdminId: string
): Promise<boolean> {
  if (targetUserId === actingAdminId) return false;
  const target = await tx.queryOne<{ id: string }>(`SELECT id FROM profiles WHERE id = $1`, [targetUserId]);
  if (!target) return false;

  await tx.execute(`UPDATE tickets SET assigned_to = NULL WHERE assigned_to = $1`, [targetUserId]);
  await tx.execute(`UPDATE tickets SET resolved_by = NULL WHERE resolved_by = $1`, [targetUserId]);
  await tx.execute(`UPDATE assignments SET assigned_by = NULL WHERE assigned_by = $1`, [targetUserId]);
  await tx.execute(`DELETE FROM assignments WHERE assigned_to = $1`, [targetUserId]);
  await tx.execute(`UPDATE ticket_comments SET sender_profile_id = NULL WHERE sender_profile_id = $1`, [targetUserId]);
  await tx.execute(`UPDATE internal_notes SET author_id = $1 WHERE author_id = $2`, [actingAdminId, targetUserId]);
  await tx.execute(`UPDATE attachments SET uploaded_by_profile_id = NULL WHERE uploaded_by_profile_id = $1`, [targetUserId]);
  await tx.execute(`UPDATE status_history SET changed_by_profile_id = NULL WHERE changed_by_profile_id = $1`, [targetUserId]);
  await tx.execute(`UPDATE investigations SET investigator_id = $1 WHERE investigator_id = $2`, [actingAdminId, targetUserId]);
  await tx.execute(`UPDATE investigations SET followup_completed_by = NULL WHERE followup_completed_by = $1`, [targetUserId]);
  await tx.execute(`UPDATE partner_followups SET created_by = $1 WHERE created_by = $2`, [actingAdminId, targetUserId]);
  await tx.execute(`UPDATE system_settings SET updated_by = NULL WHERE updated_by = $1`, [targetUserId]);
  await tx.execute(`DELETE FROM profiles WHERE id = $1`, [targetUserId]);
  return true;
}

export const adminRoutes = new Hono<{ Variables: HonoVariables }>();
adminRoutes.use('*', requireEmployeeAuth);

// --- Users & Roles (SRS Section 2.2 & 17) ---
adminRoutes.get('/users', requirePermission(PERMISSIONS.ADMIN_USERS), async (c) => {
  const db = c.get('db');
  const [users, roles] = await Promise.all([
    db.query(
      `SELECT p.id, p.employee_id, p.full_name, p.email, p.phone, p.designation, p.account_status,
              p.mfa_enabled, p.last_login_at, p.created_at,
              r.id AS role_id, r.code AS role_code, r.name AS role_name,
              p.branch_id, b.name AS branch_name, p.department_id, d.name AS department_name
       FROM profiles p
       JOIN roles r ON r.id = p.role_id
       LEFT JOIN branches b ON b.id = p.branch_id
       LEFT JOIN departments d ON d.id = p.department_id
       ORDER BY p.created_at DESC`
    ),
    db.query(`SELECT id, code, name, description FROM roles WHERE code != 'CUSTOMER' ORDER BY name ASC`),
  ]);
  return c.json({ users, roles });
});

adminRoutes.post('/users', requirePermission(PERMISSIONS.ADMIN_USERS), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');

  const schema = z.object({
    employeeId: z.string().trim().min(2).max(40),
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().toLowerCase().regex(/^[^\s@]+@[^\s@]+$/, 'Valid login email is required.'),
    phone: z.string().trim().max(30).optional().nullable(),
    password: z.string().min(8).max(128),
    roleId: z.string().uuid().optional().nullable(),
    branchId: z.string().uuid().optional().nullable(),
    departmentId: z.string().uuid().optional().nullable(),
    designation: z.string().trim().max(100).optional().nullable(),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid employee details.' }, 400);
  }

  let effectiveRoleId = parsed.data.roleId ?? null;
  if (!effectiveRoleId) {
    const defaultRole = await db.queryOne<{ id: string }>(
      `SELECT id FROM roles WHERE code = 'SUPPORT_EXECUTIVE' LIMIT 1`
    );
    effectiveRoleId = defaultRole?.id ?? null;
  }
  if (!effectiveRoleId) {
    return c.json({ error: 'Default employee role configuration is missing.' }, 500);
  }

  const passwordHash = await hashPassword(parsed.data.password);

  try {
    const created = await db.queryOne<{ id: string }>(
      `INSERT INTO profiles (employee_id, full_name, email, phone, password_hash, role_id, branch_id, department_id, designation)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id`,
      [
        parsed.data.employeeId,
        parsed.data.fullName,
        parsed.data.email,
        parsed.data.phone ?? null,
        passwordHash,
        effectiveRoleId,
        parsed.data.branchId ?? null,
        parsed.data.departmentId ?? null,
        parsed.data.designation ?? null,
      ]
    );

    await recordAuditLog(db, {
      actorType: 'EMPLOYEE',
      actorId: emp.id,
      actorName: emp.fullName,
      action: 'EMPLOYEE_CREATED',
      entityType: 'profile',
      entityId: created!.id,
      ipAddress: c.get('clientIp'),
      details: { employeeId: parsed.data.employeeId, email: parsed.data.email },
    });

    return c.json({ id: created!.id }, 201);
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Failed to create employee (duplicate email or ID).' }, 400);
  }
});

adminRoutes.patch('/users/:id', requirePermission(PERMISSIONS.ADMIN_USERS), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const userId = c.req.param('id')!;

  const schema = z.object({
    employeeId: z.string().trim().min(2).max(40).optional(),
    fullName: z.string().trim().min(2).max(120).optional(),
    email: z.string().trim().toLowerCase().regex(/^[^\s@]+@[^\s@]+$/, 'Valid login email is required.').optional(),
    phone: z.string().trim().max(30).optional().nullable(),
    roleId: z.string().uuid().optional(),
    branchId: z.string().uuid().optional().nullable(),
    departmentId: z.string().uuid().optional().nullable(),
    designation: z.string().trim().max(100).optional().nullable(),
    accountStatus: z.enum(['ACTIVE', 'DEACTIVATED']).optional(),
    newPassword: z.string().min(8).max(128).optional(),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid update fields.' }, 400);
  }

  if (userId === emp.id && parsed.data.accountStatus === 'DEACTIVATED') {
    return c.json({ error: 'You cannot deactivate your own administrator account.' }, 400);
  }

  const existing = await db.queryOne<{ id: string }>(`SELECT id FROM profiles WHERE id = $1`, [userId]);
  if (!existing) {
    return c.json({ error: 'Employee account not found.' }, 404);
  }

  const passwordHash = parsed.data.newPassword ? await hashPassword(parsed.data.newPassword) : null;
  const bumpVersion =
    parsed.data.accountStatus === 'DEACTIVATED' ||
    Boolean(passwordHash) ||
    Boolean(parsed.data.roleId) ||
    Boolean(parsed.data.email);

  try {
    await db.execute(
      `UPDATE profiles
       SET employee_id = COALESCE($2, employee_id),
           email = COALESCE($3, email),
           full_name = COALESCE($4, full_name),
           phone = CASE WHEN $5::boolean THEN $6 ELSE phone END,
           role_id = COALESCE($7, role_id),
           branch_id = CASE WHEN $8::boolean THEN $9 ELSE branch_id END,
           department_id = CASE WHEN $10::boolean THEN $11 ELSE department_id END,
           designation = CASE WHEN $12::boolean THEN $13 ELSE designation END,
           account_status = COALESCE($14, account_status),
           password_hash = COALESCE($15, password_hash),
           token_version = CASE WHEN $16 THEN token_version + 1 ELSE token_version END,
           updated_at = NOW()
       WHERE id = $1`,
      [
        userId,
        parsed.data.employeeId ?? null,
        parsed.data.email ?? null,
        parsed.data.fullName ?? null,
        parsed.data.phone !== undefined,
        parsed.data.phone ?? null,
        parsed.data.roleId ?? null,
        parsed.data.branchId !== undefined,
        parsed.data.branchId ?? null,
        parsed.data.departmentId !== undefined,
        parsed.data.departmentId ?? null,
        parsed.data.designation !== undefined,
        parsed.data.designation ?? null,
        parsed.data.accountStatus ?? null,
        passwordHash,
        bumpVersion,
      ]
    );
  } catch (err) {
    return c.json(
      { error: err instanceof Error ? err.message : 'Failed to update account (duplicate email or ID).' },
      400
    );
  }

  await recordAuditLog(db, {
    actorType: 'EMPLOYEE',
    actorId: emp.id,
    actorName: emp.fullName,
    action: parsed.data.accountStatus === 'DEACTIVATED' ? 'EMPLOYEE_DEACTIVATED' : 'EMPLOYEE_UPDATED',
    entityType: 'profile',
    entityId: userId,
    ipAddress: c.get('clientIp'),
    details: { ...parsed.data, newPassword: parsed.data.newPassword ? '[REDACTED]' : undefined },
  });

  return c.json({ ok: true });
});

adminRoutes.delete('/users/:id', requirePermission(PERMISSIONS.ADMIN_USERS), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const userId = c.req.param('id')!;

  if (userId === emp.id) {
    return c.json({ error: 'You cannot delete your own administrator account.' }, 400);
  }

  const target = await db.queryOne<{ id: string; email: string; employee_id: string }>(
    `SELECT id, email, employee_id FROM profiles WHERE id = $1`,
    [userId]
  );
  if (!target) {
    return c.json({ error: 'Employee account not found.' }, 404);
  }

  await db.transaction(async (tx) => {
    await deleteEmployeeProfile(tx, userId, emp.id);
    await recordAuditLog(tx, {
      actorType: 'EMPLOYEE',
      actorId: emp.id,
      actorName: emp.fullName,
      action: 'EMPLOYEE_DELETED',
      entityType: 'profile',
      entityId: userId,
      ipAddress: c.get('clientIp'),
      details: { email: target.email, employeeId: target.employee_id },
    });
  });

  return c.json({ ok: true });
});

// --- Tickets & Dummy Data Cleanup ---
adminRoutes.get('/tickets', requirePermission(PERMISSIONS.ADMIN_CONFIG), async (c) => {
  const db = c.get('db');
  const tickets = await db.query(
    `SELECT t.id, t.ticket_number, t.subject, t.status, t.priority, t.created_at,
            c.full_name AS customer_name, c.email AS customer_email,
            p.full_name AS assigned_to_name
     FROM tickets t
     JOIN customers c ON c.id = t.customer_id
     LEFT JOIN profiles p ON p.id = t.assigned_to
     ORDER BY t.created_at DESC
     LIMIT 200`
  );
  return c.json({ tickets });
});

adminRoutes.delete('/tickets/:id', requirePermission(PERMISSIONS.ADMIN_CONFIG), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const ticketId = c.req.param('id')!;

  const ticket = await db.queryOne<{ id: string; ticket_number: string }>(
    `SELECT id, ticket_number FROM tickets WHERE id = $1`,
    [ticketId]
  );
  if (!ticket) {
    return c.json({ error: 'Ticket not found.' }, 404);
  }

  await db.transaction(async (tx) => {
    await tx.execute(`DELETE FROM tickets WHERE id = $1`, [ticketId]);
    await tx.execute(
      `DELETE FROM customers c WHERE NOT EXISTS (SELECT 1 FROM tickets t WHERE t.customer_id = c.id)`
    );
    await recordAuditLog(tx, {
      actorType: 'EMPLOYEE',
      actorId: emp.id,
      actorName: emp.fullName,
      action: 'TICKET_DELETED',
      entityType: 'ticket',
      entityId: ticketId,
      ipAddress: c.get('clientIp'),
      details: { ticketNumber: ticket.ticket_number },
    });
  });

  return c.json({ ok: true });
});

adminRoutes.post('/cleanup-dummy-data', requirePermission(PERMISSIONS.ADMIN_CONFIG), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const schema = z.object({
    keepOneTicket: z.boolean().default(true),
    keepTicketId: z.string().uuid().optional().nullable(),
    removeDemoStaff: z.boolean().default(false),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json({ error: 'Invalid cleanup options.' }, 400);
  }

  const result = await db.transaction(async (tx) => {
    let keptTicketId: string | null = null;
    if (parsed.data.keepOneTicket) {
      if (parsed.data.keepTicketId) {
        const chosen = await tx.queryOne<{ id: string }>(`SELECT id FROM tickets WHERE id = $1`, [
          parsed.data.keepTicketId,
        ]);
        keptTicketId = chosen?.id ?? null;
      }
      if (!keptTicketId) {
        const first = await tx.queryOne<{ id: string }>(`SELECT id FROM tickets ORDER BY created_at ASC LIMIT 1`);
        keptTicketId = first?.id ?? null;
      }
    }

    const toDelete = keptTicketId
      ? await tx.query<{ id: string }>(`SELECT id FROM tickets WHERE id != $1`, [keptTicketId])
      : await tx.query<{ id: string }>(`SELECT id FROM tickets`);

    if (keptTicketId) {
      await tx.execute(`DELETE FROM tickets WHERE id != $1`, [keptTicketId]);
    } else {
      await tx.execute(`DELETE FROM tickets`);
    }

    await tx.execute(
      `DELETE FROM customers c WHERE NOT EXISTS (SELECT 1 FROM tickets t WHERE t.customer_id = c.id)`
    );

    let deletedUsers = 0;
    if (parsed.data.removeDemoStaff) {
      const demoProfiles = await tx.query<{ id: string; email: string }>(
        `SELECT id, email FROM profiles WHERE LOWER(email) = ANY($1::text[]) AND id != $2`,
        [DEMO_SEED_EMAILS, emp.id]
      );
      for (const demo of demoProfiles) {
        if (await deleteEmployeeProfile(tx, demo.id, emp.id)) {
          deletedUsers++;
        }
      }
    }

    await recordAuditLog(tx, {
      actorType: 'EMPLOYEE',
      actorId: emp.id,
      actorName: emp.fullName,
      action: 'DUMMY_DATA_CLEANED',
      entityType: 'system',
      entityId: keptTicketId ?? 'none',
      ipAddress: c.get('clientIp'),
      details: {
        keepOneTicket: parsed.data.keepOneTicket,
        keptTicketId,
        deletedTickets: toDelete.length,
        deletedUsers,
      },
    });

    return {
      ok: true,
      keptTicketId,
      deletedTickets: toDelete.length,
      deletedUsers,
    };
  });

  return c.json(result);
});

async function getMaxExistingSequenceForYear(
  db: DbClient,
  prefix: string,
  year: number
): Promise<number> {
  const matchPrefix = `${prefix.toUpperCase()}-${year}-`;
  const rows = await db.query<{ ticket_number: string }>(
    `SELECT ticket_number FROM tickets WHERE UPPER(ticket_number) LIKE $1`,
    [`${matchPrefix}%`]
  );
  let maxSeq = 0;
  for (const row of rows) {
    const upper = row.ticket_number.trim().toUpperCase();
    const tail = upper.slice(matchPrefix.length);
    if (/^\d+$/.test(tail)) {
      const seq = Number.parseInt(tail, 10);
      if (Number.isInteger(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }
  return maxSeq;
}

// --- Configuration: Branches, Departments, Categories, Partners, SLAs, Holidays, Templates, Settings ---
adminRoutes.get('/config', requirePermission(PERMISSIONS.ADMIN_CONFIG), async (c) => {
  const db = c.get('db');
  const env = c.get('env');
  const { year } = getZonedParts(new Date(), env.APP_TIMEZONE);

  const [branches, departments, categories, subcategories, partners, slaPolicies, holidays, emailTemplates, settings, seqRow] =
    await Promise.all([
      db.query(`SELECT * FROM branches ORDER BY name ASC`),
      db.query(`SELECT * FROM departments ORDER BY name ASC`),
      db.query(`SELECT * FROM categories ORDER BY sort_order ASC, name ASC`),
      db.query(`SELECT * FROM subcategories ORDER BY sort_order ASC, name ASC`),
      db.query(`SELECT * FROM courier_partners ORDER BY name ASC`),
      db.query(`SELECT * FROM sla_policies ORDER BY CASE priority WHEN 'URGENT' THEN 1 WHEN 'HIGH' THEN 2 WHEN 'NORMAL' THEN 3 ELSE 4 END`),
      db.query(`SELECT id, TO_CHAR(holiday_date, 'YYYY-MM-DD') AS holiday_date, name, is_active FROM holidays ORDER BY holiday_date ASC`),
      db.query(`SELECT * FROM email_templates ORDER BY name ASC`),
      db.query<{ key: string; value: Record<string, unknown>; description: string | null }>(
        `SELECT * FROM system_settings ORDER BY key ASC`
      ),
      db.queryOne<{ year: number; last_seq: number }>(`SELECT year, last_seq FROM ticket_sequences WHERE year = $1`, [year]),
    ]);

  const policy = settings.find((s) => s.key === 'ticket_policy')?.value ?? {};
  const prefix = typeof policy.prefix === 'string' && policy.prefix.trim() ? policy.prefix.trim().toUpperCase() : 'GCS';
  const configuredStart = Number(policy.startSequence);
  const startSequence = Number.isInteger(configuredStart) && configuredStart >= 1 ? configuredStart : 1;
  const lastSeq = seqRow ? Number(seqRow.last_seq) : 0;
  const nextSeq = seqRow ? lastSeq + 1 : startSequence;
  const maxExistingSeq = await getMaxExistingSequenceForYear(db, prefix, year);

  return c.json({
    branches,
    departments,
    categories,
    subcategories,
    partners,
    slaPolicies,
    holidays,
    emailTemplates,
    settings,
    ticketSequence: {
      year,
      prefix,
      lastSeq,
      startSequence,
      nextSeq,
      nextTicketPreview: formatTicketNumber(year, nextSeq, prefix),
      maxExistingSeq,
    },
  });
});

adminRoutes.put('/ticket-sequence', requirePermission(PERMISSIONS.ADMIN_CONFIG), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const env = c.get('env');
  const { year: currentYear } = getZonedParts(new Date(), env.APP_TIMEZONE);

  const schema = z.object({
    nextSequence: z.coerce.number().int().min(1, 'Start sequence must be at least 1.').max(99999999, 'Start sequence is too large.'),
    year: z.coerce.number().int().min(2000).max(9999).optional(),
    prefix: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{2,10}$/, 'Prefix must be 2 to 10 uppercase letters or digits.')
      .optional(),
    applyToFutureYears: z.boolean().optional(),
  });

  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid ticket sequence settings.' }, 400);
  }

  const targetYear = parsed.data.year ?? currentYear;

  try {
    const result = await db.transaction(async (tx) => {
      const policyRow = await tx.queryOne<{ value: Record<string, unknown> }>(
        `SELECT value FROM system_settings WHERE key = 'ticket_policy'`
      );
      const currentPolicy = policyRow?.value ?? {
        prefix: 'GCS',
        autoCloseDays: 7,
        reopenWindowDays: 14,
        requireCustomerOtp: true,
      };
      const effectivePrefix =
        parsed.data.prefix ??
        (typeof currentPolicy.prefix === 'string' && currentPolicy.prefix.trim()
          ? currentPolicy.prefix.trim().toUpperCase()
          : 'GCS');

      const maxExistingSeq = await getMaxExistingSequenceForYear(tx, effectivePrefix, targetYear);
      if (parsed.data.nextSequence <= maxExistingSeq) {
        throw new Error(
          `CONFLICT:Tickets up to #${maxExistingSeq} (${formatTicketNumber(targetYear, maxExistingSeq, effectivePrefix)}) already exist for ${targetYear}. Choose at least ${maxExistingSeq + 1}.`
        );
      }

      const prevSeqRow = await tx.queryOne<{ last_seq: number }>(
        `SELECT last_seq FROM ticket_sequences WHERE year = $1`,
        [targetYear]
      );
      const newLastSeq = parsed.data.nextSequence - 1;

      await tx.execute(
        `INSERT INTO ticket_sequences (year, last_seq)
         VALUES ($1, $2)
         ON CONFLICT (year) DO UPDATE SET last_seq = EXCLUDED.last_seq`,
        [targetYear, newLastSeq]
      );

      const currentStartSeq = Number(currentPolicy.startSequence);
      const nextPolicy = {
        ...currentPolicy,
        prefix: effectivePrefix,
        ...(parsed.data.applyToFutureYears !== undefined
          ? { startSequence: parsed.data.applyToFutureYears ? parsed.data.nextSequence : 1 }
          : Number.isInteger(currentStartSeq) && currentStartSeq >= 1
            ? { startSequence: currentStartSeq }
            : {}),
      };

      await tx.execute(
        `INSERT INTO system_settings (key, value, updated_by, updated_at)
         VALUES ('ticket_policy', $1::jsonb, $2, NOW())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = $2, updated_at = NOW()`,
        [JSON.stringify(nextPolicy), emp.id]
      );

      const nextTicketPreview = formatTicketNumber(targetYear, parsed.data.nextSequence, effectivePrefix);

      await recordAuditLog(tx, {
        actorType: 'EMPLOYEE',
        actorId: emp.id,
        actorName: emp.fullName,
        action: 'TICKET_SEQUENCE_UPDATED',
        entityType: 'ticket_sequence',
        entityId: String(targetYear),
        ipAddress: c.get('clientIp'),
        details: {
          year: targetYear,
          prefix: effectivePrefix,
          previousLastSeq: prevSeqRow?.last_seq ?? 0,
          newLastSeq,
          nextSequence: parsed.data.nextSequence,
          nextTicketPreview,
          applyToFutureYears: Boolean(parsed.data.applyToFutureYears),
        },
      });

      return {
        ok: true,
        year: targetYear,
        prefix: effectivePrefix,
        lastSeq: newLastSeq,
        nextSeq: parsed.data.nextSequence,
        startSequence: Number(nextPolicy.startSequence) >= 1 ? Number(nextPolicy.startSequence) : 1,
        nextTicketPreview,
        maxExistingSeq,
      };
    });

    return c.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to update ticket sequence.';
    if (msg.startsWith('CONFLICT:')) {
      return c.json({ error: msg.slice('CONFLICT:'.length) }, 400);
    }
    return c.json({ error: msg }, 500);
  }
});

adminRoutes.post('/branches', requirePermission(PERMISSIONS.ADMIN_CONFIG), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const schema = z.object({ code: z.string().trim().min(2).max(30), name: z.string().trim().min(2).max(100), city: z.string().trim().optional(), state: z.string().trim().optional() });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Valid branch code and name required.' }, 400);

  const row = await db.queryOne<{ id: string }>(
    `INSERT INTO branches (code, name, city, state) VALUES ($1, $2, $3, $4) RETURNING id`,
    [parsed.data.code.toUpperCase(), parsed.data.name, parsed.data.city ?? null, parsed.data.state ?? null]
  );
  await recordAuditLog(db, { actorType: 'EMPLOYEE', actorId: emp.id, actorName: emp.fullName, action: 'BRANCH_CREATED', entityType: 'branch', entityId: row!.id });
  return c.json({ id: row!.id }, 201);
});

adminRoutes.post('/departments', requirePermission(PERMISSIONS.ADMIN_CONFIG), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const schema = z.object({ code: z.string().trim().min(2).max(40), name: z.string().trim().min(2).max(100), description: z.string().trim().optional() });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Valid department code and name required.' }, 400);

  const row = await db.queryOne<{ id: string }>(
    `INSERT INTO departments (code, name, description) VALUES ($1, $2, $3) RETURNING id`,
    [parsed.data.code.toUpperCase(), parsed.data.name, parsed.data.description ?? null]
  );
  await recordAuditLog(db, { actorType: 'EMPLOYEE', actorId: emp.id, actorName: emp.fullName, action: 'DEPARTMENT_CREATED', entityType: 'department', entityId: row!.id });
  return c.json({ id: row!.id }, 201);
});

adminRoutes.delete('/departments/:id', requirePermission(PERMISSIONS.ADMIN_CONFIG), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const deptId = c.req.param('id')!;

  await db.transaction(async (tx) => {
    await tx.execute(`UPDATE profiles SET department_id = NULL WHERE department_id = $1`, [deptId]);
    await tx.execute(`UPDATE categories SET default_department_id = NULL WHERE default_department_id = $1`, [deptId]);
    await tx.execute(`UPDATE tickets SET department_id = NULL WHERE department_id = $1`, [deptId]);
    await tx.execute(`UPDATE assignments SET department_id = NULL WHERE department_id = $1`, [deptId]);
    await tx.execute(`DELETE FROM departments WHERE id = $1`, [deptId]);
    await recordAuditLog(tx, {
      actorType: 'EMPLOYEE',
      actorId: emp.id,
      actorName: emp.fullName,
      action: 'DEPARTMENT_DELETED',
      entityType: 'department',
      entityId: deptId,
    });
  });

  return c.json({ ok: true });
});

adminRoutes.post('/categories', requirePermission(PERMISSIONS.ADMIN_CONFIG), async (c) => {
  const db = c.get('db');
  const schema = z.object({ name: z.string().trim().min(2).max(100), description: z.string().trim().optional() });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Category name required.' }, 400);
  const row = await db.queryOne<{ id: string }>(`INSERT INTO categories (name, description) VALUES ($1, $2) RETURNING id`, [
    parsed.data.name,
    parsed.data.description ?? null,
  ]);
  return c.json({ id: row!.id }, 201);
});

adminRoutes.post('/subcategories', requirePermission(PERMISSIONS.ADMIN_CONFIG), async (c) => {
  const db = c.get('db');
  const schema = z.object({ categoryId: z.string().uuid(), name: z.string().trim().min(2).max(100) });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Category ID and subcategory name required.' }, 400);
  const row = await db.queryOne<{ id: string }>(
    `INSERT INTO subcategories (category_id, name) VALUES ($1, $2) RETURNING id`,
    [parsed.data.categoryId, parsed.data.name]
  );
  return c.json({ id: row!.id }, 201);
});

adminRoutes.post('/partners', requirePermission(PERMISSIONS.ADMIN_CONFIG), async (c) => {
  const db = c.get('db');
  const schema = z.object({ name: z.string().trim().min(2).max(100), supportEmail: z.string().optional(), supportPhone: z.string().optional() });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Partner name required.' }, 400);
  const row = await db.queryOne<{ id: string }>(
    `INSERT INTO courier_partners (name, support_email, support_phone) VALUES ($1, $2, $3) RETURNING id`,
    [parsed.data.name, parsed.data.supportEmail ?? null, parsed.data.supportPhone ?? null]
  );
  return c.json({ id: row!.id }, 201);
});

adminRoutes.put('/sla-policies/:priority', requirePermission(PERMISSIONS.ADMIN_CONFIG), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const priority = c.req.param('priority')!.toUpperCase();
  const schema = z.object({
    firstResponseMinutes: z.number().int().min(15).max(10000),
    investigationReviewMinutes: z.number().int().min(30).max(50000),
    reminderBeforeMinutes: z.number().int().min(5).max(1440),
    autoEscalateAfterBreachMinutes: z.number().int().min(15).max(10000),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid SLA targets.' }, 400);

  await db.execute(
    `UPDATE sla_policies
     SET first_response_minutes = $2,
         investigation_review_minutes = $3,
         reminder_before_minutes = $4,
         auto_escalate_after_breach_minutes = $5,
         updated_at = NOW()
     WHERE priority = $1`,
    [
      priority,
      parsed.data.firstResponseMinutes,
      parsed.data.investigationReviewMinutes,
      parsed.data.reminderBeforeMinutes,
      parsed.data.autoEscalateAfterBreachMinutes,
    ]
  );

  await recordAuditLog(db, {
    actorType: 'EMPLOYEE',
    actorId: emp.id,
    actorName: emp.fullName,
    action: 'SLA_POLICY_UPDATED',
    entityType: 'sla_policy',
    entityId: priority,
    details: parsed.data,
  });
  return c.json({ ok: true });
});

adminRoutes.post('/holidays', requirePermission(PERMISSIONS.ADMIN_CONFIG), async (c) => {
  const db = c.get('db');
  const schema = z.object({ holidayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), name: z.string().trim().min(2).max(120) });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Valid YYYY-MM-DD holiday date and name required.' }, 400);

  const row = await db.queryOne<{ id: string }>(
    `INSERT INTO holidays (holiday_date, name) VALUES ($1::date, $2) ON CONFLICT (holiday_date) DO UPDATE SET name = EXCLUDED.name, is_active = TRUE RETURNING id`,
    [parsed.data.holidayDate, parsed.data.name]
  );
  return c.json({ id: row!.id }, 201);
});

adminRoutes.delete('/holidays/:id', requirePermission(PERMISSIONS.ADMIN_CONFIG), async (c) => {
  const db = c.get('db');
  await db.execute(`DELETE FROM holidays WHERE id = $1`, [c.req.param('id')]);
  return c.json({ ok: true });
});

adminRoutes.put('/email-templates/:key', requirePermission(PERMISSIONS.ADMIN_CONFIG), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const key = c.req.param('key');
  const schema = z.object({ subjectTemplate: z.string().min(3), bodyTemplate: z.string().min(5) });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Subject and body templates are required.' }, 400);

  await db.execute(
    `UPDATE email_templates SET subject_template = $2, body_template = $3, updated_at = NOW() WHERE key = $1`,
    [key, parsed.data.subjectTemplate, parsed.data.bodyTemplate]
  );
  await recordAuditLog(db, { actorType: 'EMPLOYEE', actorId: emp.id, actorName: emp.fullName, action: 'EMAIL_TEMPLATE_UPDATED', entityType: 'email_template', entityId: key });
  return c.json({ ok: true });
});

adminRoutes.put('/settings/:key', requirePermission(PERMISSIONS.ADMIN_CONFIG), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const key = c.req.param('key');
  const value = await c.req.json().catch(() => null);
  if (!value || typeof value !== 'object') return c.json({ error: 'Valid JSON settings object required.' }, 400);

  await db.execute(
    `INSERT INTO system_settings (key, value, updated_by, updated_at)
     VALUES ($1, $2::jsonb, $3, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = $3, updated_at = NOW()`,
    [key, JSON.stringify(value), emp.id]
  );
  await recordAuditLog(db, { actorType: 'EMPLOYEE', actorId: emp.id, actorName: emp.fullName, action: 'SYSTEM_SETTING_UPDATED', entityType: 'system_setting', entityId: key });
  return c.json({ ok: true });
});

// --- Audit Logs (SRS Section 22 & FR-025) ---
adminRoutes.get('/audit-logs', requirePermission(PERMISSIONS.ADMIN_AUDIT_LOGS), async (c) => {
  const db = c.get('db');
  const rows = await db.query(
    `SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200`
  );
  return c.json({ logs: rows });
});

// --- Email Queue & Delivery Retries (SRS Section 5.5 & FR-024) ---
adminRoutes.get('/notifications', requirePermission(PERMISSIONS.ADMIN_NOTIFICATIONS), async (c) => {
  const db = c.get('db');
  const notifications = await db.query(
    `SELECT n.*, t.ticket_number
     FROM notifications n
     LEFT JOIN tickets t ON t.id = n.ticket_id
     ORDER BY n.created_at DESC
     LIMIT 150`
  );
  return c.json({ notifications });
});

adminRoutes.post('/notifications/:id/resend', requirePermission(PERMISSIONS.ADMIN_NOTIFICATIONS), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const env = c.get('env');
  const id = c.req.param('id')!;

  await db.execute(`UPDATE notifications SET status = 'PENDING', next_attempt_at = NOW() WHERE id = $1`, [id]);
  const res = await dispatchSingleNotification(db, env, id);

  await recordAuditLog(db, {
    actorType: 'EMPLOYEE',
    actorId: emp.id,
    actorName: emp.fullName,
    action: 'NOTIFICATION_RESENT',
    entityType: 'notification',
    entityId: id,
    details: res,
  });

  return c.json(res);
});

adminRoutes.post('/notifications/process-queue', requirePermission(PERMISSIONS.ADMIN_NOTIFICATIONS), async (c) => {
  const processed = await processDueNotifications(c.get('db'), c.get('env'));
  return c.json({ processed });
});
