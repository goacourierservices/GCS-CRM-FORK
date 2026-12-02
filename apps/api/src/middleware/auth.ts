import type { Context, Next } from 'hono';
import { hasPermission, type PermissionCode, type RoleCode } from '@gcs/shared';
import type { HonoVariables } from '../types.js';
import { verifyJwt } from '../lib/crypto.js';
import { recordAuditLog } from '../services/auditService.js';

type AppContext = Context<{ Variables: HonoVariables }>;

export async function requireEmployeeAuth(c: AppContext, next: Next): Promise<Response | void> {
  const authHeader = c.req.header('Authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    return c.json({ error: 'Authentication required. Please sign in.' }, 401);
  }

  const env = c.get('env');
  const db = c.get('db');
  const payload = await verifyJwt(token, env.JWT_SECRET);

  if (!payload || payload.typ !== 'employee') {
    await recordAuditLog(db, {
      actorType: 'ANONYMOUS',
      action: 'AUTH_INVALID_TOKEN',
      entityType: 'auth',
      ipAddress: c.get('clientIp'),
    });
    return c.json({ error: 'Session expired or invalid. Please sign in again.' }, 401);
  }

  const profile = await db.queryOne<{
    id: string;
    employee_id: string;
    full_name: string;
    email: string;
    account_status: string;
    token_version: number;
    role_code: RoleCode;
    role_name: string;
    branch_id: string | null;
    department_id: string | null;
  }>(
    `SELECT p.id, p.employee_id, p.full_name, p.email, p.account_status, p.token_version,
            r.code AS role_code, r.name AS role_name, p.branch_id, p.department_id
     FROM profiles p
     JOIN roles r ON r.id = p.role_id
     WHERE p.id = $1`,
    [payload.sub]
  );

  // Prompt deactivation revocation (SRS Section 2.2 & 17)
  if (!profile || profile.account_status !== 'ACTIVE' || profile.token_version !== payload.tokenVersion) {
    await recordAuditLog(db, {
      actorType: 'EMPLOYEE',
      actorId: payload.sub,
      action: 'AUTH_REVOKED_OR_DEACTIVATED',
      entityType: 'profile',
      entityId: payload.sub,
      ipAddress: c.get('clientIp'),
      details: { accountStatus: profile?.account_status ?? 'MISSING' },
    });
    return c.json({ error: 'Account access has been revoked or deactivated. Contact an administrator.' }, 401);
  }

  c.set('employee', {
    id: profile.id,
    employeeId: profile.employee_id,
    fullName: profile.full_name,
    email: profile.email,
    roleCode: profile.role_code,
    roleName: profile.role_name,
    branchId: profile.branch_id,
    departmentId: profile.department_id,
  });

  await next();
}

export function requirePermission(permission: PermissionCode) {
  return async (c: AppContext, next: Next): Promise<Response | void> => {
    const emp = c.get('employee');
    if (!emp) {
      return c.json({ error: 'Authentication required.' }, 401);
    }
    if (!hasPermission(emp.roleCode, permission)) {
      await recordAuditLog(c.get('db'), {
        actorType: 'EMPLOYEE',
        actorId: emp.id,
        actorName: emp.fullName,
        action: 'FORBIDDEN_ACTION_ATTEMPT',
        entityType: 'permission',
        entityId: permission,
        ipAddress: c.get('clientIp'),
        details: { role: emp.roleCode, path: c.req.path, method: c.req.method },
      });
      return c.json({ error: 'You do not have permission to perform this action.' }, 403);
    }
    await next();
  };
}

export async function requireCustomerTrackAuth(c: AppContext, next: Next): Promise<Response | void> {
  const authHeader = c.req.header('Authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    return c.json({ error: 'OTP verification is required to view ticket details.' }, 401);
  }

  const env = c.get('env');
  const payload = await verifyJwt(token, env.JWT_SECRET);
  if (!payload || payload.typ !== 'customer_track' || !payload.ticketId || !payload.ticketNumber) {
    return c.json({ error: 'Verification session expired. Please verify with OTP again.' }, 401);
  }

  c.set('customerSession', {
    customerId: payload.sub,
    ticketId: payload.ticketId,
    ticketNumber: payload.ticketNumber,
  });

  await next();
}
