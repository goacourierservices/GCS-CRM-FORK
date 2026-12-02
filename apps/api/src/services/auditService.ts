import type { DbClient } from '../db/types.js';

export interface AuditEntry {
  actorType: 'CUSTOMER' | 'EMPLOYEE' | 'SYSTEM' | 'ANONYMOUS';
  actorId?: string | null;
  actorName?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  ipAddress?: string | null;
  details?: Record<string, unknown>;
}

export async function recordAuditLog(db: DbClient, entry: AuditEntry): Promise<void> {
  await db.execute(
    `INSERT INTO audit_logs (actor_type, actor_id, actor_name, action, entity_type, entity_id, ip_address, details)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
    [
      entry.actorType,
      entry.actorId ?? null,
      entry.actorName ?? null,
      entry.action,
      entry.entityType,
      entry.entityId ?? null,
      entry.ipAddress ?? null,
      JSON.stringify(entry.details ?? {}),
    ]
  );
}
