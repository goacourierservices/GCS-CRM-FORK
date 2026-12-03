import { Hono } from 'hono';
import { z } from 'zod';
import {
  hasPermission,
  investigationSchema,
  partnerFollowupSchema,
  PERMISSIONS,
  RESOLUTION_CATEGORIES,
  resolutionSchema,
  ROLES,
  ticketAssignmentSchema,
  ticketPriorityUpdateSchema,
  ticketStatusUpdateSchema,
  validateStatusTransition,
  type TicketPriority,
  type TicketStatus,
} from '@gcs/shared';
import type { AuthEmployee, HonoVariables } from '../types.js';
import { requireEmployeeAuth, requirePermission } from '../middleware/auth.js';
import { recordAuditLog } from '../services/auditService.js';
import {
  generateTicketClosurePdf,
  generateTicketReferencePdf,
  loadTicketClosureData,
  sendTicketClosurePdfEmail,
} from '../services/closurePdfService.js';
import { queueNotification } from '../services/notificationService.js';
import { calculateSlaDeadlines } from '../services/slaService.js';
import {
  createSignedDownloadPath,
  saveValidatedAttachments,
  validateAttachments,
  type UploadedFileInput,
} from '../services/attachmentService.js';
import { signAttachmentToken } from '../lib/crypto.js';
import { buildWhatsAppClickToChatUrl, sendWhatsAppCustomerMessage } from '../services/whatsappService.js';
import { sealStaffTicketsLiveQuery } from '../lib/realtime.js';

export const staffRoutes = new Hono<{ Variables: HonoVariables }>();
staffRoutes.use('*', requireEmployeeAuth);

staffRoutes.post('/realtime/tickets', async (c) => {
  const emp = c.get('employee')!;
  const env = c.get('env');
  const sealed = await sealStaffTicketsLiveQuery(env, emp);
  if (!sealed) {
    return c.json({ enabled: false, sealed: null });
  }
  return c.json({ enabled: true, sealed });
});

function buildScopeFilter(emp: AuthEmployee, params: unknown[]): string {
  if (hasPermission(emp.roleCode, PERMISSIONS.TICKET_VIEW_ALL)) {
    return '1=1';
  }
  if (emp.roleCode === ROLES.BRANCH_MANAGER) {
    if (emp.branchId) {
      params.push(emp.branchId, emp.id);
      return `(t.branch_id = $${params.length - 1} OR t.assigned_to = $${params.length})`;
    }
    params.push(emp.id);
    return `t.assigned_to = $${params.length}`;
  }
  // Support Executive: assigned to self or in own branch
  if (emp.branchId) {
    params.push(emp.id, emp.branchId);
    return `(t.assigned_to = $${params.length - 1} OR t.branch_id = $${params.length})`;
  }
  params.push(emp.id);
  return `t.assigned_to = $${params.length}`;
}

async function loadPermittedTicket(emp: AuthEmployee, ticketId: string, db: HonoVariables['db']) {
  const params: unknown[] = [ticketId];
  const scope = buildScopeFilter(emp, params);
  return db.queryOne<{
    id: string;
    ticket_number: string;
    customer_id: string;
    tracking_number: string | null;
    category_id: string;
    subcategory_id: string | null;
    subject: string;
    description: string;
    priority: TicketPriority;
    status: TicketStatus;
    branch_id: string | null;
    department_id: string | null;
    assigned_to: string | null;
    first_response_due_at: string | null;
    due_at: string | null;
    first_response_at: string | null;
    waiting_started_at: string | null;
    waiting_minutes: number;
    sla_breached: boolean;
    escalation_level: number;
    resolution_category: string | null;
    resolution_summary: string | null;
    resolution_action: string | null;
    resolved_by: string | null;
    resolved_at: string | null;
    closed_at: string | null;
    reopen_count: number;
    created_at: string;
    updated_at: string;
    customer_name: string;
    customer_email: string;
    customer_phone: string;
    category_name: string;
    subcategory_name: string | null;
    branch_name: string | null;
    department_name: string | null;
    assignee_name: string | null;
  }>(
    `SELECT t.*,
            c.full_name AS customer_name, c.email AS customer_email, c.full_phone AS customer_phone,
            cat.name AS category_name, sub.name AS subcategory_name,
            b.name AS branch_name, d.name AS department_name,
            p.full_name AS assignee_name
     FROM tickets t
     JOIN customers c ON c.id = t.customer_id
     JOIN categories cat ON cat.id = t.category_id
     LEFT JOIN subcategories sub ON sub.id = t.subcategory_id
     LEFT JOIN branches b ON b.id = t.branch_id
     LEFT JOIN departments d ON d.id = t.department_id
     LEFT JOIN profiles p ON p.id = t.assigned_to
     WHERE t.id = $1 AND (${scope})`,
    params
  );
}

staffRoutes.get('/directory', async (c) => {
  const db = c.get('db');
  const [employees, branches, departments, categories, partners] = await Promise.all([
    db.query<{ id: string; employee_id: string; full_name: string; role_code: string; branch_id: string | null; department_id: string | null }>(
      `SELECT p.id, p.employee_id, p.full_name, r.code AS role_code, p.branch_id, p.department_id
       FROM profiles p JOIN roles r ON r.id = p.role_id
       WHERE p.account_status = 'ACTIVE'
       ORDER BY p.full_name ASC`
    ),
    db.query(`SELECT id, code, name FROM branches WHERE is_active = TRUE ORDER BY name ASC`),
    db.query(`SELECT id, code, name FROM departments WHERE is_active = TRUE ORDER BY name ASC`),
    db.query(`SELECT id, name FROM categories WHERE is_active = TRUE ORDER BY sort_order ASC`),
    db.query(`SELECT id, name FROM courier_partners WHERE is_active = TRUE ORDER BY name ASC`),
  ]);

  return c.json({
    employees,
    branches,
    departments,
    categories,
    partners,
    resolutionCategories: RESOLUTION_CATEGORIES,
  });
});

