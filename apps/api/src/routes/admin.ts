import { Hono } from 'hono';
import { z } from 'zod';
import { PERMISSIONS } from '@gcs/shared';
import type { HonoVariables } from '../types.js';
import { requireEmployeeAuth, requirePermission } from '../middleware/auth.js';
import { hashPassword } from '../lib/crypto.js';
import { recordAuditLog } from '../services/auditService.js';
import { dispatchSingleNotification, processDueNotifications } from '../services/notificationService.js';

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
    email: z.string().trim().toLowerCase().email(),
    phone: z.string().trim().max(30).optional().nullable(),
    password: z.string().min(8).max(128),
    roleId: z.string().uuid(),
    branchId: z.string().uuid().optional().nullable(),
    departmentId: z.string().uuid().optional().nullable(),
    designation: z.string().trim().max(100).optional().nullable(),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid employee details.' }, 400);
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
        parsed.data.roleId,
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
  const userId = c.req.param('id');

  const schema = z.object({
    fullName: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().max(30).optional().nullable(),
    roleId: z.string().uuid().optional(),
    branchId: z.string().uuid().optional().nullable(),
    departmentId: z.string().uuid().optional().nullable(),
    designation: z.string().trim().max(100).optional().nullable(),
    accountStatus: z.enum(['ACTIVE', 'DEACTIVATED']).optional(),
    newPassword: z.string().min(8).max(128).optional(),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid update fields.' }, 400);

  if (userId === emp.id && parsed.data.accountStatus === 'DEACTIVATED') {
    return c.json({ error: 'You cannot deactivate your own administrator account.' }, 400);
  }

  const passwordHash = parsed.data.newPassword ? await hashPassword(parsed.data.newPassword) : null;
  const bumpVersion = parsed.data.accountStatus === 'DEACTIVATED' || Boolean(passwordHash) || Boolean(parsed.data.roleId);

  await db.execute(
    `UPDATE profiles
     SET full_name = COALESCE($2, full_name),
         phone = COALESCE($3, phone),
         role_id = COALESCE($4, role_id),
         branch_id = CASE WHEN $5::boolean THEN $6 ELSE branch_id END,
         department_id = CASE WHEN $7::boolean THEN $8 ELSE department_id END,
         designation = COALESCE($9, designation),
         account_status = COALESCE($10, account_status),
         password_hash = COALESCE($11, password_hash),
         token_version = CASE WHEN $12 THEN token_version + 1 ELSE token_version END,
         updated_at = NOW()
     WHERE id = $1`,
    [
      userId,
      parsed.data.fullName ?? null,
      parsed.data.phone ?? null,
      parsed.data.roleId ?? null,
      parsed.data.branchId !== undefined,
      parsed.data.branchId ?? null,
      parsed.data.departmentId !== undefined,
      parsed.data.departmentId ?? null,
      parsed.data.designation ?? null,
      parsed.data.accountStatus ?? null,
      passwordHash,
      bumpVersion,
    ]
  );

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

// --- Configuration: Branches, Departments, Categories, Partners, SLAs, Holidays, Templates, Settings ---
adminRoutes.get('/config', requirePermission(PERMISSIONS.ADMIN_CONFIG), async (c) => {
  const db = c.get('db');
  const [branches, departments, categories, subcategories, partners, slaPolicies, holidays, emailTemplates, settings] =
    await Promise.all([
      db.query(`SELECT * FROM branches ORDER BY name ASC`),
      db.query(`SELECT * FROM departments ORDER BY name ASC`),
      db.query(`SELECT * FROM categories ORDER BY sort_order ASC, name ASC`),
      db.query(`SELECT * FROM subcategories ORDER BY sort_order ASC, name ASC`),
      db.query(`SELECT * FROM courier_partners ORDER BY name ASC`),
      db.query(`SELECT * FROM sla_policies ORDER BY CASE priority WHEN 'URGENT' THEN 1 WHEN 'HIGH' THEN 2 WHEN 'NORMAL' THEN 3 ELSE 4 END`),
      db.query(`SELECT id, TO_CHAR(holiday_date, 'YYYY-MM-DD') AS holiday_date, name, is_active FROM holidays ORDER BY holiday_date ASC`),
      db.query(`SELECT * FROM email_templates ORDER BY name ASC`),
      db.query(`SELECT * FROM system_settings ORDER BY key ASC`),
    ]);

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
  });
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
