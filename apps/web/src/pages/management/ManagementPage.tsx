import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Play, Star } from 'lucide-react';
import { StaffLayout } from '../../components/Layout';
import { Button, Card, PriorityBadge, StatusBadge } from '../../components/ui';
import { apiFetch, API_BASE, formatIST, getStaffToken } from '../../lib/api';
import { useAuth } from '../../lib/auth';

export function ManagementPage() {
  const { hasPerm } = useAuth();
  const [tab, setTab] = useState<'overview' | 'branches' | 'employees' | 'partners' | 'sla'>('overview');
  const [overview, setOverview] = useState<{
    kpis: Record<string, number>;
    categoryBreakdown: Array<{ category_name: string; total: string; open_count: string; breached_count: string }>;
    flaggedFeedback: Array<{ id: string; ticket_number: string; rating: number; resolved_confirmed: boolean; comments: string | null }>;
  } | null>(null);
  const [branches, setBranches] = useState<Array<Record<string, string | number | null>>>([]);
  const [employees, setEmployees] = useState<Array<Record<string, string | number | null>>>([]);
  const [partners, setPartners] = useState<Array<Record<string, string | number | null>>>([]);
  const [slaData, setSlaData] = useState<{
    summary: Array<{ priority: string; total: string; within_sla: string; breached: string }>;
    overdueTickets: Array<{ id: string; ticket_number: string; subject: string; priority: string; status: string; due_at: string; branch_name: string | null; assigned_employee: string | null }>;
  } | null>(null);
  const [sweepMsg, setSweepMsg] = useState<string | null>(null);

  const loadAll = async () => {
    const [ov, br, em, pt, sl] = await Promise.all([
      apiFetch<typeof overview>('/api/management/overview', { authMode: 'staff' }),
      apiFetch<{ branches: Array<Record<string, string | number | null>> }>('/api/management/reports/branches', { authMode: 'staff' }),
      apiFetch<{ employees: Array<Record<string, string | number | null>> }>('/api/management/reports/employees', { authMode: 'staff' }),
      apiFetch<{ partners: Array<Record<string, string | number | null>> }>('/api/management/reports/partners', { authMode: 'staff' }),
      apiFetch<typeof slaData>('/api/management/reports/sla', { authMode: 'staff' }),
    ]);
    setOverview(ov);
    setBranches(br.branches);
    setEmployees(em.employees);
    setPartners(pt.partners);
    setSlaData(sl);
  };

  useEffect(() => {
    loadAll().catch(() => undefined);
  }, []);

  const downloadExport = async (type: 'branches' | 'employees' | 'partners', format: 'csv' | 'xlsx' | 'pdf') => {
    const token = getStaffToken();
    const res = await fetch(`${API_BASE}/api/management/reports/export?type=${type}&format=${format}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gcs-${type}-report.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runSweep = async () => {
    const res = await apiFetch<{ newlyBreached: number; escalated: number; autoClosed: number; emailsProcessed: number }>(
      '/api/management/sla-sweep',
      { method: 'POST', authMode: 'staff' }
    );
    setSweepMsg(
      `SLA sweep complete: ${res.newlyBreached} newly breached, ${res.escalated} escalated, ${res.autoClosed} auto-closed, ${res.emailsProcessed} emails processed.`
    );
    await loadAll();
  };

  return (
    <StaffLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#0f2942]">Management &amp; Analytics Portal</h1>
            <p className="text-sm text-slate-600">SLA monitoring, workload-adjusted performance, and authorized exports.</p>
          </div>
          <Button size="sm" variant="outline" onClick={runSweep}>
            <Play className="w-3.5 h-3.5" />
            Run SLA &amp; Lifecycle Check
          </Button>
        </div>

        {sweepMsg && (
          <div className="rounded-lg bg-sky-50 border border-sky-200 p-3 text-sm text-sky-900">{sweepMsg}</div>
        )}

        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
          {[
            { id: 'overview', label: 'Overview & KPIs' },
            { id: 'branches', label: 'Branch Reports' },
            { id: 'employees', label: 'Employee Performance' },
            { id: 'partners', label: 'Partner Reports' },
            { id: 'sla', label: 'SLA Monitoring' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                tab === t.id ? 'bg-[#0f2942] text-white' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'overview' && overview && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {[
                { label: 'Total Complaints', val: overview.kpis.totalComplaints },
                { label: 'New', val: overview.kpis.newComplaints },
                { label: 'Open (Non-Closed)', val: overview.kpis.openComplaints },
                { label: 'Pending Action', val: overview.kpis.pendingComplaints },
                { label: 'Overdue (SLA)', val: overview.kpis.overdueComplaints },
                { label: 'Resolved / Closed', val: overview.kpis.resolvedClosed },
                { label: 'Reopened', val: overview.kpis.reopenedComplaints },
                { label: 'Avg Resolution (hrs)', val: overview.kpis.avgResolutionHours },
                { label: 'Avg CSAT (1–5)', val: overview.kpis.avgSatisfaction },
                { label: 'Flagged Feedback', val: overview.kpis.flaggedFeedbackCount },
              ].map((k) => (
                <Card key={k.label} className="p-4">
                  <div className="text-xs text-slate-500">{k.label}</div>
                  <div className="text-2xl font-bold text-[#0f2942] mt-1">{k.val}</div>
                </Card>
              ))}
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <Card className="p-5 space-y-3">
                <h2 className="font-semibold text-sm text-[#0f2942]">Complaints by Category</h2>
                <table className="w-full text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 text-left">Category</th>
                      <th className="py-2 text-right">Total</th>
                      <th className="py-2 text-right">Open</th>
                      <th className="py-2 text-right">Breached</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {overview.categoryBreakdown.map((c) => (
                      <tr key={c.category_name}>
                        <td className="py-2 font-medium">{c.category_name}</td>
                        <td className="py-2 text-right">{c.total}</td>
                        <td className="py-2 text-right">{c.open_count}</td>
                        <td className="py-2 text-right text-red-600">{c.breached_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>

              <Card className="p-5 space-y-3">
                <h2 className="font-semibold text-sm text-[#0f2942]">Flagged Negative Feedback</h2>
                {overview.flaggedFeedback.length === 0 ? (
                  <p className="text-xs text-slate-500">No flagged feedback to review.</p>
                ) : (
                  <div className="space-y-2">
                    {overview.flaggedFeedback.map((f) => (
                      <div key={f.id} className="rounded border border-red-200 bg-red-50/40 p-3 text-xs">
                        <div className="flex justify-between font-semibold">
                          <span>{f.ticket_number}</span>
                          <span className="inline-flex items-center gap-1 text-amber-700">
                            <Star className="w-3 h-3 fill-amber-400" /> {f.rating}/5
                          </span>
                        </div>
                        <div className="text-slate-600">Resolved confirmed: {f.resolved_confirmed ? 'Yes' : 'No'}</div>
                        {f.comments && <div className="mt-1 text-slate-800">{f.comments}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </div>
        )}

        {tab === 'branches' && (
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-[#0f2942]">Branch-wise Complaint Report</h2>
              {hasPerm('report:export') && (
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => downloadExport('branches', 'csv')}>
                    <Download className="w-3.5 h-3.5" /> CSV
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => downloadExport('branches', 'xlsx')}>
                    <Download className="w-3.5 h-3.5" /> Excel
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => downloadExport('branches', 'pdf')}>
                    <Download className="w-3.5 h-3.5" /> PDF
                  </Button>
                </div>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="p-2.5">Branch</th>
                    <th className="p-2.5 text-right">Total</th>
                    <th className="p-2.5 text-right">Open</th>
                    <th className="p-2.5 text-right">Overdue</th>
                    <th className="p-2.5 text-right">Resolved/Closed</th>
                    <th className="p-2.5 text-right">Avg Res (hrs)</th>
                    <th className="p-2.5 text-right">CSAT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {branches.map((b) => (
                    <tr key={String(b.branch_id)}>
                      <td className="p-2.5 font-semibold">{b.branch_name}</td>
                      <td className="p-2.5 text-right">{b.total_tickets}</td>
                      <td className="p-2.5 text-right">{b.open_tickets}</td>
                      <td className="p-2.5 text-right text-red-600">{b.overdue_tickets}</td>
                      <td className="p-2.5 text-right">{b.resolved_tickets}</td>
                      <td className="p-2.5 text-right">{b.avg_resolution_hours || '—'}</td>
                      <td className="p-2.5 text-right">{b.avg_rating || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {tab === 'employees' && (
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold text-[#0f2942]">Employee Performance &amp; Workload Report</h2>
                <p className="text-xs text-slate-500">
                  Workload Score weights ticket complexity by priority (Urgent=4, High=3, Normal=2, Low=1).
                </p>
              </div>
              {hasPerm('report:export') && (
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => downloadExport('employees', 'csv')}>
                    <Download className="w-3.5 h-3.5" /> CSV
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => downloadExport('employees', 'xlsx')}>
                    <Download className="w-3.5 h-3.5" /> Excel
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => downloadExport('employees', 'pdf')}>
                    <Download className="w-3.5 h-3.5" /> PDF
                  </Button>
                </div>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="p-2.5">Employee</th>
                    <th className="p-2.5">Branch</th>
                    <th className="p-2.5 text-right">Assigned</th>
                    <th className="p-2.5 text-right">Pending</th>
                    <th className="p-2.5 text-right">Resolved</th>
                    <th className="p-2.5 text-right">Overdue</th>
                    <th className="p-2.5 text-right">Workload Score</th>
                    <th className="p-2.5 text-right">First Resp (h)</th>
                    <th className="p-2.5 text-right">Resolution (h)</th>
                    <th className="p-2.5 text-right">CSAT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {employees.map((e) => (
                    <tr key={String(e.profile_id)}>
                      <td className="p-2.5 font-semibold">{e.full_name}</td>
                      <td className="p-2.5">{e.branch_name || '—'}</td>
                      <td className="p-2.5 text-right">{e.assigned_count}</td>
                      <td className="p-2.5 text-right">{e.pending_count}</td>
                      <td className="p-2.5 text-right">{e.resolved_count}</td>
                      <td className="p-2.5 text-right text-red-600">{e.overdue_count}</td>
                      <td className="p-2.5 text-right font-semibold text-[#0f2942]">{e.complexity_workload_score}</td>
                      <td className="p-2.5 text-right">{e.avg_first_response_hours || '—'}</td>
                      <td className="p-2.5 text-right">{e.avg_resolution_hours || '—'}</td>
                      <td className="p-2.5 text-right">{e.avg_rating || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {tab === 'partners' && (
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-[#0f2942]">Courier Partner Investigation Report</h2>
              {hasPerm('report:export') && (
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => downloadExport('partners', 'csv')}>
                    <Download className="w-3.5 h-3.5" /> CSV
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => downloadExport('partners', 'xlsx')}>
                    <Download className="w-3.5 h-3.5" /> Excel
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => downloadExport('partners', 'pdf')}>
                    <Download className="w-3.5 h-3.5" /> PDF
                  </Button>
                </div>
              )}
            </div>
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="p-2.5">Partner</th>
                  <th className="p-2.5 text-right">Total Follow-ups</th>
                  <th className="p-2.5 text-right">Pending</th>
                  <th className="p-2.5 text-right">Responded</th>
                  <th className="p-2.5 text-right">Resolved</th>
                  <th className="p-2.5 text-right">Avg Response (Days)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {partners.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-4 text-center text-slate-500">
                      No partner follow-up records yet.
                    </td>
                  </tr>
                ) : (
                  partners.map((p) => (
                    <tr key={String(p.partner_name)}>
                      <td className="p-2.5 font-semibold">{p.partner_name}</td>
                      <td className="p-2.5 text-right">{p.total_followups}</td>
                      <td className="p-2.5 text-right">{p.pending_count}</td>
                      <td className="p-2.5 text-right">{p.responded_count}</td>
                      <td className="p-2.5 text-right">{p.resolved_count}</td>
                      <td className="p-2.5 text-right">{p.avg_response_days || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </Card>
        )}

        {tab === 'sla' && slaData && (
          <div className="space-y-5">
            <Card className="p-5 space-y-3">
              <h2 className="font-semibold text-[#0f2942]">SLA Compliance by Priority</h2>
              <div className="grid sm:grid-cols-4 gap-3">
                {slaData.summary.map((s) => (
                  <div key={s.priority} className="rounded-lg border border-slate-200 p-3 text-xs space-y-1">
                    <PriorityBadge priority={s.priority} />
                    <div className="pt-1">Total: <strong>{s.total}</strong></div>
                    <div className="text-emerald-700">Within SLA: <strong>{s.within_sla}</strong></div>
                    <div className="text-red-600">Breached: <strong>{s.breached}</strong></div>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-5 space-y-3">
              <h2 className="font-semibold text-[#0f2942]">Overdue Open Tickets</h2>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="p-2.5">Ticket #</th>
                    <th className="p-2.5">Subject</th>
                    <th className="p-2.5">Priority</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5">Branch</th>
                    <th className="p-2.5">Assignee</th>
                    <th className="p-2.5">Due At (IST)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {slaData.overdueTickets.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-4 text-center text-slate-500">
                        All open tickets are within SLA.
                      </td>
                    </tr>
                  ) : (
                    slaData.overdueTickets.map((t) => (
                      <tr key={t.id}>
                        <td className="p-2.5 font-mono font-semibold">
                          <Link to={`/staff/tickets/${t.id}`} className="text-[#0f2942] hover:underline">
                            {t.ticket_number}
                          </Link>
                        </td>
                        <td className="p-2.5">{t.subject}</td>
                        <td className="p-2.5"><PriorityBadge priority={t.priority} /></td>
                        <td className="p-2.5"><StatusBadge status={t.status} /></td>
                        <td className="p-2.5">{t.branch_name || '—'}</td>
                        <td className="p-2.5">{t.assigned_employee || 'Unassigned'}</td>
                        <td className="p-2.5 text-red-600">{formatIST(t.due_at)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </Card>
          </div>
        )}
      </div>
    </StaffLayout>
  );
}