staffRoutes.get('/dashboard', async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const params: unknown[] = [];
  const scope = buildScopeFilter(emp, params);

  const counts = await db.queryOne<{
    total: string;
    new_count: string;
    assigned_count: string;
    in_progress_count: string;
    awaiting_response_count: string;
    escalated_count: string;
    resolved_count: string;
    closed_count: string;
    overdue_count: string;
  }>(
    `SELECT
       COUNT(*) AS total,
       COUNT(*) FILTER (WHERE t.status = 'NEW') AS new_count,
       COUNT(*) FILTER (WHERE t.status = 'ASSIGNED') AS assigned_count,
       COUNT(*) FILTER (WHERE t.status = 'IN_PROGRESS') AS in_progress_count,
       COUNT(*) FILTER (WHERE t.status IN ('AWAITING_CUSTOMER', 'AWAITING_PARTNER')) AS awaiting_response_count,
       COUNT(*) FILTER (WHERE t.status = 'ESCALATED') AS escalated_count,
       COUNT(*) FILTER (WHERE t.status = 'RESOLVED') AS resolved_count,
       COUNT(*) FILTER (WHERE t.status = 'CLOSED') AS closed_count,
       COUNT(*) FILTER (WHERE t.status NOT IN ('RESOLVED', 'CLOSED') AND (t.sla_breached = TRUE OR (t.due_at IS NOT NULL AND t.due_at < NOW()))) AS overdue_count
     FROM tickets t
     WHERE ${scope}`,
    params
  );

  // Follow-up reminders (SRS Section 8)
  const followupParams: unknown[] = [];
  const followupScope = buildScopeFilter(emp, followupParams);
  const followups = await db.query(
    `SELECT inv.id AS investigation_id, inv.ticket_id, t.ticket_number, t.subject,
            inv.next_followup_date, inv.action_taken,
            (inv.next_followup_date < NOW()) AS is_overdue
     FROM investigations inv
     JOIN tickets t ON t.id = inv.ticket_id
     WHERE inv.next_followup_date IS NOT NULL
       AND inv.followup_completed_at IS NULL
       AND t.status NOT IN ('RESOLVED', 'CLOSED')
       AND (${followupScope})
     ORDER BY inv.next_followup_date ASC
     LIMIT 15`,
    followupParams
  );

  return c.json({
    counts: {
      total: Number(counts?.total ?? 0),
      new: Number(counts?.new_count ?? 0),
      assigned: Number(counts?.assigned_count ?? 0),
      inProgress: Number(counts?.in_progress_count ?? 0),
      awaitingResponse: Number(counts?.awaiting_response_count ?? 0),
      escalated: Number(counts?.escalated_count ?? 0),
      resolved: Number(counts?.resolved_count ?? 0),
      closed: Number(counts?.closed_count ?? 0),
      overdue: Number(counts?.overdue_count ?? 0),
    },
    followups,
  });
});

staffRoutes.get('/tickets', async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const q = (c.req.query('q') || '').trim();
  const status = (c.req.query('status') || '').trim();
  const priority = (c.req.query('priority') || '').trim();
  const categoryId = (c.req.query('categoryId') || '').trim();
  const branchId = (c.req.query('branchId') || '').trim();
  const departmentId = (c.req.query('departmentId') || '').trim();
  const assignedTo = (c.req.query('assignedTo') || '').trim();
  const mine = c.req.query('mine') === 'true';
  const overdue = c.req.query('overdue') === 'true';
  const pending = c.req.query('pending') === 'true';
  const dateFrom = (c.req.query('dateFrom') || '').trim();
  const dateTo = (c.req.query('dateTo') || '').trim();

  const params: unknown[] = [];
  const clauses: string[] = [buildScopeFilter(emp, params)];

  if (q) {
    params.push(`%${q}%`);
    const idx = params.length;
    clauses.push(
      `(t.ticket_number ILIKE $${idx} OR c.full_name ILIKE $${idx} OR c.full_phone ILIKE $${idx} OR c.email ILIKE $${idx} OR COALESCE(t.tracking_number,'') ILIKE $${idx} OR t.subject ILIKE $${idx})`
    );
  }
  if (status) {
    if (status === 'AWAITING') {
      clauses.push(`t.status IN ('AWAITING_CUSTOMER', 'AWAITING_PARTNER')`);
    } else {
      params.push(status);
      clauses.push(`t.status = $${params.length}`);
    }
  }
  if (pending) {
    clauses.push(`t.status IN ('NEW', 'ASSIGNED', 'IN_PROGRESS', 'AWAITING_CUSTOMER', 'AWAITING_PARTNER', 'REOPENED')`);
  }
  if (priority) {
    params.push(priority);
    clauses.push(`t.priority = $${params.length}`);
  }
  if (categoryId) {
    params.push(categoryId);
    clauses.push(`t.category_id = $${params.length}`);
  }
  if (branchId) {
    params.push(branchId);
    clauses.push(`t.branch_id = $${params.length}`);
  }
  if (departmentId) {
    params.push(departmentId);
    clauses.push(`t.department_id = $${params.length}`);
  }
  if (mine) {
    params.push(emp.id);
    clauses.push(`t.assigned_to = $${params.length}`);
  } else if (assignedTo) {
    params.push(assignedTo);
    clauses.push(`t.assigned_to = $${params.length}`);
  }
  if (overdue) {
    clauses.push(`t.status NOT IN ('RESOLVED', 'CLOSED') AND (t.sla_breached = TRUE OR (t.due_at IS NOT NULL AND t.due_at < NOW()))`);
  }
  if (dateFrom) {
    params.push(dateFrom);
    clauses.push(`t.created_at >= $${params.length}::timestamptz`);
  }
  if (dateTo) {
    params.push(dateTo);
    clauses.push(`t.created_at <= ($${params.length}::date + INTERVAL '1 day')`);
  }

  const rows = await db.query(
    `SELECT t.id, t.ticket_number, t.created_at, t.updated_at, t.tracking_number,
            t.subject, t.priority, t.status, t.due_at, t.sla_breached,
            c.full_name AS customer_name, c.full_phone AS customer_phone,
            cat.name AS category_name, p.full_name AS assigned_employee,
            b.name AS branch_name, d.name AS department_name
     FROM tickets t
     JOIN customers c ON c.id = t.customer_id
     JOIN categories cat ON cat.id = t.category_id
     LEFT JOIN profiles p ON p.id = t.assigned_to
     LEFT JOIN branches b ON b.id = t.branch_id
     LEFT JOIN departments d ON d.id = t.department_id
     WHERE ${clauses.join(' AND ')}
     ORDER BY t.created_at DESC
     LIMIT 200`,
    params
  );

  return c.json({ tickets: rows });
});

