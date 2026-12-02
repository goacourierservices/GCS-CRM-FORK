import { createRealtime, pgParam, rawSql } from '@neon/realtime/server';
import { hasPermission, PERMISSIONS, ROLES } from '@gcs/shared';
import type { AppEnv } from './env.js';
import type { AuthEmployee } from '../types.js';

export interface LiveTicketRow {
  id: string;
  ticket_number: string;
  subject: string;
  priority: string;
  status: string;
  sla_breached: boolean;
  branch_id: string | null;
  assigned_to: string | null;
  created_at: Date;
  updated_at: Date;
}

export function extractDatabaseName(databaseUrl?: string): string {
  if (!databaseUrl) return 'neondb';
  try {
    const parsed = new URL(databaseUrl);
    const dbName = parsed.pathname.replace(/^\/+/, '');
    return dbName || 'neondb';
  } catch {
    return 'neondb';
  }
}

export async function sealStaffTicketsLiveQuery(env: AppEnv, emp: AuthEmployee) {
  if (!env.NEON_REALTIME_SECRET || !env.NEON_REALTIME_URL) {
    return null;
  }

  const realtime = createRealtime({
    secret: env.NEON_REALTIME_SECRET,
    db: extractDatabaseName(env.DATABASE_URL),
  });

  const baseSelect =
    'SELECT id, ticket_number, subject, priority, status, sla_breached, branch_id, assigned_to, created_at, updated_at FROM tickets';

  let query;
  if (hasPermission(emp.roleCode, PERMISSIONS.TICKET_VIEW_ALL)) {
    query = rawSql<LiveTicketRow>(`${baseSelect} ORDER BY created_at DESC LIMIT 20`);
  } else if (emp.roleCode === ROLES.BRANCH_MANAGER || emp.roleCode === ROLES.SUPPORT_EXECUTIVE) {
    if (emp.branchId) {
      query = rawSql<LiveTicketRow>(
        `${baseSelect} WHERE branch_id = $1 OR assigned_to = $2 ORDER BY created_at DESC LIMIT 20`,
        [pgParam.text('uuid', emp.branchId), pgParam.text('uuid', emp.id)]
      );
    } else {
      query = rawSql<LiveTicketRow>(
        `${baseSelect} WHERE assigned_to = $1 ORDER BY created_at DESC LIMIT 20`,
        [pgParam.text('uuid', emp.id)]
      );
    }
  } else {
    query = rawSql<LiveTicketRow>(
      `${baseSelect} WHERE assigned_to = $1 ORDER BY created_at DESC LIMIT 20`,
      [pgParam.text('uuid', emp.id)]
    );
  }

  return realtime.seal({ query });
}
