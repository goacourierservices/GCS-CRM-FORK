import { Hono } from 'hono';
import { PERMISSIONS, ROLES } from '@gcs/shared';
import type { AuthEmployee, HonoVariables } from '../types.js';
import { requireEmployeeAuth, requirePermission } from '../middleware/auth.js';
import { buildCsv, buildExcel, buildPdf, type ExportTable } from '../services/exportService.js';
import { runSlaAndLifecycleSweep } from '../services/slaService.js';
import { processDueNotifications } from '../services/notificationService.js';

export const managementRoutes = new Hono<{ Variables: HonoVariables }>();
managementRoutes.use('*', requireEmployeeAuth);
managementRoutes.use('*', requirePermission(PERMISSIONS.REPORT_VIEW));

function branchRestrictionClause(emp: AuthEmployee, params: unknown[], alias = 't'): string {
  if (emp.roleCode === ROLES.BRANCH_MANAGER && emp.branchId) {
    params.push(emp.branchId);
    return `${alias}.branch_id = $${params.length}`;
  }
  return '1=1';
}

managementRoutes.get('/overview', async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const params: unknown[] = [];
  const scope = branchRestrictionClause(emp, params, 't');

  const [kpis, csat, categoryBreakdown, flaggedFeedback] = await Promise.all([
    db.queryOne<{
      total_complaints: string;
      new_complaints: string;
      open_complaints: string;
      pending_complaints: string;
      overdue_complaints: string;
      resolved_closed: string;
      reopened_complaints: string;
      avg_resolution_hours: string | null;
    }>(
      `SELECT
         COUNT(*) AS total_complaints,
         COUNT(*) FILTER (WHERE t.status = 'NEW') AS new_complaints,
         COUNT(*) FILTER (WHERE t.status != 'CLOSED') AS open_complaints,
         COUNT(*) FILTER (WHERE t.status IN ('NEW', 'ASSIGNED', 'IN_PROGRESS', 'AWAITING_CUSTOMER', 'AWAITING_PARTNER', 'REOPENED')) AS pending_complaints,
         COUNT(*) FILTER (WHERE t.status NOT IN ('RESOLVED', 'CLOSED') AND (t.sla_breached = TRUE OR (t.due_at IS NOT NULL AND t.due_at < NOW()))) AS overdue_complaints,
         COUNT(*) FILTER (WHERE t.status IN ('RESOLVED', 'CLOSED')) AS resolved_closed,
         COUNT(*) FILTER (WHERE t.reopen_count > 0) AS reopened_complaints,
         ROUND(AVG(EXTRACT(EPOCH FROM (t.resolved_at - t.created_at)) / 3600.0) FILTER (WHERE t.resolved_at IS NOT NULL)::numeric, 2) AS avg_resolution_hours
       FROM tickets t
       WHERE ${scope}`,
      params
    ),
    db.queryOne<{ avg_rating: string | null; total_feedback: string; flagged_count: string }>(
      `SELECT
         ROUND(AVG(f.rating)::numeric, 2) AS avg_rating,
         COUNT(*) AS total_feedback,
         COUNT(*) FILTER (WHERE f.flagged_for_review = TRUE) AS flagged_count
       FROM feedback f
       JOIN tickets t ON t.id = f.ticket_id
       WHERE ${scope}`,
      params
    ),
    db.query(
      `SELECT cat.name AS category_name,
              COUNT(t.id) AS total,
              COUNT(t.id) FILTER (WHERE t.status NOT IN ('RESOLVED', 'CLOSED')) AS open_count,
              COUNT(t.id) FILTER (WHERE t.sla_breached = TRUE) AS breached_count
       FROM categories cat
       LEFT JOIN tickets t ON t.category_id = cat.id AND (${scope})
       GROUP BY cat.id, cat.name
       ORDER BY total DESC`,
      params
    ),
    db.query(
      `SELECT f.id, t.ticket_number, f.rating, f.resolved_confirmed, f.comments, f.created_at
       FROM feedback f
       JOIN tickets t ON t.id = f.ticket_id
       WHERE f.flagged_for_review = TRUE AND (${scope})
       ORDER BY f.created_at DESC
       LIMIT 20`,
      params
    ),
  ]);

  return c.json({
    kpis: {
      totalComplaints: Number(kpis?.total_complaints ?? 0),
      newComplaints: Number(kpis?.new_complaints ?? 0),
      openComplaints: Number(kpis?.open_complaints ?? 0),
      pendingComplaints: Number(kpis?.pending_complaints ?? 0),
      overdueComplaints: Number(kpis?.overdue_complaints ?? 0),
      resolvedClosed: Number(kpis?.resolved_closed ?? 0),
      reopenedComplaints: Number(kpis?.reopened_complaints ?? 0),
      avgResolutionHours: Number(kpis?.avg_resolution_hours ?? 0),
      avgSatisfaction: Number(csat?.avg_rating ?? 0),
      totalFeedback: Number(csat?.total_feedback ?? 0),
      flaggedFeedbackCount: Number(csat?.flagged_count ?? 0),
    },
    categoryBreakdown,
    flaggedFeedback,
  });
});