staffRoutes.get('/tickets/:id', async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const env = c.get('env');
  const ticketId = c.req.param('id')!;

  const ticket = await loadPermittedTicket(emp, ticketId, db);
  if (!ticket) {
    return c.json({ error: 'Ticket not found or access denied.' }, 404);
  }

  const [assignments, comments, internalNotes, attachments, statusHistory, investigations, partnerFollowups, feedback, notifications] =
    await Promise.all([
      db.query(
        `SELECT a.*, p_to.full_name AS assigned_to_name, p_by.full_name AS assigned_by_name,
                b.name AS branch_name, d.name AS department_name
         FROM assignments a
         JOIN profiles p_to ON p_to.id = a.assigned_to
         LEFT JOIN profiles p_by ON p_by.id = a.assigned_by
         LEFT JOIN branches b ON b.id = a.branch_id
         LEFT JOIN departments d ON d.id = a.department_id
         WHERE a.ticket_id = $1
         ORDER BY a.assigned_at DESC`,
        [ticketId]
      ),
      db.query(`SELECT * FROM ticket_comments WHERE ticket_id = $1 ORDER BY created_at ASC`, [ticketId]),
      db.query(
        `SELECT n.*, p.full_name AS author_name
         FROM internal_notes n
         JOIN profiles p ON p.id = n.author_id
         WHERE n.ticket_id = $1
         ORDER BY n.created_at ASC`,
        [ticketId]
      ),
      db.query(
        `SELECT id, original_filename, mime_type, size_bytes, uploaded_by_type, is_private, created_at
         FROM attachments
         WHERE ticket_id = $1
         ORDER BY created_at ASC`,
        [ticketId]
      ),
      db.query(`SELECT * FROM status_history WHERE ticket_id = $1 ORDER BY created_at ASC`, [ticketId]),
      db.query(
        `SELECT i.*, p.full_name AS investigator_name, pc.full_name AS completed_by_name
         FROM investigations i
         JOIN profiles p ON p.id = i.investigator_id
         LEFT JOIN profiles pc ON pc.id = i.followup_completed_by
         WHERE i.ticket_id = $1
         ORDER BY i.created_at DESC`,
        [ticketId]
      ),
      db.query(
        `SELECT pf.*, p.full_name AS created_by_name
         FROM partner_followups pf
         JOIN profiles p ON p.id = pf.created_by
         WHERE pf.ticket_id = $1
         ORDER BY pf.created_at DESC`,
        [ticketId]
      ),
      db.queryOne(`SELECT * FROM feedback WHERE ticket_id = $1`, [ticketId]),
      db.query(
        `SELECT id, event_type, recipient_email, subject, status, attempt_count, last_error, sent_at, created_at
         FROM notifications
         WHERE ticket_id = $1
         ORDER BY created_at DESC`,
        [ticketId]
      ),
    ]);

  const signedAttachments = await Promise.all(
    attachments.map(async (att: Record<string, unknown>) => ({
      ...att,
      downloadUrl: await createSignedDownloadPath(String(att.id), env.ATTACHMENT_SIGNING_SECRET),
    }))
  );

  const totalAgeMinutes = Math.max(0, Math.round((Date.now() - new Date(ticket.created_at).getTime()) / 60_000));
  const liveWaitingMinutes =
    ticket.waiting_minutes +
    (ticket.waiting_started_at
      ? Math.max(0, Math.round((Date.now() - new Date(ticket.waiting_started_at).getTime()) / 60_000))
      : 0);

  return c.json({
    ticket: {
      ...ticket,
      totalAgeMinutes,
      totalWaitingMinutes: liveWaitingMinutes,
    },
    assignments,
    comments,
    internalNotes,
    attachments: signedAttachments,
    statusHistory,
    investigations,
    partnerFollowups,
    feedback,
    notifications,
  });
});

staffRoutes.post('/tickets/:id/assign', requirePermission(PERMISSIONS.TICKET_ASSIGN), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const env = c.get('env');
  const ticketId = c.req.param('id')!;

  const ticket = await loadPermittedTicket(emp, ticketId, db);
  if (!ticket) return c.json({ error: 'Ticket not found or access denied.' }, 404);
  if (ticket.status === 'CLOSED') {
    return c.json({ error: 'Cannot reassign a closed ticket.' }, 400);
  }

  const parsed = ticketAssignmentSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid assignment data.' }, 400);
  }

  const assignee = await db.queryOne<{ id: string; full_name: string; email: string; account_status: string; branch_id: string | null; department_id: string | null }>(
    `SELECT id, full_name, email, account_status, branch_id, department_id FROM profiles WHERE id = $1`,
    [parsed.data.assignedTo]
  );
  if (!assignee || assignee.account_status !== 'ACTIVE') {
    return c.json({ error: 'Selected employee does not exist or is deactivated.' }, 400);
  }

  const nextStatus: TicketStatus = ticket.status === 'NEW' ? 'ASSIGNED' : ticket.status;
  const effectiveBranchId = parsed.data.branchId ?? assignee.branch_id ?? ticket.branch_id;
  const effectiveDeptId = parsed.data.departmentId ?? assignee.department_id ?? ticket.department_id;

  await db.transaction(async (tx) => {
    await tx.execute(
      `UPDATE tickets
       SET assigned_to = $2, branch_id = $3, department_id = $4, status = $5, updated_at = NOW()
       WHERE id = $1`,
      [ticketId, assignee.id, effectiveBranchId, effectiveDeptId, nextStatus]
    );

    await tx.execute(
      `INSERT INTO assignments (ticket_id, department_id, branch_id, assigned_to, supporting_user_ids, assigned_by, remarks)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7)`,
      [
        ticketId,
        effectiveDeptId,
        effectiveBranchId,
        assignee.id,
        JSON.stringify(parsed.data.supportingUserIds ?? []),
        emp.id,
        parsed.data.remarks ?? null,
      ]
    );

    if (nextStatus !== ticket.status) {
      await tx.execute(
        `INSERT INTO status_history (ticket_id, from_status, to_status, changed_by_type, changed_by_profile_id, changed_by_name, reason)
         VALUES ($1, $2, $3, 'EMPLOYEE', $4, $5, $6)`,
        [ticketId, ticket.status, nextStatus, emp.id, emp.fullName, `Assigned to ${assignee.full_name}`]
      );
    }

    await recordAuditLog(tx, {
      actorType: 'EMPLOYEE',
      actorId: emp.id,
      actorName: emp.fullName,
      action: 'TICKET_ASSIGNED',
      entityType: 'ticket',
      entityId: ticketId,
      ipAddress: c.get('clientIp'),
      details: { assignedTo: assignee.id, assignedToName: assignee.full_name, remarks: parsed.data.remarks },
    });
  });

  await queueNotification(db, env, {
    ticketId,
    eventType: 'TICKET_ASSIGNED',
    templateKey: 'TICKET_ASSIGNED',
    recipientEmail: assignee.email,
    recipientName: assignee.full_name,
    idempotencyKey: `assign-${ticketId}-${assignee.id}-${Date.now()}`,
    variables: {
      assigneeName: assignee.full_name,
      ticketNumber: ticket.ticket_number,
      subject: ticket.subject,
      priority: ticket.priority,
      remarks: parsed.data.remarks || 'None',
      staffUrl: `${env.APP_URL}/staff/tickets/${ticketId}`,
    },
  });

  return c.json({ ok: true, status: nextStatus });
});

