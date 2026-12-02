import type { DbClient } from '../db/types.js';
import type { AppEnv } from '../lib/env.js';

export interface QueueNotificationInput {
  ticketId?: string | null;
  eventType: string;
  templateKey: string;
  recipientEmail: string;
  recipientName?: string | null;
  idempotencyKey: string;
  variables: Record<string, string>;
}

function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? '');
}

const BACKOFF_MINUTES = [1, 5, 15, 60, 180];

/**
 * Queues a notification record idempotently and attempts asynchronous/non-blocking delivery.
 * Ticket creation NEVER depends on email delivery succeeding (SRS Section 5.5).
 */
export async function queueNotification(
  db: DbClient,
  env: AppEnv,
  input: QueueNotificationInput
): Promise<{ notificationId: string | null }> {
  const tpl = await db.queryOne<{ subject_template: string; body_template: string }>(
    `SELECT subject_template, body_template FROM email_templates WHERE key = $1`,
    [input.templateKey]
  );

  const subject = tpl
    ? renderTemplate(tpl.subject_template, input.variables)
    : `GCS Helpdesk Notification – ${input.variables.ticketNumber || ''}`;
  const body = tpl
    ? renderTemplate(tpl.body_template, input.variables)
    : JSON.stringify(input.variables, null, 2);

  const payload = { ...input.variables, renderedBody: body };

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
    return { notificationId: null };
  }

  // Best-effort immediate dispatch (errors are caught and recorded for bounded retry)
  await dispatchSingleNotification(db, env, inserted.id).catch(() => undefined);

  return { notificationId: inserted.id };
}

export async function dispatchSingleNotification(
  db: DbClient,
  env: AppEnv,
  notificationId: string
): Promise<{ sent: boolean; error?: string }> {
  const row = await db.queryOne<{
    id: string;
    recipient_email: string;
    recipient_name: string | null;
    subject: string;
    payload: { renderedBody?: string };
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

    if (env.EMAIL_SERVICE_URL) {
      const response = await fetch(`${env.EMAIL_SERVICE_URL.replace(/\/$/, '')}/send`, {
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
          text: row.payload?.renderedBody || '',
          idempotencyKey: row.idempotency_key,
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Email service HTTP ${response.status}: ${errText.slice(0, 300)}`);
      }
      const resJson = (await response.json()) as { messageId?: string };
      providerMessageId = resJson.messageId || providerMessageId;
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
    return { sent: false, error: message };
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
