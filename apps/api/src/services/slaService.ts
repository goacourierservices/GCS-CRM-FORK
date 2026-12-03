import {
  addWorkingMinutes,
  DEFAULT_BUSINESS_HOURS,
  DEFAULT_SLA_POLICIES,
  type BusinessHoursConfig,
  type TicketPriority,
} from '@gcs/shared';
import type { DbClient } from '../db/types.js';
import type { AttachmentStorage } from '../lib/storage.js';
import { recordAuditLog } from './auditService.js';
import { sendTicketClosurePdfEmail } from './closurePdfService.js';
import { queueNotification } from './notificationService.js';
import type { AppEnv } from '../lib/env.js';

function getZonedDateParts(
  date: Date,
  timeZone: string
): { year: number; month: number; day: number; hour: number; minute: number; second: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hour12: false,
  }).formatToParts(date);
  const pick = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const rawHour = pick('hour');
  return {
    year: pick('year'),
    month: pick('month'),
    day: pick('day'),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: pick('minute'),
    second: pick('second'),
  };
}

function zonedWallClockToUtc(year: number, month: number, day: number, timeZone: string): Date {
  let utcMs = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  for (let i = 0; i < 2; i++) {
    const p = getZonedDateParts(new Date(utcMs), timeZone);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0);
    const target = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
    utcMs += target - asUtc;
  }
  return new Date(utcMs);
}

/**
 * Tickets resolved in a calendar month are retained through the 2nd of the following month
 * in `timeZone` (Asia/Kolkata by default), and deleted automatically from the 3rd onward.
 */
export function getResolvedRetentionCutoff(now: Date, timeZone = 'Asia/Kolkata'): Date {
  const { year, month, day } = getZonedDateParts(now, timeZone);
  let cutoffYear = year;
  let cutoffMonth = month;
  if (day <= 2) {
    cutoffMonth -= 1;
    if (cutoffMonth < 1) {
      cutoffMonth = 12;
      cutoffYear -= 1;
    }
  }
  return zonedWallClockToUtc(cutoffYear, cutoffMonth, 1, timeZone);
}

export async function loadBusinessHoursConfig(db: DbClient): Promise<BusinessHoursConfig> {
  const setting = await db.queryOne<{
    value: { timezone?: string; startTime?: string; endTime?: string; workingDays?: number[] };
  }>(`SELECT value FROM system_settings WHERE key = 'business_hours'`);

  const holidays = await db.query<{ holiday_date: string | Date }>(
    `SELECT TO_CHAR(holiday_date, 'YYYY-MM-DD') AS holiday_date FROM holidays WHERE is_active = TRUE`
  );

  return {
    timezone: setting?.value?.timezone || DEFAULT_BUSINESS_HOURS.timezone,
    startTime: setting?.value?.startTime || DEFAULT_BUSINESS_HOURS.startTime,
    endTime: setting?.value?.endTime || DEFAULT_BUSINESS_HOURS.endTime,
    workingDays: setting?.value?.workingDays || DEFAULT_BUSINESS_HOURS.workingDays,
    holidayDates: holidays.map((h) => String(h.holiday_date).slice(0, 10)),
  };
}

export async function calculateSlaDeadlines(
  db: DbClient,
  priority: TicketPriority,
  startAt = new Date()
): Promise<{ firstResponseDueAt: Date; dueAt: Date }> {
  const bh = await loadBusinessHoursConfig(db);
  const policy = await db.queryOne<{
    first_response_minutes: number;
    investigation_review_minutes: number;
  }>(`SELECT first_response_minutes, investigation_review_minutes FROM sla_policies WHERE priority = $1`, [priority]);

  const fallback = DEFAULT_SLA_POLICIES[priority];
  const firstResponseMinutes = policy?.first_response_minutes ?? fallback.firstResponseMinutes;
  const reviewMinutes = policy?.investigation_review_minutes ?? fallback.investigationReviewMinutes;

  return {
    firstResponseDueAt: addWorkingMinutes(startAt, firstResponseMinutes, bh),
    dueAt: addWorkingMinutes(startAt, reviewMinutes, bh),
  };
}

/**
 * Runs SLA overdue detection, notifies assigned employee + managers,
 * escalates prolonged unresolved tickets, closes stale RESOLVED tickets
 * only when there is no recent customer activity (SRS Sections 13 & 15),
 * and automatically removes prior-month resolved tickets after the 2nd of the next month
 * after emailing the customer a closure PDF.
 */