staffRoutes.patch('/tickets/:id/priority', requirePermission(PERMISSIONS.TICKET_PRIORITY_UPDATE), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const ticketId = c.req.param('id')!;

  const ticket = await loadPermittedTicket(emp, ticketId, db);
  if (!ticket) return c.json({ error: 'Ticket not found or access denied.' }, 404);
  if (ticket.status === 'CLOSED') return c.json({ error: 'Closed tickets are read-only.' }, 400);

  const parsed = ticketPriorityUpdateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid priority.' }, 400);

  const deadlines = await calculateSlaDeadlines(db, parsed.data.priority, new Date(ticket.created_at));

  await db.transaction(async (tx) => {
    await tx.execute(
      `UPDATE tickets
       SET priority = $2, first_response_due_at = $3, due_at = $4, updated_at = NOW()
       WHERE id = $1`,
      [ticketId, parsed.data.priority, deadlines.firstResponseDueAt.toISOString(), deadlines.dueAt.toISOString()]
    );
    await recordAuditLog(tx, {
      actorType: 'EMPLOYEE',
      actorId: emp.id,
      actorName: emp.fullName,
      action: 'TICKET_PRIORITY_UPDATED',
      entityType: 'ticket',
      entityId: ticketId,
      ipAddress: c.get('clientIp'),
      details: { from: ticket.priority, to: parsed.data.priority, reason: parsed.data.reason },
    });
  });

  return c.json({ ok: true, priority: parsed.data.priority, dueAt: deadlines.dueAt.toISOString() });
});

staffRoutes.patch('/tickets/:id/status', requirePermission(PERMISSIONS.TICKET_STATUS_UPDATE), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const env = c.get('env');
  const ticketId = c.req.param('id')!;

  const ticket = await loadPermittedTicket(emp, ticketId, db);
  if (!ticket) return c.json({ error: 'Ticket not found or access denied.' }, 404);

  const parsed = ticketStatusUpdateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid status payload.' }, 400);

  if (parsed.data.status === 'ESCALATED' && !hasPermission(emp.roleCode, PERMISSIONS.TICKET_ESCALATE)) {
    return c.json({ error: 'Only authorized managers or administrators can escalate tickets.' }, 403);
  }
  if (parsed.data.status === 'CLOSED' && !hasPermission(emp.roleCode, PERMISSIONS.TICKET_CLOSE)) {
    return c.json({ error: 'Only authorized managers can formally close tickets.' }, 403);
  }

  const check = validateStatusTransition({
    from: ticket.status,
    to: parsed.data.status,
    role: emp.roleCode,
    hasResolutionRemarks: Boolean(ticket.resolution_summary && ticket.resolution_category),
    reopenReason: parsed.data.reason || parsed.data.remarks,
  });

  if (!check.allowed) {
    return c.json({ error: check.error }, 400);
  }

  const targetStatus = parsed.data.status;
  const nowIso = new Date().toISOString();
  const enteringWaiting = targetStatus === 'AWAITING_CUSTOMER' || targetStatus === 'AWAITING_PARTNER';
  const leavingWaiting =
    (ticket.status === 'AWAITING_CUSTOMER' || ticket.status === 'AWAITING_PARTNER') && !enteringWaiting;

  const addedWaitMin =
    leavingWaiting && ticket.waiting_started_at
      ? Math.max(0, Math.round((Date.now() - new Date(ticket.waiting_started_at).getTime()) / 60_000))
      : 0;

  await db.transaction(async (tx) => {
    await tx.execute(
      `UPDATE tickets
       SET status = $2::varchar,
           first_response_at = COALESCE(first_response_at, $3::timestamptz),
           waiting_started_at = CASE WHEN $4::boolean THEN NOW() WHEN $5::boolean THEN NULL ELSE waiting_started_at END,
           waiting_minutes = waiting_minutes + $6::integer,
           closed_at = CASE WHEN $2::varchar = 'CLOSED' THEN NOW() ELSE closed_at END,
           escalated_at = CASE WHEN $2::varchar = 'ESCALATED' THEN NOW() ELSE escalated_at END,
           escalation_level = CASE WHEN $2::varchar = 'ESCALATED' THEN escalation_level + 1 ELSE escalation_level END,
           reopen_count = CASE WHEN $2::varchar = 'REOPENED' THEN reopen_count + 1 ELSE reopen_count END,
           updated_at = NOW()
       WHERE id = $1`,
      [ticketId, targetStatus, nowIso, enteringWaiting, leavingWaiting, addedWaitMin]
    );

    await tx.execute(
      `INSERT INTO status_history (ticket_id, from_status, to_status, changed_by_type, changed_by_profile_id, changed_by_name, reason)
       VALUES ($1, $2, $3, 'EMPLOYEE', $4, $5, $6)`,
      [ticketId, ticket.status, targetStatus, emp.id, emp.fullName, parsed.data.reason || parsed.data.remarks || null]
    );

    await recordAuditLog(tx, {
      actorType: 'EMPLOYEE',
      actorId: emp.id,
      actorName: emp.fullName,
      action: 'TICKET_STATUS_UPDATED',
      entityType: 'ticket',
      entityId: ticketId,
      ipAddress: c.get('clientIp'),
      details: { from: ticket.status, to: targetStatus, reason: parsed.data.reason || parsed.data.remarks },
    });
  });

  if (targetStatus === 'ESCALATED') {
    await queueNotification(db, env, {
      ticketId,
      eventType: 'TICKET_ESCALATED',
      templateKey: 'TICKET_ESCALATED',
      recipientEmail: env.GCS_MANAGEMENT_EMAIL,
      recipientName: 'Support Manager',
      idempotencyKey: `escalate-${ticketId}-${Date.now()}`,
      variables: {
        ticketNumber: ticket.ticket_number,
        priority: ticket.priority,
        reason: parsed.data.reason || parsed.data.remarks || 'Escalated for management review',
        staffUrl: `${env.APP_URL}/staff/tickets/${ticketId}`,
      },
    });
  } else if (targetStatus === 'CLOSED') {
    await sendTicketClosurePdfEmail(db, env, ticketId, {
      idempotencyKey: `close-${ticketId}-${Date.now()}`,
      detachFromTicket: false,
      closureReason: parsed.data.reason || parsed.data.remarks || 'Formally closed by support staff.',
    });
  } else if (targetStatus === 'REOPENED') {
    await queueNotification(db, env, {
      ticketId,
      eventType: 'TICKET_REOPENED',
      templateKey: 'TICKET_REOPENED',
      recipientEmail: env.GCS_SUPPORT_EMAIL,
      recipientName: 'GCS Support Team',
      idempotencyKey: `reopen-staff-${ticketId}-${Date.now()}`,
      variables: {
        ticketNumber: ticket.ticket_number,
        reason: parsed.data.reason || 'Reopened by management',
        staffUrl: `${env.APP_URL}/staff/tickets/${ticketId}`,
      },
    });
  }

  return c.json({ ok: true, status: targetStatus });
});