async function fetchBranchReport(emp: AuthEmployee, db: HonoVariables['db']) {
  const params: unknown[] = [];
  const branchWhere = emp.roleCode === ROLES.BRANCH_MANAGER && emp.branchId ? `WHERE b.id = $1` : '';
  if (branchWhere) params.push(emp.branchId);

  return db.query<{
    branch_id: string;
    branch_name: string;
    total_tickets: string;
    open_tickets: string;
    overdue_tickets: string;
    resolved_tickets: string;
    avg_resolution_hours: string | null;
    avg_rating: string | null;
  }>(
    `SELECT b.id AS branch_id, b.name AS branch_name,
            COUNT(t.id) AS total_tickets,
            COUNT(t.id) FILTER (WHERE t.status NOT IN ('RESOLVED', 'CLOSED')) AS open_tickets,
            COUNT(t.id) FILTER (WHERE t.status NOT IN ('RESOLVED', 'CLOSED') AND (t.sla_breached = TRUE OR (t.due_at IS NOT NULL AND t.due_at < NOW()))) AS overdue_tickets,
            COUNT(t.id) FILTER (WHERE t.status IN ('RESOLVED', 'CLOSED')) AS resolved_tickets,
            ROUND(AVG(EXTRACT(EPOCH FROM (t.resolved_at - t.created_at)) / 3600.0) FILTER (WHERE t.resolved_at IS NOT NULL)::numeric, 2) AS avg_resolution_hours,
            ROUND(AVG(f.rating)::numeric, 2) AS avg_rating
     FROM branches b
     LEFT JOIN tickets t ON t.branch_id = b.id
     LEFT JOIN feedback f ON f.ticket_id = t.id
     ${branchWhere}
     GROUP BY b.id, b.name
     ORDER BY total_tickets DESC, b.name ASC`,
    params
  );
}

