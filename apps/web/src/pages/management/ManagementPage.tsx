import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Play, Star } from 'lucide-react';
import { StaffLayout } from '../../components/Layout';
import { Button, Card, PriorityBadge, StatusBadge, cn } from '../../components/ui';
import { apiFetch, API_BASE, formatIST, getStaffToken } from '../../lib/api';
import { useAuth } from '../../lib/auth';

const SLA_TARGET_LABELS: Record<string, string> = {
  URGENT: '1 hr target',
  HIGH: '2 hr target',
  NORMAL: '4 hr target',
  LOW: '1 working day',
};

const PRIORITY_TARGET_SHORT: Record<string, string> = {
  URGENT: '1 hr',
  HIGH: '2 hr',
  NORMAL: '4 hr',
  LOW: '1 day',
};

function formatOverBy(dueAt: string | null) {
  if (!dueAt) return 'Breached';
  const diffMin = Math.max(0, Math.round((Date.now() - new Date(dueAt).getTime()) / 60_000));
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return `${hrs}h ${String(mins).padStart(2, '0')}m`;
}

export function ManagementPage() {
  const { hasPerm } = useAuth();
  const [tab, setTab] = useState<'overview' | 'branches' | 'employees' | 'partners' | 'sla'>('sla');
  const [overview, setOverview] = useState<{
    kpis: Record<string, number>;
    categoryBreakdown: Array<{ category_name: string; total: string; open_count: string; breached_count: string }>;
    flaggedFeedback: Array<{
      id: string;
      ticket_number: string;
      rating: number;
      resolved_confirmed: boolean;
      comments: string | null;
    }>;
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
    const res = await apiFetch<{
      newlyBreached: number;
      escalated: number;
      autoClosed: number;
      autoDeleted?: number;
      emailsProcessed: number;
    }>('/api/management/sla-sweep', { method: 'POST', authMode: 'staff' });
    setSweepMsg(
      `SLA sweep complete: ${res.newlyBreached} newly breached, ${res.escalated} escalated, ${res.autoClosed} auto-closed, ${res.autoDeleted ?? 0} monthly auto-deleted, ${res.emailsProcessed} emails processed.`
    );
    await loadAll();
  };

  const slaSummaryStats = useMemo(() => {
    if (!slaData) return { compliancePct: 100, totalBreached: 0, byPriority: [] as Array<{ priority: string; pct: number; total: number; breached: number }> };
    const order = ['URGENT', 'HIGH', 'NORMAL', 'LOW'];
    const map = new Map(slaData.summary.map((s) => [s.priority, s]));
    let sumTotal = 0;
    let sumWithin = 0;
    let sumBreached = 0;
    const byPriority = order.map((p) => {
      const row = map.get(p);
      const total = Number(row?.total ?? 0);
      const within = Number(row?.within_sla ?? 0);
      const breached = Number(row?.breached ?? 0);
      sumTotal += total;
      sumWithin += within;
      sumBreached += breached;
      const pct = total > 0 ? Math.round((within / total) * 100) : 100;
      return { priority: p, pct, total, breached };
    });
    const compliancePct = sumTotal > 0 ? Math.round((sumWithin / sumTotal) * 100) : 100;
    return { compliancePct, totalBreached: sumBreached, byPriority };
  }, [slaData]);

  const activeExportType: 'branches' | 'employees' | 'partners' =
    tab === 'employees' ? 'employees' : tab === 'partners' ? 'partners' : 'branches';

  return (
    <StaffLayout compactSidebar hideTopBar>
      <div className="space-y-4 min-w-0">
        {/* Coastal Reports Hero Banner (Page 9) */}
        <section className="relative overflow-hidden rounded-xl bg-[#072E66] text-white p-4 sm:p-5 shadow-[0_10px_24px_rgba(7,46,102,0.14)]">
          <div className="absolute inset-0 pointer-events-none select-none">
            <img
              src="/assets/aistudio/image_c71ff842.png"
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center opacity-55"
            />
            <div
              className="absolute inset-0 bg-gradient-to-r from-[#072E66] via-[#093D82]/90 via-50% to-[#072E66]/45"
              aria-hidden="true"
            />
          </div>

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-semibold text-sky-200">Management</div>
              <h1 className="font-display font-extrabold text-xl sm:text-2xl tracking-tight mt-0.5">Reports</h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hasPerm('report:export') && (
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-full bg-white text-[#0B4A99] border-white hover:bg-[#F4F8FD]"
                  onClick={() => downloadExport(activeExportType, 'csv')}
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </Button>
              )}
              <Button size="sm" variant="secondary" className="rounded-full" onClick={runSweep}>
                <Play className="w-3.5 h-3.5" />
                Run SLA and lifecycle check
              </Button>
            </div>
          </div>
        </section>

        {sweepMsg && (
          <div className="rounded-lg bg-[#EAF3FC] border border-[#C5DCF5] p-3 text-xs sm:text-[13px] text-[#0B4A99] tabular-nums">
            {sweepMsg}
          </div>
        )}

        {/* Underline Tabs (Page 9) */}
        <div className="border-b border-[#D6E3F2] flex items-center gap-5 overflow-x-auto">
          {[
            { id: 'overview', label: 'Overview and KPIs' },
            { id: 'branches', label: 'Branches' },
            { id: 'employees', label: 'Employees' },
            { id: 'partners', label: 'Partners' },
            { id: 'sla', label: 'SLA monitoring' },
          ].map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={cn(
                  'relative pb-2.5 text-xs sm:text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors',
                  active ? 'text-[#0B4A99]' : 'text-[#5C7089] hover:text-[#0B4A99]'
                )}
              >
                {t.label}
                {active && <span className="absolute bottom-0 inset-x-0 h-[2.5px] rounded-full bg-[#0B4A99]" />}
              </button>
            );
          })}
        </div>

        {/* Shared 4-Card Hero KPI Strip on Overview & SLA tabs (Page 9) */}
        {(tab === 'overview' || tab === 'sla') && overview && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-[#0B4A99] text-white p-4 space-y-1.5 shadow-[0_8px_18px_rgba(11,74,153,0.14)]">
              <div className="text-[11.5px] font-semibold text-sky-200">Overall SLA compliance</div>
              <div className="text-2xl sm:text-3xl font-extrabold font-display tabular-nums leading-none">
                {slaSummaryStats.compliancePct}%
              </div>
              <div className="text-[10.5px] text-sky-200/90 tabular-nums">
                {overview.kpis.totalComplaints} total complaints tracked
              </div>
            </div>

            <Card className="p-4 space-y-1.5">
              <div className="text-[11.5px] font-semibold text-[#5C7089]">Avg resolution time</div>
              <div className="text-2xl sm:text-3xl font-extrabold text-[#0B4A99] font-display tabular-nums leading-none">
                {overview.kpis.avgResolutionHours} <span className="text-sm font-bold text-[#5C7089]">hrs</span>
              </div>
            </Card>

            <Card className="p-4 space-y-1.5">
              <div className="text-[11.5px] font-semibold text-[#5C7089]">Average CSAT</div>
              <div className="text-2xl sm:text-3xl font-extrabold text-[#0B4A99] font-display tabular-nums leading-none">
                {overview.kpis.avgSatisfaction || '—'} <span className="text-sm font-bold text-[#5C7089]">/ 5</span>
              </div>
            </Card>

            <div className="rounded-xl bg-[#D83A12] text-white p-4 space-y-1.5 shadow-[0_8px_18px_rgba(216,58,18,0.2)]">
              <div className="text-[11.5px] font-semibold text-white/90">Overdue / Breached</div>
              <div className="text-2xl sm:text-3xl font-extrabold font-display tabular-nums leading-none">
                {tab === 'sla' ? slaSummaryStats.totalBreached : overview.kpis.overdueComplaints}
              </div>
            </div>
          </div>
        )}

        {tab === 'overview' && overview && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: 'Total complaints', val: overview.kpis.totalComplaints },
                { label: 'New', val: overview.kpis.newComplaints },
                { label: 'Open (non-closed)', val: overview.kpis.openComplaints },
                { label: 'Pending action', val: overview.kpis.pendingComplaints },
                { label: 'Resolved / closed', val: overview.kpis.resolvedClosed },
                { label: 'Reopened', val: overview.kpis.reopenedComplaints },
              ].map((k) => (
                <Card key={k.label} className="p-3.5">
                  <div className="text-[11px] font-medium text-[#5C7089]">{k.label}</div>
                  <div className="text-xl font-extrabold text-[#0B4A99] mt-1 font-display tabular-nums">{k.val}</div>
                </Card>
              ))}
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <Card className="p-5 space-y-3">
                <h2 className="font-bold text-base text-[#0B4A99] font-display">Complaints by category</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="border-b border-[#E3EAF2] text-[#5C7089]">
                      <tr>
                        <th className="py-2.5 text-left font-semibold">Category</th>
                        <th className="py-2.5 text-right font-semibold">Total</th>
                        <th className="py-2.5 text-right font-semibold">Open</th>
                        <th className="py-2.5 text-right font-semibold">Breached</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E3EAF2] tabular-nums">
                      {overview.categoryBreakdown.map((c) => (
                        <tr key={c.category_name} className="hover:bg-[#F7FAFE]">
                          <td className="py-2.5 font-medium text-[#142A43]">{c.category_name}</td>
                          <td className="py-2.5 text-right font-mono">{c.total}</td>
                          <td className="py-2.5 text-right font-mono">{c.open_count}</td>
                          <td className="py-2.5 text-right font-mono font-semibold text-[#D83A12]">
                            {c.breached_count}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <Card className="p-5 space-y-3">
                <h2 className="font-bold text-base text-[#0B4A99] font-display">Flagged negative feedback</h2>
                {overview.flaggedFeedback.length === 0 ? (
                  <p className="text-xs text-[#5C7089] py-4">No flagged feedback to review.</p>
                ) : (
                  <div className="space-y-2.5">
                    {overview.flaggedFeedback.map((f) => (
                      <div key={f.id} className="rounded-xl border border-[#F4C4B2] bg-[#FEF1EC]/60 p-3 text-xs space-y-1">
                        <div className="flex justify-between font-semibold">
                          <span className="font-mono text-[#0B4A99] tabular-nums">{f.ticket_number}</span>
                          <span className="inline-flex items-center gap-1 text-[#9A630C] tabular-nums">
                            <Star className="w-3 h-3 fill-[#D99525] text-[#D99525]" /> {f.rating}/5
                          </span>
                        </div>
                        <div className="text-[#5C7089]">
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
              <h2 className="font-bold text-base text-[#0B4A99] font-display">Branch-wise complaint report</h2>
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
                <thead className="bg-[#F4F8FD] border-b border-[#D6E3F2] text-[#5C7089] font-semibold">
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
                    <tr key={String(b.branch_id)} className="hover:bg-[#F7FAFE]">
                      <td className="p-3 font-semibold text-[#0B4A99]">{b.branch_name}</td>
                      <td className="p-3 text-right font-mono">{b.total_tickets}</td>
                      <td className="p-3 text-right font-mono">{b.open_tickets}</td>
                      <td className="p-3 text-right font-mono font-semibold text-[#D83A12]">{b.overdue_tickets}</td>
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
                <h2 className="font-bold text-base text-[#0B4A99] font-display">
                  Employee performance &amp; workload report
                </h2>
                <p className="text-xs text-[#5C7089]">
                  Workload score weights ticket complexity by priority (Urgent=4, High=3, Normal=2, Low=1).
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
                <thead className="bg-[#F4F8FD] border-b border-[#D6E3F2] text-[#5C7089] font-semibold">
                  <tr>
                    <th className="p-3">Employee</th>
                    <th className="p-3">Branch</th>
                    <th className="p-3 text-right">Assigned</th>
                    <th className="p-3 text-right">Pending</th>
                    <th className="p-3 text-right">Resolved</th>
                    <th className="p-3 text-right">Overdue</th>
                    <th className="p-3 text-right">Workload score</th>
                    <th className="p-3 text-right">First resp (h)</th>
                    <th className="p-3 text-right">Resolution (h)</th>
                    <th className="p-3 text-right">CSAT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3EAF2] tabular-nums">
                  {employees.map((e) => (
                    <tr key={String(e.profile_id)} className="hover:bg-[#F7FAFE]">
                      <td className="p-3 font-semibold text-[#0B4A99] whitespace-nowrap">{e.full_name}</td>
                      <td className="p-3 text-[#5C7089] whitespace-nowrap">{e.branch_name || '\u2014'}</td>
                      <td className="p-3 text-right font-mono">{e.assigned_count}</td>
                      <td className="p-3 text-right font-mono">{e.pending_count}</td>
                      <td className="p-3 text-right font-mono">{e.resolved_count}</td>
                      <td className="p-3 text-right font-mono font-semibold text-[#D83A12]">{e.overdue_count}</td>
                      <td className="p-3 text-right font-mono font-bold text-[#0B4A99]">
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
              <h2 className="font-bold text-base text-[#0B4A99] font-display">Courier partner investigation report</h2>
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
                <thead className="bg-[#F4F8FD] border-b border-[#D6E3F2] text-[#5C7089] font-semibold">
                  <tr>
                    <th className="p-3">Partner</th>
                    <th className="p-3 text-right">Total follow-ups</th>
                    <th className="p-3 text-right">Pending</th>
                    <th className="p-3 text-right">Responded</th>
                    <th className="p-3 text-right">Resolved</th>
                    <th className="p-3 text-right">Avg response (days)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3EAF2] tabular-nums">
                  {partners.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-[#5C7089]">
                        No partner follow-up records yet.
                      </td>
                    </tr>
                  ) : (
                    partners.map((p) => (
                      <tr key={String(p.partner_name)} className="hover:bg-[#F7FAFE]">
                        <td className="p-3 font-semibold text-[#0B4A99]">{p.partner_name}</td>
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

        {/* SLA Monitoring Tab matching Page 9 */}
        {tab === 'sla' && slaData && (
          <div className="space-y-4">
            <div className="grid lg:grid-cols-2 gap-4">
              {/* Left Chart Card: Compliance by priority */}
              <Card className="p-4 sm:p-5 space-y-3 min-w-0">
                <div>
                  <h2 className="font-display font-bold text-sm text-[#0B4A99]">Compliance by priority</h2>
                  <p className="text-xs text-[#5C7089] mt-0.5">Tickets answered within target across active records.</p>
                </div>

                <div className="space-y-3">
                  {slaSummaryStats.byPriority.map((row) => (
                    <div key={row.priority} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#142A43]">
                          <strong className="text-[#0B4A99] capitalize">{row.priority.toLowerCase()}</strong> &middot;{' '}
                          {SLA_TARGET_LABELS[row.priority] || ''}
                        </span>
                        <span className="font-mono font-bold text-[#0B4A99] tabular-nums">{row.pct}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#E6EEF8] overflow-hidden">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all',
                            row.priority === 'URGENT' ? 'bg-[#D83A12]' : 'bg-[#0B4A99]'
                          )}
                          style={{ width: `${row.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>

              {/* Right Vertical Bar Chart Card: Breaches by priority */}
              <Card className="p-4 sm:p-5 space-y-3 min-w-0">
                <div>
                  <h2 className="font-display font-bold text-sm text-[#0B4A99]">Breaches by priority</h2>
                  <p className="text-xs text-[#5C7089] mt-0.5">Fewer is better. Breached tickets counted once per tier.</p>
                </div>

                <div className="h-36 flex items-end justify-around gap-4 pt-4 border-b border-[#C8DAEE] px-4">
                  {slaSummaryStats.byPriority.map((row) => {
                    const maxBreach = Math.max(1, ...slaSummaryStats.byPriority.map((r) => r.breached));
                    const heightPct = row.breached > 0 ? Math.max(16, Math.round((row.breached / maxBreach) * 100)) : 6;
                    return (
                      <div key={row.priority} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                        <span className="font-mono text-xs font-bold text-[#0B4A99] tabular-nums">{row.breached}</span>
                        <div
                          className={cn(
                            'w-full max-w-[46px] rounded-t-lg transition-all',
                            row.breached > 0
                              ? row.priority === 'URGENT'
                                ? 'bg-[#D83A12]'
                                : 'bg-[#0B4A99]'
                              : 'bg-[#DCE8F6]'
                          )}
                          style={{ height: `${heightPct}%` }}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="flex justify-around px-4 text-xs text-[#5C7089] font-medium">
                  {slaSummaryStats.byPriority.map((row) => (
                    <span key={row.priority} className="capitalize">
                      {row.priority.toLowerCase()}
                    </span>
                  ))}
                </div>
              </Card>
            </div>

            {/* Breached / Overdue Open Tickets Table */}
            <Card className="overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E3EAF2] flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-sm text-[#0B4A99]">Overdue &amp; breached open tickets</h2>
                <span className="text-xs font-mono text-[#5C7089] tabular-nums">
                  {slaData.overdueTickets.length} open
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-[11.5px] text-left">
                  <thead className="bg-[#F4F8FD] border-b border-[#D6E3F2] text-[10.5px] uppercase tracking-wider text-[#5C7089]">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Ticket</th>
                      <th className="px-3 py-2.5 font-semibold">Branch</th>
                      <th className="px-3 py-2.5 font-semibold">Owner</th>
                      <th className="px-3 py-2.5 font-semibold">Priority</th>
                      <th className="px-3 py-2.5 font-semibold">Status</th>
                      <th className="px-3 py-2.5 font-semibold">Target</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Over by</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3EAF2] tabular-nums">
                    {slaData.overdueTickets.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-6 text-center text-[#5C7089]">
                          All open tickets are currently within SLA.
                        </td>
                      </tr>
                    ) : (
                      slaData.overdueTickets.map((t) => (
                        <tr key={t.id} className="hover:bg-[#F7FAFE]">
                          <td className="px-4 py-2.5 font-mono font-bold whitespace-nowrap">
                            <Link to={`/staff/tickets/${t.id}`} className="text-[#0B4A99] hover:text-[#0B5ED7] hover:underline">
                              {t.ticket_number}
                            </Link>
                          </td>
                          <td className="px-3 py-2.5 text-[#142A43]">{t.branch_name || '\u2014'}</td>
                          <td className="px-3 py-2.5 text-[#142A43]">{t.assigned_employee || 'Unassigned'}</td>
                          <td className="px-3 py-2.5">
                            <PriorityBadge priority={t.priority} />
                          </td>
                          <td className="px-3 py-2.5">
                            <StatusBadge status={t.status} />
                          </td>
                          <td className="px-3 py-2.5 text-[#5C7089]">
                            {PRIORITY_TARGET_SHORT[t.priority] || formatIST(t.due_at)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold text-[#D83A12] whitespace-nowrap">
                            {formatOverBy(t.due_at)}
                          </td>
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
