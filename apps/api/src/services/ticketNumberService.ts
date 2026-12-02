import { formatTicketNumber, getZonedParts } from '@gcs/shared';
import type { DbClient } from '../db/types.js';

/**
 * Generates an immutable, unique, atomic ticket number (GCS-YYYY-000001)
 * using PostgreSQL row-level UPSERT locking on ticket_sequences.
 */
export async function generateNextTicketNumber(
  tx: DbClient,
  now = new Date(),
  timezone = 'Asia/Kolkata'
): Promise<string> {
  const { year } = getZonedParts(now, timezone);
  const settingRow = await tx.queryOne<{ value: { prefix?: string } }>(
    `SELECT value FROM system_settings WHERE key = 'ticket_policy'`
  );
  const prefix = settingRow?.value?.prefix || 'GCS';

  const row = await tx.queryOne<{ last_seq: number }>(
    `INSERT INTO ticket_sequences (year, last_seq)
     VALUES ($1, 1)
     ON CONFLICT (year) DO UPDATE SET last_seq = ticket_sequences.last_seq + 1
     RETURNING last_seq`,
    [year]
  );

  if (!row) {
    throw new Error('Failed to allocate atomic ticket sequence number');
  }

  return formatTicketNumber(year, row.last_seq, prefix);
}