async function fetchEmployeeReport(emp: AuthEmployee, db: HonoVariables['db']) {
  const params: unknown[] = [];
  const branchWhere =
    emp.roleCode === ROLES.BRANCH_MANAGER && emp.branchId
      ? `AND p.branch_id = $1`
      : '';
  if (branchWhere) params.push(emp.branchId);

  // Includes priority-weighted complexity workload score (SRS Section 16)
  return db.query<{
    profile_id: string;
    employee_id: string;
    full_name: string;
    branch_name: string | null;
    assigned_count: string;
    pending_count: string;
    resolved_count: string;
    overdue_count: string;
    complexity_workload_score: string;
    avg_first_response_hours: string | null;
    avg_resolution_hours: string | null;
    avg_rating: string | null;
  }>(
    `SELECT p.id AS profile_id, p.employee_id, p.full_name, b.name AS branch_name,
            COUNT(t.id) AS assigned_count,
            COUNT(t.id) FILTER (WHERE t.status NOT IN ('RESOLVED', 'CLOSED')) AS pending_count,
            COUNT(t.id) FILTER (WHERE t.status IN ('RESOLVED', 'CLOSED')) AS resolved_count,
            COUNT(t.id) FILTER (WHERE t.status NOT IN ('RESOLVED', 'CLOSED') AND (t.sla_breached = TRUE OR (t.due_at IS NOT NULL AND t.due_at < NOW()))) AS overdue_count,
            COALESCE(SUM(CASE t.priority WHEN 'URGENT' THEN 4 WHEN 'HIGH' THEN 3 WHEN 'NORMAL' THEN 2 WHEN 'LOW' THEN 1 ELSE 0 END), 0) AS complexity_workload_score,
            ROUND(AVG(EXTRACT(EPOCH FROM (t.first_response_at - t.created_at)) / 3600.0) FILTER (WHERE t.first_response_at IS NOT NULL)::numeric, 2) AS avg_first_response_hours,
            ROUND(AVG(EXTRACT(EPOCH FROM (t.resolved_at - t.created_at)) / 3600.0) FILTER (WHERE t.resolved_at IS NOT NULL)::numeric, 2) AS avg_resolution_hours,
            ROUND(AVG(f.rating)::numeric, 2) AS avg_rating
     FROM profiles p
     JOIN roles r ON r.id = p.role_id
     LEFT JOIN branches b ON b.id = p.branch_id
     LEFT JOIN tickets t ON t.assigned_to = p.id
     LEFT JOIN feedback f ON f.ticket_id = t.id
     WHERE p.account_status = 'ACTIVE' AND r.code IN ('SUPPORT_EXECUTIVE', 'BRANCH_MANAGER', 'SUPPORT_MANAGER') ${branchWhere}
     GROUP BY p.id, p.employee_id, p.full_name, b.name
     ORDER BY complexity_workload_score DESC, p.full_name ASC`,
    params
  );
}

async function fetchPartnerReport(emp: AuthEmployee, db: HonoVariables['db']) {
  const params: unknown[] = [];
  const scope = branchRestrictionClause(emp, params, 't');

  return db.query<{
    partner_name: string;
    total_followups: string;
    pending_count: string;
    responded_count: string;
    resolved_count: string;
    avg_response_days: string | null;
  }>(
    `SELECT pf.partner_name,
            COUNT(pf.id) AS total_followups,
            COUNT(pf.id) FILTER (WHERE pf.partner_status = 'PENDING') AS pending_count,
            COUNT(pf.id) FILTER (WHERE pf.partner_status = 'RESPONDED') AS responded_count,
            COUNT(pf.id) FILTER (WHERE pf.partner_status = 'RESOLVED') AS resolved_count,
            ROUND(AVG(EXTRACT(EPOCH FROM (COALESCE(pf.last_followup_at, pf.updated_at) - pf.date_reported::timestamptz)) / 86400.0) FILTER (WHERE pf.partner_status IN ('RESPONDED','RESOLVED'))::numeric, 2) AS avg_response_days
     FROM partner_followups pf
     JOIN tickets t ON t.id = pf.ticket_id
     WHERE ${scope}
     GROUP BY pf.partner_name
     ORDER BY total_followups DESC`,
    params
  );
}

managementRoutes.get('/reports/branches', async (c) => {
  const rows = await fetchBranchReport(c.get('employee')!, c.get('db'));
  return c.json({ branches: rows });
});

managementRoutes.get('/reports/employees', async (c) => {
  const rows = await fetchEmployeeReport(c.get('employee')!, c.get('db'));
  return c.json({ employees: rows });
});

managementRoutes.get('/reports/partners', async (c) => {
  const rows = await fetchPartnerReport(c.get('employee')!, c.get('db'));
  return c.json({ partners: rows });
});