staffRoutes.post('/tickets/:id/comments', requirePermission(PERMISSIONS.PUBLIC_COMMENT_ADD), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const env = c.get('env');
  const ticketId = c.req.param('id')!;

  const ticket = await loadPermittedTicket(emp, ticketId, db);
  if (!ticket) return c.json({ error: 'Ticket not found or access denied.' }, 404);
  if (ticket.status === 'CLOSED') return c.json({ error: 'Closed tickets are read-only.' }, 400);

  const schema = z.object({
    message: z.string().trim().min(2).max(4000),
    communicationType: z.enum(['UPDATE', 'INFO_REQUEST']).default('UPDATE'),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Valid message is required.' }, 400);

  await db.transaction(async (tx) => {
    await tx.execute(
      `INSERT INTO ticket_comments (ticket_id, sender_type, sender_profile_id, sender_name, message, communication_type)
       VALUES ($1, 'EMPLOYEE', $2, $3, $4, $5)`,
      [ticketId, emp.id, emp.fullName, parsed.data.message, parsed.data.communicationType]
    );

    if (parsed.data.communicationType === 'INFO_REQUEST' && ticket.status !== 'AWAITING_CUSTOMER') {
      await tx.execute(
        `UPDATE tickets
         SET status = 'AWAITING_CUSTOMER',
             first_response_at = COALESCE(first_response_at, NOW()),
             waiting_started_at = COALESCE(waiting_started_at, NOW()),
             updated_at = NOW()
         WHERE id = $1`,
        [ticketId]
      );
      await tx.execute(
        `INSERT INTO status_history (ticket_id, from_status, to_status, changed_by_type, changed_by_profile_id, changed_by_name, reason)
         VALUES ($1, $2, 'AWAITING_CUSTOMER', 'EMPLOYEE', $3, $4, 'Requested additional information from customer')`,
        [ticketId, ticket.status, emp.id, emp.fullName]
      );
    } else {
      await tx.execute(
        `UPDATE tickets SET first_response_at = COALESCE(first_response_at, NOW()), updated_at = NOW() WHERE id = $1`,
        [ticketId]
      );
    }

    await recordAuditLog(tx, {
      actorType: 'EMPLOYEE',
      actorId: emp.id,
      actorName: emp.fullName,
      action: 'PUBLIC_COMMENT_ADDED',
      entityType: 'ticket',
      entityId: ticketId,
      ipAddress: c.get('clientIp'),
      details: { communicationType: parsed.data.communicationType },
    });
  });

  if (parsed.data.communicationType === 'INFO_REQUEST') {
    await queueNotification(db, env, {
      ticketId,
      eventType: 'INFO_REQUESTED',
      templateKey: 'INFO_REQUESTED',
      recipientEmail: ticket.customer_email,
      recipientName: ticket.customer_name,
      idempotencyKey: `info-req-${ticketId}-${Date.now()}`,
      variables: {
        customerName: ticket.customer_name,
        ticketNumber: ticket.ticket_number,
        message: parsed.data.message,
        trackUrl: `${env.APP_URL}/track?ticket=${encodeURIComponent(ticket.ticket_number)}`,
      },
    });
  }

  return c.json({ ok: true });
});

staffRoutes.post('/tickets/:id/internal-notes', requirePermission(PERMISSIONS.INTERNAL_NOTE_ADD), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const ticketId = c.req.param('id')!;

  const ticket = await loadPermittedTicket(emp, ticketId, db);
  if (!ticket) return c.json({ error: 'Ticket not found or access denied.' }, 404);

  const schema = z.object({
    note: z.string().trim().min(2).max(4000),
    isEscalationNote: z.boolean().default(false),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Note text is required.' }, 400);

  await db.transaction(async (tx) => {
    await tx.execute(
      `INSERT INTO internal_notes (ticket_id, author_id, note, is_escalation_note)
       VALUES ($1, $2, $3, $4)`,
      [ticketId, emp.id, parsed.data.note, parsed.data.isEscalationNote]
    );
    await tx.execute(`UPDATE tickets SET updated_at = NOW() WHERE id = $1`, [ticketId]);
    await recordAuditLog(tx, {
      actorType: 'EMPLOYEE',
      actorId: emp.id,
      actorName: emp.fullName,
      action: 'INTERNAL_NOTE_ADDED',
      entityType: 'ticket',
      entityId: ticketId,
      ipAddress: c.get('clientIp'),
    });
  });

  return c.json({ ok: true });
});

staffRoutes.post('/tickets/:id/attachments', async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const storage = c.get('storage');
  const ticketId = c.req.param('id')!;

  const ticket = await loadPermittedTicket(emp, ticketId, db);
  if (!ticket) return c.json({ error: 'Ticket not found or access denied.' }, 404);
  if (ticket.status === 'CLOSED') return c.json({ error: 'Closed tickets are read-only.' }, 400);

  const form = await c.req.formData();
  const isPrivate = form.get('isPrivate') === 'true';
  const files: UploadedFileInput[] = [];
  for (const entry of form.getAll('attachments')) {
    if (entry && typeof entry === 'object' && 'arrayBuffer' in entry) {
      const f = entry as File;
      if (f.size > 0 || f.name) {
        files.push({ filename: f.name || 'evidence', bytes: new Uint8Array(await f.arrayBuffer()) });
      }
    }
  }
  if (files.length === 0) return c.json({ error: 'Please select at least one file.' }, 400);

  const check = await validateAttachments(db, files);
  if (!check.valid) return c.json({ error: check.error }, 400);

  const saved = await db.transaction((tx) =>
    saveValidatedAttachments({
      tx,
      storage,
      ticketId,
      uploadedByType: 'EMPLOYEE',
      uploadedByProfileId: emp.id,
      isPrivate,
      files,
      detectedTypes: check.detectedTypes ?? [],
    })
  );

  return c.json({ attachments: saved }, 201);
});

staffRoutes.post('/tickets/:id/investigations', requirePermission(PERMISSIONS.INVESTIGATION_ADD), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const ticketId = c.req.param('id')!;

  const ticket = await loadPermittedTicket(emp, ticketId, db);
  if (!ticket) return c.json({ error: 'Ticket not found or access denied.' }, 404);
  if (ticket.status === 'CLOSED') return c.json({ error: 'Closed tickets are read-only.' }, 400);

  const parsed = investigationSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid investigation fields.' }, 400);
  }

  await db.transaction(async (tx) => {
    await tx.execute(
      `INSERT INTO investigations (
         ticket_id, investigator_id, investigation_date, remarks, contacted_person,
         contact_method, partner_reference, partner_response, action_taken, next_followup_date
       )
       VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8, $9, $10::timestamptz)`,
      [
        ticketId,
        emp.id,
        parsed.data.investigationDate,
        parsed.data.remarks,
        parsed.data.contactedPerson ?? null,
        parsed.data.contactMethod ?? null,
        parsed.data.partnerReference ?? null,
        parsed.data.partnerResponse ?? null,
        parsed.data.actionTaken,
        parsed.data.nextFollowupDate || null,
      ]
    );

    if (ticket.status === 'NEW' || ticket.status === 'ASSIGNED') {
      await tx.execute(
        `UPDATE tickets
         SET status = 'IN_PROGRESS', first_response_at = COALESCE(first_response_at, NOW()), updated_at = NOW()
         WHERE id = $1`,
        [ticketId]
      );
      await tx.execute(
        `INSERT INTO status_history (ticket_id, from_status, to_status, changed_by_type, changed_by_profile_id, changed_by_name, reason)
         VALUES ($1, $2, 'IN_PROGRESS', 'EMPLOYEE', $3, $4, 'Investigation started')`,
        [ticketId, ticket.status, emp.id, emp.fullName]
      );
    } else {
      await tx.execute(
        `UPDATE tickets SET first_response_at = COALESCE(first_response_at, NOW()), updated_at = NOW() WHERE id = $1`,
        [ticketId]
      );
    }

    await recordAuditLog(tx, {
      actorType: 'EMPLOYEE',
      actorId: emp.id,
      actorName: emp.fullName,
      action: 'INVESTIGATION_RECORDED',
      entityType: 'ticket',
      entityId: ticketId,
      ipAddress: c.get('clientIp'),
    });
  });

  return c.json({ ok: true }, 201);
});

