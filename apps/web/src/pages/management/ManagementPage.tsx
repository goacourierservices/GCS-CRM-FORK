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
    overdueTickets: Array<{
      id: string;
      ticket_number: string;
      subject: string;
      priority: string;
      status: string;
      due_at: string;
      branch_name: string | null;
      assigned_employee: string | null;
    }>;
  } | null>(null);
  const [sweepMsg, setSweepMsg] = useState<string | null>(null);

  const loadAll = async () => {
    const [ov, br, em, pt, sl] = await Promise.all([
      apiFetch<typeof overview>('/api/management/overview', { authMode: 'staff' }),
      apiFetch<{ branches: Array<Record<string, string | number | null>> }>('/api/management/reports/branches', {
        authMode: 'staff',
      }),
      apiFetch<{ employees: Array<Record<string, string | number | null>> }>('/api/management/reports/employees', {
        authMode: 'staff',
      }),
      apiFetch<{ partners: Array<Record<string, string | number | null>> }>('/api/management/reports/partners', {
        authMode: 'staff',
      }),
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
            <h1 className="text-2xl font-bold text-[#102C49] font-display tracking-tight">
              Management &amp; Analytics Portal
            </h1>
            <p className="text-sm text-[#65758A] mt-0.5">
              SLA monitoring, workload-adjusted performance, and authorized exports.
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={runSweep}>
            <Play className="w-3.5 h-3.5 text-[#1675D1]" />
            Run SLA &amp; Lifecycle Check
          </Button>
        </div>

        {sweepMsg && (
          <div className="rounded-lg bg-[#EAF3FC] border border-[#C5DCF5] p-3 text-sm text-[#102C49] tabular-nums">
            {sweepMsg}
          </div>
        )}

        <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-xl border border-[#E3EAF2] w-fit">
          {[
            { id: 'overview', label: 'Overview & KPIs' },
            { id: 'branches', label: 'Branch Reports' },
            { id: 'employees', label: 'Employee Performance' },
            { id: 'partners', label: 'Partner Reports' },
            { id: 'sla', label: 'SLA Monitoring' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                tab === t.id
                  ? 'bg-[#102C49] text-white'
                  : 'text-[#65758A] hover:bg-[#F5F8FC] hover:text-[#102C49]'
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
                { label: 'Total Complaints', val: overview.kpis.totalComplaints, alert: false },
                { label: 'New', val: overview.kpis.newComplaints, alert: false },
                { label: 'Open (Non-Closed)', val: overview.kpis.openComplaints, alert: false },
                { label: 'Pending Action', val: overview.kpis.pendingComplaints, alert: false },
                { label: 'Overdue (SLA)', val: overview.kpis.overdueComplaints, alert: overview.kpis.overdueComplaints > 0 },
                { label: 'Resolved / Closed', val: overview.kpis.resolvedClosed, alert: false },
                { label: 'Reopened', val: overview.kpis.reopenedComplaints, alert: false },
                { label: 'Avg Resolution (hrs)', val: overview.kpis.avgResolutionHours, alert: false },
                { label: 'Avg CSAT (1–5)', val: overview.kpis.avgSatisfaction, alert: false },
                { label: 'Flagged Feedback', val: overview.kpis.flaggedFeedbackCount, alert: overview.kpis.flaggedFeedbackCount > 0 },
              ].map((k) => (
                <Card key={k.label} className={`p-4 ${k.alert ? 'border-[#F6C4CC] bg-[#FDECEF]/30' : ''}`}>
                  <div className="text-xs font-medium text-[#65758A]">{k.label}</div>
                  <div
                    className={`text-2xl font-bold mt-1 font-display tabular-nums ${
                      k.alert ? 'text-[#C8202F]' : 'text-[#102C49]'
                    }`}
                  >
                    {k.val}
                  </div>
                </Card>
              ))}
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <Card className="p-5 space-y-3">
                <h2 className="font-bold text-sm text-[#102C49] font-display">Complaints by Category</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="border-b border-[#E3EAF2] text-[#65758A]">
                      <tr>
                        <th className="py-2.5 text-left font-semibold">Category</th>
                        <th className="py-2.5 text-right font-semibold">Total</th>
                        <th className="py-2.5 text-right font-semibold">Open</th>
                        <th className="py-2.5 text-right font-semibold">Breached</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E3EAF2] tabular-nums">
                      {overview.categoryBreakdown.map((c) => (
                        <tr key={c.category_name} className="hover:bg-[#F5F8FC]/60">
                          <td className="py-2.5 font-medium text-[#142A43]">{c.category_name}</td>
                          <td className="py-2.5 text-right font-mono">{c.total}</td>
                          <td className="py-2.5 text-right font-mono">{c.open_count}</td>
                          <td className="py-2.5 text-right font-mono font-semibold text-[#C8202F]">
                            {c.breached_count}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <Card className="p-5 space-y-3">
                <h2 className="font-bold text-sm text-[#102C49] font-display">Flagged Negative Feedback</h2>
                {overview.flaggedFeedback.length === 0 ? (
                  <p className="text-xs text-[#65758A] py-4">No flagged feedback to review.</p>
                ) : (
                  <div className="space-y-2.5">
                    {overview.flaggedFeedback.map((f) => (
                      <div key={f.id} className="rounded-lg border border-[#F6C4CC] bg-[#FDECEF]/40 p-3 text-xs space-y-1">
                        <div className="flex justify-between font-semibold">
                          <span className="font-mono text-[#102C49] tabular-nums">{f.ticket_number}</span>
                          <span className="inline-flex items-center gap-1 text-[#9A630C] tabular-nums">
                            <Star className="w-3 h-3 fill-[#D99525] text-[#D99525]" /> {f.rating}/5
                          </span>
                        </div>
                        <div className="text-[#65758A]">
                          Resolved confirmed: {f.resolved_confirmed ? 'Yes' : 'No'}
                        </div>
                        {f.comments && <div className="text-[#142A43]">{f.comments}</div>}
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
              <h2 className="font-bold text-sm text-[#102C49] font-display">Branch-wise Complaint Report</h2>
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
                <thead className="bg-[#F5F8FC] border-b border-[#E3EAF2] text-[#65758A] font-semibold">
                  <tr>
                    <th className="p-3">Branch</th>
                    <th className="p-3 text-right">Total</th>
                    <th className="p-3 text-right">Open</th>
                    <th className="p-3 text-right">Overdue</th>
                    <th className="p-3 text-right">Resolved/Closed</th>
                    <th className="p-3 text-right">Avg Res (hrs)</th>
                    <th className="p-3 text-right">CSAT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3EAF2] tabular-nums">
                  {branches.map((b) => (
                    <tr key={String(b.branch_id)} className="hover:bg-[#F5F8FC]/60">
                      <td className="p-3 font-semibold text-[#102C49]">{b.branch_name}</td>
                      <td className="p-3 text-right font-mono">{b.total_tickets}</td>
                      <td className="p-3 text-right font-mono">{b.open_tickets}</td>
                      <td className="p-3 text-right font-mono font-semibold text-[#C8202F]">{b.overdue_tickets}</td>
                      <td className="p-3 text-right font-mono">{b.resolved_tickets}</td>
                      <td className="p-3 text-right font-mono">{b.avg_resolution_hours || '\u2014'}</td>
                      <td className="p-3 text-right font-mono">{b.avg_rating || '\u2014'}</td>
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
                <h2 className="font-bold text-sm text-[#102C49] font-display">
                  Employee Performance &amp; Workload Report
                </h2>
                <p className="text-xs text-[#65758A]">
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
                <thead className="bg-[#F5F8FC] border-b border-[#E3EAF2] text-[#65758A] font-semibold">
                  <tr>
                    <th className="p-3">Employee</th>
                    <th className="p-3">Branch</th>
                    <th className="p-3 text-right">Assigned</th>
                    <th className="p-3 text-right">Pending</th>
                    <th className="p-3 text-right">Resolved</th>
                    <th className="p-3 text-right">Overdue</th>
                    <th className="p-3 text-right">Workload Score</th>
                    <th className="p-3 text-right">First Resp (h)</th>
                    <th className="p-3 text-right">Resolution (h)</th>
                    <th className="p-3 text-right">CSAT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3EAF2] tabular-nums">
                  {employees.map((e) => (
                    <tr key={String(e.profile_id)} className="hover:bg-[#F5F8FC]/60">
                      <td className="p-3 font-semibold text-[#102C49] whitespace-nowrap">{e.full_name}</td>
                      <td className="p-3 text-[#65758A] whitespace-nowrap">{e.branch_name || '\u2014'}</td>
                      <td className="p-3 text-right font-mono">{e.assigned_count}</td>
                      <td className="p-3 text-right font-mono">{e.pending_count}</td>
                      <td className="p-3 text-right font-mono">{e.resolved_count}</td>
                      <td className="p-3 text-right font-mono font-semibold text-[#C8202F]">{e.overdue_count}</td>
                      <td className="p-3 text-right font-mono font-bold text-[#102C49]">
                        {e.complexity_workload_score}
                      </td>
                      <td className="p-3 text-right font-mono">{e.avg_first_response_hours || '\u2014'}</td>
                      <td className="p-3 text-right font-mono">{e.avg_resolution_hours || '\u2014'}</td>
                      <td className="p-3 text-right font-mono">{e.avg_rating || '\u2014'}</td>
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
              <h2 className="font-bold text-sm text-[#102C49] font-display">Courier Partner Investigation Report</h2>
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
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5F8FC] border-b border-[#E3EAF2] text-[#65758A] font-semibold">
                  <tr>
                    <th className="p-3">Partner</th>
                    <th className="p-3 text-right">Total Follow-ups</th>
                    <th className="p-3 text-right">Pending</th>
                    <th className="p-3 text-right">Responded</th>
                    <th className="p-3 text-right">Resolved</th>
                    <th className="p-3 text-right">Avg Response (Days)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3EAF2] tabular-nums">
                  {partners.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-[#65758A]">
                        No partner follow-up records yet.
                      </td>
                    </tr>
                  ) : (
                    partners.map((p) => (
                      <tr key={String(p.partner_name)} className="hover:bg-[#F5F8FC]/60">
                        <td className="p-3 font-semibold text-[#102C49]">{p.partner_name}</td>
                        <td className="p-3 text-right font-mono">{p.total_followups}</td>
                        <td className="p-3 text-right font-mono">{p.pending_count}</td>
                        <td className="p-3 text-right font-mono">{p.responded_count}</td>
                        <td className="p-3 text-right font-mono">{p.resolved_count}</td>
                        <td className="p-3 text-right font-mono">{p.avg_response_days || '\u2014'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {tab === 'sla' && slaData && (
          <div className="space-y-5">
            <Card className="p-5 space-y-3">
              <h2 className="font-bold text-sm text-[#102C49] font-display">SLA Compliance by Priority</h2>
              <div className="grid sm:grid-cols-4 gap-3">
                {slaData.summary.map((s) => (
                  <div key={s.priority} className="rounded-lg border border-[#E3EAF2] bg-[#F5F8FC]/50 p-3.5 text-xs space-y-1.5 tabular-nums">
                    <PriorityBadge priority={s.priority} />
                    <div className="pt-1 text-[#142A43]">
                      Total: <strong className="font-mono">{s.total}</strong>
                    </div>
                    <div className="text-[#0E6E4A]">
                      Within SLA: <strong className="font-mono">{s.within_sla}</strong>
                    </div>
                    <div className="text-[#C8202F]">
                      Breached: <strong className="font-mono">{s.breached}</strong>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-5 space-y-3">
              <h2 className="font-bold text-sm text-[#102C49] font-display">Overdue Open Tickets</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F5F8FC] border-b border-[#E3EAF2] text-[#65758A] font-semibold">
                    <tr>
                      <th className="p-3">Ticket #</th>
                      <th className="p-3">Subject</th>
                      <th className="p-3">Priority</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Branch</th>
                      <th className="p-3">Assignee</th>
                      <th className="p-3">Due At (IST)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3EAF2] tabular-nums">
                    {slaData.overdueTickets.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-6 text-center text-[#65758A]">
                          All open tickets are within SLA.
                        </td>
                      </tr>
                    ) : (
                      slaData.overdueTickets.map((t) => (
                        <tr key={t.id} className="hover:bg-[#F5F8FC]/60">
                          <td className="p-3 font-mono font-semibold whitespace-nowrap">
                            <Link to={`/staff/tickets/${t.id}`} className="text-[#102C49] hover:text-[#1675D1] hover:underline">
                              {t.ticket_number}
                            </Link>
                          </td>
                          <td className="p-3 text-[#142A43]">{t.subject}</td>
                          <td className="p-3">
                            <PriorityBadge priority={t.priority} />
                          </td>
                          <td className="p-3">
                            <StatusBadge status={t.status} />
                          </td>
                          <td className="p-3 text-[#65758A]">{t.branch_name || '\u2014'}</td>
                          <td className="p-3 text-[#142A43]">{t.assigned_employee || 'Unassigned'}</td>
                          <td className="p-3 font-mono text-[#C8202F] whitespace-nowrap">{formatIST(t.due_at)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}
      </div>
    </StaffLayout>
  );
}