managementRoutes.get('/reports/sla', async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const params: unknown[] = [];
  const scope = branchRestrictionClause(emp, params, 't');

  const [summary, overdueList] = await Promise.all([
    db.query(
      `SELECT t.priority,
              COUNT(*) AS total,
              COUNT(*) FILTER (WHERE t.sla_breached = FALSE) AS within_sla,
              COUNT(*) FILTER (WHERE t.sla_breached = TRUE) AS breached
       FROM tickets t
       WHERE ${scope}
       GROUP BY t.priority`,
      params
    ),
    db.query(
      `SELECT t.id, t.ticket_number, t.subject, t.priority, t.status, t.due_at, t.escalation_level,
              b.name AS branch_name, p.full_name AS assigned_employee
       FROM tickets t
       LEFT JOIN branches b ON b.id = t.branch_id
       LEFT JOIN profiles p ON p.id = t.assigned_to
       WHERE t.status NOT IN ('RESOLVED', 'CLOSED')
         AND (t.sla_breached = TRUE OR (t.due_at IS NOT NULL AND t.due_at < NOW()))
         AND (${scope})
       ORDER BY t.due_at ASC`,
      params
    ),
  ]);

  return c.json({ summary, overdueTickets: overdueList });
});

managementRoutes.post('/sla-sweep', async (c) => {
  const db = c.get('db');
  const env = c.get('env');
  const storage = c.get('storage');
  const result = await runSlaAndLifecycleSweep(db, env, { storage });
  const emailsProcessed = await processDueNotifications(db, env);
  return c.json({ ...result, emailsProcessed });
});

managementRoutes.get('/reports/export', requirePermission(PERMISSIONS.REPORT_EXPORT), async (c) => {
  const emp = c.get('employee')!;
  const db = c.get('db');
  const type = (c.req.query('type') || 'branches').toLowerCase();
  const format = (c.req.query('format') || 'csv').toLowerCase();

  let table: ExportTable;

  if (type === 'employees') {
    const rows = await fetchEmployeeReport(emp, db);
    table = {
      title: 'Employee Performance & Workload Report',
      headers: ['Employee ID', 'Name', 'Branch', 'Assigned', 'Pending', 'Resolved', 'Overdue', 'Workload Score', 'Avg Resolution (h)', 'CSAT'],
      rows: rows.map((r) => [
        r.employee_id,
        r.full_name,
        r.branch_name || '-',
        Number(r.assigned_count),
        Number(r.pending_count),
        Number(r.resolved_count),
        Number(r.overdue_count),
        Number(r.complexity_workload_score),
        r.avg_resolution_hours || '-',
        r.avg_rating || '-',
      ]),
    };
  } else if (type === 'partners') {
    const rows = await fetchPartnerReport(emp, db);
    table = {
      title: 'Courier Partner Investigation Report',
      headers: ['Partner', 'Total Cases', 'Pending', 'Responded', 'Resolved', 'Avg Response (Days)'],
      rows: rows.map((r) => [
        r.partner_name,
        Number(r.total_followups),
        Number(r.pending_count),
        Number(r.responded_count),
        Number(r.resolved_count),
        r.avg_response_days || '-',
      ]),
    };
  } else {
    const rows = await fetchBranchReport(emp, db);
    table = {
      title: 'Branch Complaint Summary Report',
      headers: ['Branch', 'Total Tickets', 'Open', 'Overdue', 'Resolved/Closed', 'Avg Resolution (h)', 'CSAT'],
      rows: rows.map((r) => [
        r.branch_name,
        Number(r.total_tickets),
        Number(r.open_tickets),
        Number(r.overdue_tickets),
        Number(r.resolved_tickets),
        r.avg_resolution_hours || '-',
        r.avg_rating || '-',
      ]),
    };
  }

  if (format === 'xlsx' || format === 'excel') {
    const bytes = await buildExcel(table);
    return new Response(new Uint8Array(bytes), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="gcs-${type}-report.xlsx"`,
      },
    });
  }

  if (format === 'pdf') {
    const bytes = buildPdf(table);
    return new Response(new Uint8Array(bytes), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="gcs-${type}-report.pdf"`,
      },
    });
  }

  const csv = buildCsv(table);
  return new Response(new Uint8Array(csv), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="gcs-${type}-report.csv"`,
    },
  });
});