// Explicit follow-up completion by employee with recorded outcome (SRS Section 8)
staffRoutes.post('/investigations/:invId/complete-followup', requirePermission(PERMISSIONS.INVESTIGATION_ADD), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const invId = c.req.param('invId')!;

  const inv = await db.queryOne<{ id: string; ticket_id: string }>(`SELECT id, ticket_id FROM investigations WHERE id = $1`, [
    invId,
  ]);
  if (!inv) return c.json({ error: 'Investigation record not found.' }, 404);

  const ticket = await loadPermittedTicket(emp, inv.ticket_id, db);
  if (!ticket) return c.json({ error: 'Access denied.' }, 403);

  const schema = z.object({ outcome: z.string().trim().min(3, 'Recorded outcome is required.').max(2000) });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message || 'Outcome is required.' }, 400);

  await db.execute(
    `UPDATE investigations
     SET followup_completed_at = NOW(), followup_completed_by = $2, followup_outcome = $3
     WHERE id = $1`,
    [invId, emp.id, parsed.data.outcome]
  );

  await recordAuditLog(db, {
    actorType: 'EMPLOYEE',
    actorId: emp.id,
    actorName: emp.fullName,
    action: 'FOLLOWUP_COMPLETED',
    entityType: 'investigation',
    entityId: invId,
    ipAddress: c.get('clientIp'),
    details: { ticketId: ticket.id, outcome: parsed.data.outcome },
  });

  return c.json({ ok: true });
});

staffRoutes.post('/tickets/:id/partner-followups', requirePermission(PERMISSIONS.PARTNER_FOLLOWUP_ADD), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const ticketId = c.req.param('id')!;

  const ticket = await loadPermittedTicket(emp, ticketId, db);
  if (!ticket) return c.json({ error: 'Ticket not found or access denied.' }, 404);
  if (ticket.status === 'CLOSED') return c.json({ error: 'Closed tickets are read-only.' }, 400);

  const parsed = partnerFollowupSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid partner follow-up data.' }, 400);
  }

  const partnerRow = await db.queryOne<{ id: string }>(`SELECT id FROM courier_partners WHERE name = $1`, [
    parsed.data.partnerName,
  ]);

  await db.transaction(async (tx) => {
    await tx.execute(
      `INSERT INTO partner_followups (
         ticket_id, partner_id, partner_name, partner_complaint_number, contact_person,
         contact_details, date_reported, partner_response, last_followup_at, next_followup_at,
         partner_status, created_by
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8, $9::timestamptz, $10::timestamptz, $11, $12)`,
      [
        ticketId,
        partnerRow?.id ?? null,
        parsed.data.partnerName,
        parsed.data.partnerComplaintNumber ?? null,
        parsed.data.contactPerson ?? null,
        parsed.data.contactDetails ?? null,
        parsed.data.dateReported,
        parsed.data.partnerResponse ?? null,
        parsed.data.lastFollowupAt || null,
        parsed.data.nextFollowupAt || null,
        parsed.data.partnerStatus,
        emp.id,
      ]
    );
    await tx.execute(`UPDATE tickets SET updated_at = NOW() WHERE id = $1`, [ticketId]);
  });

  return c.json({ ok: true }, 201);
});

staffRoutes.patch('/partner-followups/:pfId', requirePermission(PERMISSIONS.PARTNER_FOLLOWUP_ADD), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const pfId = c.req.param('pfId')!;

  const existing = await db.queryOne<{ id: string; ticket_id: string }>(`SELECT id, ticket_id FROM partner_followups WHERE id = $1`, [
    pfId,
  ]);
  if (!existing) return c.json({ error: 'Partner follow-up record not found.' }, 404);

  const ticket = await loadPermittedTicket(emp, existing.ticket_id, db);
  if (!ticket) return c.json({ error: 'Access denied.' }, 403);

  const schema = z.object({
    partnerResponse: z.string().trim().max(2000).optional(),
    partnerStatus: z.enum(['PENDING', 'RESPONDED', 'RESOLVED']),
    nextFollowupAt: z.string().optional().nullable(),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Invalid partner update.' }, 400);

  await db.execute(
    `UPDATE partner_followups
     SET partner_response = COALESCE($2, partner_response),
         partner_status = $3,
         last_followup_at = NOW(),
         next_followup_at = $4::timestamptz,
         updated_at = NOW()
     WHERE id = $1`,
    [pfId, parsed.data.partnerResponse ?? null, parsed.data.partnerStatus, parsed.data.nextFollowupAt || null]
  );

  return c.json({ ok: true });
});

staffRoutes.post('/tickets/:id/resolve', requirePermission(PERMISSIONS.TICKET_RESOLVE), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const env = c.get('env');
  const ticketId = c.req.param('id')!;

  const ticket = await loadPermittedTicket(emp, ticketId, db);
  if (!ticket) return c.json({ error: 'Ticket not found or access denied.' }, 404);

  const parsed = resolutionSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Resolution details are mandatory.' }, 400);
  }

  const transitionCheck = validateStatusTransition({
    from: ticket.status,
    to: 'RESOLVED',
    role: emp.roleCode,
    hasResolutionRemarks: true,
  });
  if (!transitionCheck.allowed) {
    return c.json({ error: transitionCheck.error }, 400);
  }

  const leavingWaiting = ticket.status === 'AWAITING_CUSTOMER' || ticket.status === 'AWAITING_PARTNER';
  const addedWaitMin =
    leavingWaiting && ticket.waiting_started_at
      ? Math.max(0, Math.round((Date.now() - new Date(ticket.waiting_started_at).getTime()) / 60_000))
      : 0;

  await db.transaction(async (tx) => {
    await tx.execute(
      `UPDATE tickets
       SET status = 'RESOLVED',
           resolution_category = $2,
           resolution_summary = $3,
           resolution_action = $4,
           resolved_by = $5,
           resolved_at = NOW(),
           first_response_at = COALESCE(first_response_at, NOW()),
           waiting_started_at = NULL,
           waiting_minutes = waiting_minutes + $6,
           updated_at = NOW()
       WHERE id = $1`,
      [
        ticketId,
        parsed.data.resolutionCategory,
        parsed.data.resolutionDescription,
        parsed.data.actionTaken,
        emp.id,
        addedWaitMin,
      ]
    );

    await tx.execute(
      `INSERT INTO status_history (ticket_id, from_status, to_status, changed_by_type, changed_by_profile_id, changed_by_name, reason)
       VALUES ($1, $2, 'RESOLVED', 'EMPLOYEE', $3, $4, $5)`,
      [ticketId, ticket.status, emp.id, emp.fullName, parsed.data.resolutionCategory]
    );

    await tx.execute(
      `INSERT INTO ticket_comments (ticket_id, sender_type, sender_profile_id, sender_name, message, communication_type)
       VALUES ($1, 'EMPLOYEE', $2, $3, $4, 'RESOLUTION')`,
      [
        ticketId,
        emp.id,
        emp.fullName,
        `Resolution (${parsed.data.resolutionCategory}): ${parsed.data.resolutionDescription}\nAction Taken: ${parsed.data.actionTaken}`,
      ]
    );

    await recordAuditLog(tx, {
      actorType: 'EMPLOYEE',
      actorId: emp.id,
      actorName: emp.fullName,
      action: 'TICKET_RESOLVED',
      entityType: 'ticket',
      entityId: ticketId,
      ipAddress: c.get('clientIp'),
      details: { resolutionCategory: parsed.data.resolutionCategory },
    });
  });

  await queueNotification(db, env, {
    ticketId,
    eventType: 'TICKET_RESOLVED',
    templateKey: 'TICKET_RESOLVED',
    recipientEmail: ticket.customer_email,
    recipientName: ticket.customer_name,
    idempotencyKey: `resolve-${ticketId}-${Date.now()}`,
    variables: {
      customerName: ticket.customer_name,
      ticketNumber: ticket.ticket_number,
      resolutionCategory: parsed.data.resolutionCategory,
      resolutionSummary: parsed.data.resolutionDescription,
      resolutionAction: parsed.data.actionTaken,
      trackUrl: `${env.APP_URL}/track?ticket=${encodeURIComponent(ticket.ticket_number)}`,
    },
  });

  return c.json({ ok: true, status: 'RESOLVED' });
});