export async function runSlaAndLifecycleSweep(
  db: DbClient,
  env: AppEnv,
  options?: { now?: Date; storage?: AttachmentStorage }
): Promise<{
  newlyBreached: number;
  escalated: number;
  autoClosed: number;
  autoDeleted: number;
}> {
  const now = options?.now ?? new Date();
  let newlyBreached = 0;
  let escalated = 0;
  let autoClosed = 0;
  let autoDeleted = 0;

  // 1. Detect newly overdue tickets (exclude RESOLVED/CLOSED)
  const overdueTickets = await db.query<{
    id: string;
    ticket_number: string;
    priority: TicketPriority;
    status: string;
    due_at: string;
    assigned_to: string | null;
    assignee_email: string | null;
    assignee_name: string | null;
  }>(
    `SELECT t.id, t.ticket_number, t.priority, t.status, t.due_at, t.assigned_to,
            p.email AS assignee_email, p.full_name AS assignee_name
     FROM tickets t
     LEFT JOIN profiles p ON p.id = t.assigned_to
     WHERE t.status NOT IN ('RESOLVED', 'CLOSED')
       AND t.due_at IS NOT NULL
       AND t.due_at < $1
       AND t.sla_breached = FALSE`,
    [now.toISOString()]
  );

  for (const t of overdueTickets) {
    await db.execute(`UPDATE tickets SET sla_breached = TRUE, updated_at = NOW() WHERE id = $1`, [t.id]);
    newlyBreached++;

    await recordAuditLog(db, {
      actorType: 'SYSTEM',
      actorName: 'SLA Monitor',
      action: 'SLA_BREACHED',
      entityType: 'ticket',
      entityId: t.id,
      details: { ticketNumber: t.ticket_number, priority: t.priority, dueAt: t.due_at },
    });

    if (t.assignee_email) {
      await queueNotification(db, env, {
        ticketId: t.id,
        eventType: 'SLA_OVERDUE',
        templateKey: 'SLA_OVERDUE',
        recipientEmail: t.assignee_email,
        recipientName: t.assignee_name || 'Assigned Employee',
        idempotencyKey: `sla-overdue-${t.id}-assignee`,
        variables: {
          ticketNumber: t.ticket_number,
          priority: t.priority,
          status: t.status,
          dueAtIST: t.due_at,
          staffUrl: `${env.APP_URL}/staff/tickets/${t.id}`,
        },
      });
    }

    await queueNotification(db, env, {
      ticketId: t.id,
      eventType: 'SLA_OVERDUE',
      templateKey: 'SLA_OVERDUE',
      recipientEmail: env.GCS_MANAGEMENT_EMAIL,
      recipientName: 'Support Management',
      idempotencyKey: `sla-overdue-${t.id}-mgmt`,
      variables: {
        ticketNumber: t.ticket_number,
        priority: t.priority,
        status: t.status,
        dueAtIST: t.due_at,
        staffUrl: `${env.APP_URL}/staff/tickets/${t.id}`,
      },
    });
  }

  // 2. Auto-escalate prolonged breached tickets per sla_policies.auto_escalate_after_breach_minutes
  const toEscalate = await db.query<{
    id: string;
    ticket_number: string;
    priority: string;
    status: string;
  }>(
    `SELECT t.id, t.ticket_number, t.priority, t.status
     FROM tickets t
     JOIN sla_policies sp ON sp.priority = t.priority
     WHERE t.sla_breached = TRUE
       AND t.escalation_level = 0
       AND t.status NOT IN ('ESCALATED', 'RESOLVED', 'CLOSED')
       AND t.due_at + (sp.auto_escalate_after_breach_minutes * INTERVAL '1 minute') < NOW()`
  );

  for (const t of toEscalate) {
    await db.transaction(async (tx) => {
      await tx.execute(
        `UPDATE tickets
         SET status = 'ESCALATED', escalation_level = 1, escalated_at = NOW(), updated_at = NOW()
         WHERE id = $1`,
        [t.id]
      );
      await tx.execute(
        `INSERT INTO status_history (ticket_id, from_status, to_status, changed_by_type, changed_by_name, reason)
         VALUES ($1, $2, 'ESCALATED', 'SYSTEM', 'SLA Escalation Engine', 'Prolonged unresolved SLA breach auto-escalation')`,
        [t.id, t.status]
      );
    });

    escalated++;
    await queueNotification(db, env, {
      ticketId: t.id,
      eventType: 'TICKET_ESCALATED',
      templateKey: 'TICKET_ESCALATED',
      recipientEmail: env.GCS_MANAGEMENT_EMAIL,
      recipientName: 'Support Manager',
      idempotencyKey: `auto-escalate-${t.id}-l1`,
      variables: {
        ticketNumber: t.ticket_number,
        priority: t.priority,
        reason: 'Prolonged unresolved SLA breach',
        staffUrl: `${env.APP_URL}/staff/tickets/${t.id}`,
      },
    });
  }

  // 3. Auto-close RESOLVED tickets after configurable days ONLY if no active unresolved action & no newer customer reply
  const policyRow = await db.queryOne<{ value: { autoCloseDays?: number } }>(
    `SELECT value FROM system_settings WHERE key = 'ticket_policy'`
  );
  const autoCloseDays = policyRow?.value?.autoCloseDays ?? 7;

  const readyToClose = await db.query<{
    id: string;
    ticket_number: string;
    customer_email: string;
    customer_name: string;
  }>(
    `SELECT t.id, t.ticket_number, c.email AS customer_email, c.full_name AS customer_name
     FROM tickets t
     JOIN customers c ON c.id = t.customer_id
     WHERE t.status = 'RESOLVED'
       AND t.resolved_at IS NOT NULL
       AND t.resolved_at + ($1::int * INTERVAL '1 day') < NOW()
       AND NOT EXISTS (
         SELECT 1 FROM investigations inv
         WHERE inv.ticket_id = t.id AND inv.next_followup_date IS NOT NULL AND inv.followup_completed_at IS NULL
       )
       AND NOT EXISTS (
         SELECT 1 FROM ticket_comments tc
         WHERE tc.ticket_id = t.id AND tc.sender_type = 'CUSTOMER' AND tc.created_at > t.resolved_at
       )`,
    [autoCloseDays]
  );

  for (const t of readyToClose) {
    await db.transaction(async (tx) => {
      await tx.execute(
        `UPDATE tickets SET status = 'CLOSED', closed_at = NOW(), updated_at = NOW() WHERE id = $1`,
        [t.id]
      );
      await tx.execute(
        `INSERT INTO status_history (ticket_id, from_status, to_status, changed_by_type, changed_by_name, reason)
         VALUES ($1, 'RESOLVED', 'CLOSED', 'SYSTEM', 'Auto-Closure Policy', $2)`,
        [t.id, `Automatically closed after ${autoCloseDays} calendar days without pending response or open follow-up.`]
      );
    });
    autoClosed++;

    await sendTicketClosurePdfEmail(db, env, t.id, {
      idempotencyKey: `close-pdf-${t.id}`,
      detachFromTicket: false,
      closureReason: `Automatically closed after ${autoCloseDays} calendar days without pending response or open follow-up.`,
    });
  }

  // 4. Automatically delete tickets resolved in earlier months after the 2nd of the next month
  const retentionCutoff = getResolvedRetentionCutoff(now, env.APP_TIMEZONE || 'Asia/Kolkata');
  const expiredResolved = await db.query<{
    id: string;
    ticket_number: string;
    status: string;
    resolved_at: string | null;
    closed_at: string | null;
  }>(
    `SELECT t.id, t.ticket_number, t.status, t.resolved_at, t.closed_at
     FROM tickets t
     WHERE t.status IN ('RESOLVED', 'CLOSED')
       AND COALESCE(t.resolved_at, t.closed_at) IS NOT NULL
       AND COALESCE(t.resolved_at, t.closed_at) < $1::timestamptz
     ORDER BY COALESCE(t.resolved_at, t.closed_at) ASC
     LIMIT 50`,
    [retentionCutoff.toISOString()]
  );

  for (const t of expiredResolved) {
    const existingClosedPdf = await db.queryOne<{
      id: string;
      payload: { attachments?: unknown[] } | null;
    }>(
      `SELECT id, payload
       FROM notifications
       WHERE ticket_id = $1 AND event_type = 'TICKET_CLOSED'
       ORDER BY created_at DESC
       LIMIT 1`,
      [t.id]
    );

    if (!existingClosedPdf?.payload?.attachments?.length) {
      await sendTicketClosurePdfEmail(db, env, t.id, {
        idempotencyKey: `close-pdf-${t.id}`,
        detachFromTicket: true,
        closureReason: 'Automatically closed and archived after the 2nd of the following month.',
        closedAt: t.closed_at || now,
        ticketDeleted: true,
      });
    }

    const attachmentRows = await db.query<{ storage_key: string }>(
      `SELECT storage_key FROM attachments WHERE ticket_id = $1`,
      [t.id]
    );

    await db.transaction(async (tx) => {
      await tx.execute(
        `UPDATE notifications SET ticket_id = NULL WHERE ticket_id = $1 AND event_type = 'TICKET_CLOSED'`,
        [t.id]
      );
      await tx.execute(`DELETE FROM tickets WHERE id = $1`, [t.id]);
      await tx.execute(
        `DELETE FROM customers c WHERE NOT EXISTS (SELECT 1 FROM tickets tk WHERE tk.customer_id = c.id)`
      );
      await recordAuditLog(tx, {
        actorType: 'SYSTEM',
        actorName: 'Monthly Retention Policy',
        action: 'TICKET_AUTO_DELETED',
        entityType: 'ticket',
        entityId: t.id,
        details: {
          ticketNumber: t.ticket_number,
          previousStatus: t.status,
          resolvedAt: t.resolved_at,
          closedAt: t.closed_at,
          retentionCutoffUtc: retentionCutoff.toISOString(),
        },
      });
    });

    if (options?.storage?.delete) {
      for (const att of attachmentRows) {
        await options.storage.delete(att.storage_key).catch(() => undefined);
      }
    }

    autoDeleted++;
  }

  return { newlyBreached, escalated, autoClosed, autoDeleted };
}
