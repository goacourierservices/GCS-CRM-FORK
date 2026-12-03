import { Hono } from 'hono';
import { z } from 'zod';
import { ROLE_PERMISSIONS, type RoleCode } from '@gcs/shared';
import type { HonoVariables } from '../types.js';
import { hashPassword, signJwt, verifyPassword } from '../lib/crypto.js';
import { recordAuditLog } from '../services/auditService.js';
import { requireEmployeeAuth } from '../middleware/auth.js';

export const authRoutes = new Hono<{ Variables: HonoVariables }>();

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().regex(/^[^\s@]+@[^\s@]+$/, 'Valid login email is required.'),
  password: z.string().min(6),
});

// Note: Public employee registration is intentionally disabled per SRS Section 2.2.

authRoutes.post('/login', async (c) => {
  const db = c.get('db');
  const env = c.get('env');
  const rateLimiter = c.get('rateLimiter');
  const ip = c.get('clientIp');

  const rl = rateLimiter.check(`login:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return c.json({ error: `Too many login attempts. Please retry in ${rl.resetInSeconds}s.` }, 429);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Valid email and password are required.' }, 400);
  }

  const profile = await db.queryOne<{
    id: string;
    employee_id: string;
    full_name: string;
    email: string;
    password_hash: string;
    account_status: string;
    token_version: number;
    role_code: RoleCode;
    role_name: string;
    branch_id: string | null;
    department_id: string | null;
  }>(
    `SELECT p.id, p.employee_id, p.full_name, p.email, p.password_hash, p.account_status,
            p.token_version, r.code AS role_code, r.name AS role_name, p.branch_id, p.department_id
     FROM profiles p
     JOIN roles r ON r.id = p.role_id
     WHERE LOWER(p.email) = $1`,
    [parsed.data.email]
  );

  if (!profile) {
    await recordAuditLog(db, {
      actorType: 'ANONYMOUS',
      action: 'LOGIN_FAILED',
      entityType: 'auth',
      ipAddress: ip,
      details: { email: parsed.data.email, reason: 'USER_NOT_FOUND' },
    });
    return c.json({ error: 'Invalid email or password.' }, 401);
  }

  if (profile.account_status !== 'ACTIVE') {
    await recordAuditLog(db, {
      actorType: 'EMPLOYEE',
      actorId: profile.id,
      actorName: profile.full_name,
      action: 'LOGIN_BLOCKED_DEACTIVATED',
      entityType: 'profile',
      entityId: profile.id,
      ipAddress: ip,
    });
    return c.json({ error: 'This employee account is deactivated. Please contact your administrator.' }, 403);
  }

  const valid = await verifyPassword(parsed.data.password, profile.password_hash);
  if (!valid) {
    await recordAuditLog(db, {
      actorType: 'EMPLOYEE',
      actorId: profile.id,
      actorName: profile.full_name,
      action: 'LOGIN_FAILED',
      entityType: 'profile',
      entityId: profile.id,
      ipAddress: ip,
      details: { reason: 'BAD_PASSWORD' },
    });
    return c.json({ error: 'Invalid email or password.' }, 401);
  }

  await db.execute(`UPDATE profiles SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1`, [profile.id]);

  const token = await signJwt(
    {
      sub: profile.id,
      typ: 'employee',
      role: profile.role_code,
      tokenVersion: profile.token_version,
    },
    env.JWT_SECRET,
    60 * 60 * 8 // 8-hour work session
  );

  await recordAuditLog(db, {
    actorType: 'EMPLOYEE',
    actorId: profile.id,
    actorName: profile.full_name,
    action: 'LOGIN_SUCCESS',
    entityType: 'profile',
    entityId: profile.id,
    ipAddress: ip,
  });

  return c.json({
    token,
    user: {
      id: profile.id,
      employeeId: profile.employee_id,
      fullName: profile.full_name,
      email: profile.email,
      roleCode: profile.role_code,
      roleName: profile.role_name,
      branchId: profile.branch_id,
      departmentId: profile.department_id,
      permissions: ROLE_PERMISSIONS[profile.role_code] ?? [],
    },
  });
});

authRoutes.get('/me', requireEmployeeAuth, async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const full = await db.queryOne<{
    designation: string | null;
    phone: string | null;
    branch_name: string | null;
    department_name: string | null;
    last_login_at: string | null;
  }>(
    `SELECT p.designation, p.phone, b.name AS branch_name, d.name AS department_name, p.last_login_at
     FROM profiles p
     LEFT JOIN branches b ON b.id = p.branch_id
     LEFT JOIN departments d ON d.id = p.department_id
     WHERE p.id = $1`,
    [emp.id]
  );

  return c.json({
    user: {
      ...emp,
      designation: full?.designation ?? null,
      phone: full?.phone ?? null,
      branchName: full?.branch_name ?? null,
      departmentName: full?.department_name ?? null,
      lastLoginAt: full?.last_login_at ?? null,
      permissions: ROLE_PERMISSIONS[emp.roleCode] ?? [],
    },
  });
});

authRoutes.patch('/me', requireEmployeeAuth, async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const body = await c.req.json().catch(() => null);

  const schema = z.object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120).optional(),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[^\s@]+@[^\s@]+$/, 'Valid login email is required.')
      .max(254)
      .optional(),
    phone: z.string().trim().max(30).optional().nullable(),
    designation: z.string().trim().max(100).optional().nullable(),
    departmentId: z.string().uuid().optional().nullable(),
  });

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid profile update fields.' }, 400);
  }

  if (parsed.data.email) {
    const conflict = await db.queryOne<{ id: string }>(
      `SELECT id FROM profiles WHERE LOWER(email) = $1 AND id != $2`,
      [parsed.data.email, emp.id]
    );
    if (conflict) {
      return c.json({ error: 'That email address is already registered to another staff account.' }, 400);
    }
  }

  if (parsed.data.departmentId) {
    const dept = await db.queryOne<{ id: string }>(
      `SELECT id FROM departments WHERE id = $1 AND is_active = TRUE`,
      [parsed.data.departmentId]
    );
    if (!dept) {
      return c.json({ error: 'Selected department is not active.' }, 400);
    }
  }

  const normalizedPhone = parsed.data.phone === undefined ? undefined : parsed.data.phone?.trim() || null;
  const normalizedDesignation =
    parsed.data.designation === undefined ? undefined : parsed.data.designation?.trim() || null;

  await db.execute(
    `UPDATE profiles
     SET full_name = COALESCE($2, full_name),
         email = COALESCE($3, email),
         phone = CASE WHEN $4::boolean THEN $5 ELSE phone END,
         designation = CASE WHEN $6::boolean THEN $7 ELSE designation END,
         department_id = CASE WHEN $8::boolean THEN $9 ELSE department_id END,
         updated_at = NOW()
     WHERE id = $1`,
    [
      emp.id,
      parsed.data.fullName ?? null,
      parsed.data.email ?? null,
      parsed.data.phone !== undefined,
      normalizedPhone ?? null,
      parsed.data.designation !== undefined,
      normalizedDesignation ?? null,
      parsed.data.departmentId !== undefined,
      parsed.data.departmentId ?? null,
    ]
  );

  await recordAuditLog(db, {
    actorType: 'EMPLOYEE',
    actorId: emp.id,
    actorName: parsed.data.fullName ?? emp.fullName,
    action: 'PROFILE_SELF_UPDATED',
    entityType: 'profile',
    entityId: emp.id,
    ipAddress: c.get('clientIp'),
    details: {
      fullNameChanged: parsed.data.fullName !== undefined,
      emailChanged: parsed.data.email !== undefined,
      phoneUpdated: parsed.data.phone !== undefined,
      designationUpdated: parsed.data.designation !== undefined,
      departmentUpdated: parsed.data.departmentId !== undefined,
    },
  });

  const updated = await db.queryOne<{
    employee_id: string;
    full_name: string;
    email: string;
    designation: string | null;
    phone: string | null;
    branch_id: string | null;
    department_id: string | null;
    branch_name: string | null;
    department_name: string | null;
    last_login_at: string | null;
  }>(
    `SELECT p.employee_id, p.full_name, p.email, p.designation, p.phone,
            p.branch_id, p.department_id, b.name AS branch_name, d.name AS department_name, p.last_login_at
     FROM profiles p
     LEFT JOIN branches b ON b.id = p.branch_id
     LEFT JOIN departments d ON d.id = p.department_id
     WHERE p.id = $1`,
    [emp.id]
  );

  return c.json({
    user: {
      id: emp.id,
      employeeId: updated?.employee_id ?? emp.employeeId,
      fullName: updated?.full_name ?? emp.fullName,
      email: updated?.email ?? emp.email,
      roleCode: emp.roleCode,
      roleName: emp.roleName,
      branchId: updated?.branch_id ?? emp.branchId,
      departmentId: updated?.department_id ?? emp.departmentId,
      designation: updated?.designation ?? null,
      phone: updated?.phone ?? null,
      branchName: updated?.branch_name ?? null,
      departmentName: updated?.department_name ?? null,
      lastLoginAt: updated?.last_login_at ?? null,
      permissions: ROLE_PERMISSIONS[emp.roleCode] ?? [],
    },
  });
});

authRoutes.post('/change-password', requireEmployeeAuth, async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const body = await c.req.json().catch(() => null);
  const schema = z.object({
    currentPassword: z.string().min(6),
    newPassword: z.string().min(8).max(128),
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'New password must be at least 8 characters.' }, 400);
  }

  const row = await db.queryOne<{ password_hash: string }>(`SELECT password_hash FROM profiles WHERE id = $1`, [emp.id]);
  if (!row || !(await verifyPassword(parsed.data.currentPassword, row.password_hash))) {
    return c.json({ error: 'Current password is incorrect.' }, 400);
  }

  const newHash = await hashPassword(parsed.data.newPassword);
  await db.execute(`UPDATE profiles SET password_hash = $2, updated_at = NOW() WHERE id = $1`, [emp.id, newHash]);

  await recordAuditLog(db, {
    actorType: 'EMPLOYEE',
    actorId: emp.id,
    actorName: emp.fullName,
    action: 'PASSWORD_CHANGED',
    entityType: 'profile',
    entityId: emp.id,
    ipAddress: c.get('clientIp'),
  });

  return c.json({ ok: true });
});