staffRoutes.get('/tickets/:id/closure-pdf', async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const env = c.get('env');
  const ticketId = c.req.param('id')!;

  const ticket = await loadPermittedTicket(emp, ticketId, db);
  if (!ticket) return c.json({ error: 'Ticket not found or access denied.' }, 404);
  if (!['RESOLVED', 'CLOSED'].includes(ticket.status)) {
    return c.json({ error: 'Closure summary PDF is available once a ticket is resolved or closed.' }, 400);
  }

  const data = await loadTicketClosureData(db, ticketId);
  if (!data) return c.json({ error: 'Ticket not found.' }, 404);

  const pdf = generateTicketClosurePdf(data, {
    timeZone: env.APP_TIMEZONE,
    supportEmail: env.GCS_SUPPORT_EMAIL,
    supportPhone: env.GCS_SUPPORT_PHONE,
    closureReason:
      ticket.status === 'CLOSED'
        ? 'Ticket formally closed.'
        : 'Ticket resolved and prepared for formal closure.',
  });

  return new Response(new Uint8Array(pdf.bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${pdf.filename}"`,
    },
  });
});

staffRoutes.get('/tickets/:id/reference-pdf', async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const env = c.get('env');
  const ticketId = c.req.param('id')!;

  const ticket = await loadPermittedTicket(emp, ticketId, db);
  if (!ticket) return c.json({ error: 'Ticket not found or access denied.' }, 404);

  const data = await loadTicketClosureData(db, ticketId);
  if (!data) return c.json({ error: 'Ticket not found.' }, 404);

  const pdf = generateTicketReferencePdf(data, {
    timeZone: env.APP_TIMEZONE,
    supportEmail: env.GCS_SUPPORT_EMAIL,
    supportPhone: env.GCS_SUPPORT_PHONE,
  });

  return new Response(new Uint8Array(pdf.bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${pdf.filename}"`,
    },
  });
});

staffRoutes.post('/tickets/:id/contact-customer', requirePermission(PERMISSIONS.PUBLIC_COMMENT_ADD), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const env = c.get('env');
  const ticketId = c.req.param('id')!;

  const ticket = await loadPermittedTicket(emp, ticketId, db);
  if (!ticket) return c.json({ error: 'Ticket not found or access denied.' }, 404);

  const schema = z.object({
    channel: z.enum(['EMAIL', 'WHATSAPP', 'BOTH']),
    subject: z.string().trim().min(2).max(200).optional(),
    message: z.string().trim().min(2, 'Message is required.').max(4000),
    includePdf: z.boolean().default(true),
    recordInConversation: z.boolean().default(true),
    dispatchMode: z.enum(['API', 'LINK_ONLY']).default('API'),
  });

  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid message payload.' }, 400);
  }

  const { channel, subject, message, includePdf, recordInConversation, dispatchMode } = parsed.data;

  let pdf: { bytes: Uint8Array; base64: string; filename: string } | null = null;
  let pdfUrl: string | undefined;

  if (includePdf) {
    const closureData = await loadTicketClosureData(db, ticketId);
    if (!closureData) return c.json({ error: 'Ticket not found.' }, 404);

    pdf = generateTicketReferencePdf(closureData, {
      timeZone: env.APP_TIMEZONE,
      supportEmail: env.GCS_SUPPORT_EMAIL,
      supportPhone: env.GCS_SUPPORT_PHONE,
    });

    const { token, exp } = await signAttachmentToken(
      `refpdf:${ticketId}`,
      env.ATTACHMENT_SIGNING_SECRET,
      7 * 86_400
    );
    pdfUrl = `${env.APP_URL}/api/public/tickets/${ticketId}/reference-pdf?exp=${exp}&token=${encodeURIComponent(token)}`;
  }

  let emailResult: { queued: boolean; recipient: string; pdfAttached: boolean } | undefined;
  if (channel === 'EMAIL' || channel === 'BOTH') {
    const emailSubject = subject || `Update on Ticket ${ticket.ticket_number} – ${ticket.subject}`;
    const emailBody = pdf
      ? `${message}\n\n---\nAttached for your reference: ${pdf.filename}\nTrack your ticket anytime: ${env.APP_URL}/track?ticket=${encodeURIComponent(ticket.ticket_number)}`
      : `${message}\n\n---\nTrack your ticket anytime: ${env.APP_URL}/track?ticket=${encodeURIComponent(ticket.ticket_number)}`;

    const notif = await queueNotification(db, env, {
      ticketId,
      eventType: 'DIRECT_CUSTOMER_EMAIL',
      templateKey: 'DIRECT_CUSTOMER_EMAIL',
      recipientEmail: ticket.customer_email,
      recipientName: ticket.customer_name,
      idempotencyKey: `direct-email-${ticketId}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      variables: {
        customerName: ticket.customer_name,
        ticketNumber: ticket.ticket_number,
      },
      customSubject: emailSubject,
      customBody: emailBody,
      attachments: pdf
        ? [
            {
              filename: pdf.filename,
              contentBase64: pdf.base64,
              contentType: 'application/pdf',
            },
          ]
        : undefined,
    });

    emailResult = {
      queued: Boolean(notif.notificationId),
      recipient: ticket.customer_email,
      pdfAttached: Boolean(pdf),
    };
  }

  let whatsappResult:
    | {
        sent: boolean;
        provider: string;
        whatsappUrl: string;
        pdfUrl?: string;
        pdfFilename?: string;
        error?: string;
      }
    | undefined;

  if (channel === 'WHATSAPP' || channel === 'BOTH') {
    const waText =
      pdfUrl && !message.includes(pdfUrl)
        ? `${message}\n\nTicket Reference PDF (${pdf?.filename || 'summary.pdf'}): ${pdfUrl}`
        : message;
    const whatsappUrl = buildWhatsAppClickToChatUrl(ticket.customer_phone, waText);

    if (dispatchMode === 'API') {
      const apiRes = await sendWhatsAppCustomerMessage(env, {
        toPhone: ticket.customer_phone,
        customerName: ticket.customer_name,
        ticketNumber: ticket.ticket_number,
        message: waText,
        pdfUrl,
        pdfFilename: pdf?.filename,
        pdfBase64: pdf?.base64,
      });
      whatsappResult = {
        sent: apiRes.sent,
        provider: apiRes.provider,
        whatsappUrl,
        pdfUrl,
        pdfFilename: pdf?.filename,
        ...(apiRes.error ? { error: apiRes.error } : {}),
      };
    } else {
      whatsappResult = {
        sent: false,
        provider: 'click-to-chat',
        whatsappUrl,
        pdfUrl,
        pdfFilename: pdf?.filename,
      };
    }
  }

  await db.transaction(async (tx) => {
    if (recordInConversation) {
      const channelLabel =
        channel === 'BOTH' ? 'Email & WhatsApp' : channel === 'EMAIL' ? 'Email' : 'WhatsApp';
      const noteBody = pdf
        ? `[Sent via ${channelLabel} with ${pdf.filename}]\n${message}`
        : `[Sent via ${channelLabel}]\n${message}`;
      await tx.execute(
        `INSERT INTO ticket_comments (ticket_id, sender_type, sender_profile_id, sender_name, message, communication_type)
         VALUES ($1, 'EMPLOYEE', $2, $3, $4, 'UPDATE')`,
        [ticketId, emp.id, emp.fullName, noteBody]
      );
      await tx.execute(
        `UPDATE tickets SET first_response_at = COALESCE(first_response_at, NOW()), updated_at = NOW() WHERE id = $1`,
        [ticketId]
      );
    }

    await recordAuditLog(tx, {
      actorType: 'EMPLOYEE',
      actorId: emp.id,
      actorName: emp.fullName,
      action: 'CUSTOMER_CONTACTED_DIRECTLY',
      entityType: 'ticket',
      entityId: ticketId,
      ipAddress: c.get('clientIp'),
      details: {
        channel,
        includePdf,
        pdfFilename: pdf?.filename ?? null,
        emailQueued: emailResult?.queued ?? false,
        whatsappProvider: whatsappResult?.provider ?? null,
        whatsappSent: whatsappResult?.sent ?? false,
      },
    });
  });

  return c.json({
    ok: true,
    email: emailResult,
    whatsapp: whatsappResult,
    pdfFilename: pdf?.filename,
    pdfUrl,
  });
});

staffRoutes.delete('/tickets/:id', requirePermission(PERMISSIONS.TICKET_RESOLVE), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const env = c.get('env');
  const storage = c.get('storage');
  const ticketId = c.req.param('id')!;

  const ticket = await loadPermittedTicket(emp, ticketId, db);
  if (!ticket) return c.json({ error: 'Ticket not found or access denied.' }, 404);

  if (!['RESOLVED', 'CLOSED'].includes(ticket.status)) {
    return c.json({ error: 'Only resolved or closed tickets can be deleted.' }, 400);
  }

  const sendPdfRequested = c.req.query('sendClosurePdf') !== 'false';
  let closurePdfSent = false;

  if (sendPdfRequested) {
    const existingClosedPdf = await db.queryOne<{
      id: string;
      payload: { attachments?: unknown[] } | null;
    }>(
      `SELECT id, payload
       FROM notifications
       WHERE ticket_id = $1 AND event_type = 'TICKET_CLOSED'
       ORDER BY created_at DESC
       LIMIT 1`,
      [ticketId]
    );

    if (!existingClosedPdf?.payload?.attachments?.length) {
      const pdfRes = await sendTicketClosurePdfEmail(db, env, ticketId, {
        idempotencyKey: `close-pdf-${ticketId}`,
        detachFromTicket: true,
        closureReason: `Ticket ${ticket.ticket_number} closed and removed after resolution by ${emp.fullName}.`,
        closedAt: ticket.closed_at || new Date(),
        ticketDeleted: true,
      });
      closurePdfSent = pdfRes.sent;
    }
  }

  const attachmentRows = await db.query<{ storage_key: string }>(
    `SELECT storage_key FROM attachments WHERE ticket_id = $1`,
    [ticketId]
  );

  await db.transaction(async (tx) => {
    await tx.execute(
      `UPDATE notifications SET ticket_id = NULL WHERE ticket_id = $1 AND event_type = 'TICKET_CLOSED'`,
      [ticketId]
    );
    await tx.execute(`DELETE FROM tickets WHERE id = $1`, [ticketId]);
    await tx.execute(
      `DELETE FROM customers c WHERE NOT EXISTS (SELECT 1 FROM tickets tk WHERE tk.customer_id = c.id)`
    );
    await recordAuditLog(tx, {
      actorType: 'EMPLOYEE',
      actorId: emp.id,
      actorName: emp.fullName,
      action: 'TICKET_DELETED',
      entityType: 'ticket',
      entityId: ticketId,
      ipAddress: c.get('clientIp'),
      details: {
        ticketNumber: ticket.ticket_number,
        previousStatus: ticket.status,
        closurePdfSent,
      },
    });
  });

  if (storage.delete) {
    for (const att of attachmentRows) {
      await storage.delete(att.storage_key).catch(() => undefined);
    }
  }

  return c.json({ ok: true, deletedTicketNumber: ticket.ticket_number, closurePdfSent });
});
