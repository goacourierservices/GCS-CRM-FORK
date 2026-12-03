import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, AlertTriangle, ArrowRight, CheckCircle2, Clock, Search } from 'lucide-react';
import { StaffLayout } from '../../components/Layout';
import { Card, PriorityBadge, Select, StatusBadge, cn } from '../../components/ui';
import { apiFetch, formatIST } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { StaffLiveSync } from '../../lib/realtime';
import supportCoastlineImg from '../../assets/images/gcs_support_coastline.jpg';

interface DashboardData {
  counts: {
    total: number;
    new: number;
    assigned: number;
    inProgress: number;
    awaitingResponse: number;
    escalated: number;
    resolved: number;
    closed: number;
    overdue: number;
  };
  followups: Array<{
    investigation_id: string;
    ticket_id: string;
    ticket_number: string;
    subject: string;
    next_followup_date: string;
    action_taken: string;
    is_overdue: boolean;
  }>;
}

interface TicketSummary {
  id: string;
  ticket_number: string;
  subject: string;
  customer_name: string;
  category_name: string;
  branch_name: string | null;
  priority: string;
  status: string;
  due_at: string | null;
  sla_breached: boolean;
  created_at: string;
  updated_at: string;
}

function getGreetingPrefix() {
  const hourStr = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    hour12: false,
  }).format(new Date());
  const hour = Number(hourStr);
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatCurrentISTHeader() {
  const formatted = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date());
  return `${formatted} IST`;
}

function formatTicketSlaText(ticket: TicketSummary): { label: string; tone: 'ok' | 'warn' | 'breach' | 'muted' } {
  if (ticket.status === 'RESOLVED' || ticket.status === 'CLOSED') {
    return { label: 'Closed', tone: 'muted' };
  }
  if (ticket.status === 'AWAITING_CUSTOMER' || ticket.status === 'AWAITING_PARTNER') {
    return { label: 'Paused', tone: 'muted' };
  }
  if (!ticket.due_at) {
    return { label: ticket.sla_breached ? 'Overdue' : 'On track', tone: ticket.sla_breached ? 'breach' : 'ok' };
  }
  const diffMin = Math.round((new Date(ticket.due_at).getTime() - Date.now()) / 60_000);
  if (diffMin < 0 || ticket.sla_breached) {
    const abs = Math.abs(diffMin);
    const hrs = Math.floor(abs / 60);
    const mins = abs % 60;
    return { label: hrs > 0 ? `Overdue ${hrs}h` : `Overdue ${mins}m`, tone: 'breach' };
  }
  if (diffMin <= 60) {
    return { label: `Due in ${diffMin}m`, tone: 'breach' };
  }
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return { label: `${hrs}h ${mins}m left`, tone: hrs < 2 ? 'warn' : 'ok' };
}

export function StaffDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData | null>(null);
  const [myTickets, setMyTickets] = useState<TicketSummary[]>([]);
  const [allTickets, setAllTickets] = useState<TicketSummary[]>([]);
  const [queueMode, setQueueMode] = useState<'mine' | 'branch' | 'all'>('mine');
  const [timeframe, setTimeframe] = useState<'7d' | '30d' | 'all'>('30d');
  const [searchQ, setSearchQ] = useState('');
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback((showLoader = false) => {
    if (showLoader) setLoading(true);
    Promise.all([
      apiFetch<DashboardData>('/api/staff/dashboard', { authMode: 'staff' }).then(setData).catch(() => undefined),
      apiFetch<{ tickets: TicketSummary[] }>('/api/staff/tickets?mine=true', { authMode: 'staff' })
        .then((res) => setMyTickets(res.tickets))
        .catch(() => undefined),
      apiFetch<{ tickets: TicketSummary[] }>('/api/staff/tickets', { authMode: 'staff' })
        .then((res) => setAllTickets(res.tickets))
        .catch(() => undefined),
    ]).finally(() => {
      if (showLoader) setLoading(false);
    });
  }, []);

  useEffect(() => {
    loadDashboard(true);
  }, [loadDashboard]);

  const branchTickets = useMemo(() => {
    if (!user?.branchName) return allTickets;
    return allTickets.filter((t) => t.branch_name === user.branchName);
  }, [allTickets, user?.branchName]);

  const visibleTickets = useMemo(() => {
    const source =
      queueMode === 'mine' ? (myTickets.length > 0 ? myTickets : allTickets) : queueMode === 'branch' ? branchTickets : allTickets;
    const filtered =
      timeframe === 'all'
        ? source
        : source.filter((t) => {
            const days = timeframe === '7d' ? 7 : 30;
            return new Date(t.updated_at || t.created_at).getTime() >= Date.now() - days * 86400_000;
          });
    return filtered.slice(0, 6);
  }, [queueMode, myTickets, branchTickets, allTickets, timeframe]);

  const openCount = data
    ? Math.max(0, data.counts.total - data.counts.resolved - data.counts.closed)
    : 0;

  const statusBreakdown = useMemo(() => {
    if (!data) return [];
    const maxVal = Math.max(
      1,
      data.counts.inProgress,
      data.counts.assigned,
      data.counts.awaitingResponse,
      data.counts.escalated,
      data.counts.new
    );
    return [
      { label: 'In progress', value: data.counts.inProgress, color: 'bg-[#0B4A99]', max: maxVal },
      { label: 'Assigned', value: data.counts.assigned, color: 'bg-[#0B5ED7]', max: maxVal },
      { label: 'Awaiting reply', value: data.counts.awaitingResponse, color: 'bg-[#2C7BE5]', max: maxVal },
      { label: 'New', value: data.counts.new, color: 'bg-[#689FD8]', max: maxVal },
      { label: 'Escalated', value: data.counts.escalated, color: 'bg-[#D83A12]', max: maxVal },
    ];
  }, [data]);

  const firstName = (user?.fullName || 'Team').split(/\s+/)[0];
  const overdueFollowups = data?.followups.filter((f) => f.is_overdue).length ?? 0;
  const showSlaAlert = (data?.counts.overdue ?? 0) > 0 || overdueFollowups > 0;

  const handleHeaderSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/staff/tickets${searchQ.trim() ? `?q=${encodeURIComponent(searchQ.trim())}` : ''}`);
  };

  return (
    <StaffLayout hideTopBar>
      <div className="space-y-5">
        {/* Coastal Navy Hero Header (Page 7) */}
        <section className="relative overflow-hidden rounded-2xl bg-[#072E66] text-white p-5 sm:p-7 shadow-[0_12px_30px_rgba(7,46,102,0.16)]">
          <div className="absolute inset-0 pointer-events-none select-none">
            <img
              src={supportCoastlineImg}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center opacity-45"
            />
            <div
              className="absolute inset-0 bg-gradient-to-r from-[#072E66] via-[#093D82]/90 via-55% to-[#072E66]/45"
              aria-hidden="true"
            />
          </div>

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-3 text-xs text-sky-200 font-medium">
                <span className="tabular-nums">{formatCurrentISTHeader()}</span>
                <StaffLiveSync onTicketsChanged={() => loadDashboard(false)} />
              </div>
              <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight">
                {getGreetingPrefix()}, {firstName}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <form onSubmit={handleHeaderSearch} className="relative flex-1 sm:flex-none">
                <Search className="w-4 h-4 text-[#5C7089] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder="Search ticket, name, tracking no."
                  className="h-10 w-full sm:w-64 rounded-full bg-white pl-10 pr-4 text-xs text-[#142A43] placeholder:text-[#5C7089]/80 focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]"
                />
              </form>
              <Select
                aria-label="Filter dashboard timeframe"
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value as '7d' | '30d' | 'all')}
                className="min-h-[40px] h-10 w-36 rounded-full border-transparent bg-white text-xs font-semibold text-[#0B4A99]"
              >
                <option value="7d">Last 7 days</option>
                <option value="30d">Last 30 days</option>
                <option value="all">All time</option>
              </Select>
            </div>
          </div>
        </section>

        {/* Conditional Overdue / SLA Warning Strip */}
        {showSlaAlert && data && (
          <div className="rounded-2xl border border-[#F4B69F] bg-[#FEF3EE] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#D83A12] shrink-0 mt-0.5" />
              <div>
                <div className="text-xs sm:text-sm font-bold text-[#9E2A0E]">
                  {data.counts.overdue > 0
                    ? `${data.counts.overdue} ticket${data.counts.overdue === 1 ? '' : 's'} breached or overdue on SLA`
                    : `${overdueFollowups} investigation follow-up${overdueFollowups === 1 ? '' : 's'} overdue`}
                </div>
                <div className="text-xs text-[#7C3A26]">
                  Immediate review recommended to restore SLA compliance.
                </div>
              </div>
            </div>
            <Link
              to="/staff/tickets?overdue=true"
              className="inline-flex items-center gap-1 text-xs font-bold text-[#D83A12] hover:underline whitespace-nowrap shrink-0"
            >
              <span>Review now</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        {/* 5-Card KPI Strip (Page 7) */}
        {loading && !data ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {[0, 1, 2, 3, 4].map((idx) => (
              <Card key={idx} className="p-5 h-[106px] animate-pulse bg-white" />
            ))}
          </div>
        ) : (
          data && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
              <Link to="/staff/tickets?pending=true" className="group">
                <Card className="p-5 h-full transition-colors group-hover:border-[#0B5ED7]">
                  <div className="text-xs font-semibold text-[#5C7089]">Open tickets</div>
                  <div className="text-3xl font-extrabold text-[#0B4A99] font-display tabular-nums mt-2">
                    {openCount}
                  </div>
                </Card>
              </Link>

              <Link to="/staff/tickets?status=NEW" className="group">
                <Card className="p-5 h-full transition-colors group-hover:border-[#0B5ED7]">
                  <div className="text-xs font-semibold text-[#5C7089]">New</div>
                  <div className="text-3xl font-extrabold text-[#0B4A99] font-display tabular-nums mt-2">
                    {data.counts.new}
                  </div>
                </Card>
              </Link>

              <Link to="/staff/tickets?status=AWAITING" className="group">
                <Card className="p-5 h-full transition-colors group-hover:border-[#0B5ED7]">
                  <div className="text-xs font-semibold text-[#5C7089]">Awaiting action</div>
                  <div className="text-3xl font-extrabold text-[#0B4A99] font-display tabular-nums mt-2">
                    {data.counts.awaitingResponse + data.counts.assigned}
                  </div>
                </Card>
              </Link>

              <Link to="/staff/tickets?overdue=true" className="group">
                <div className="rounded-2xl bg-[#D83A12] text-white p-5 h-full shadow-[0_8px_20px_rgba(216,58,18,0.25)] transition-transform group-hover:-translate-y-px">
                  <div className="text-xs font-semibold text-white/90">Overdue (SLA)</div>
                  <div className="text-3xl font-extrabold font-display tabular-nums mt-2">{data.counts.overdue}</div>
                </div>
              </Link>

              <Link to="/staff/tickets?status=RESOLVED" className="group col-span-2 sm:col-span-1">
                <Card className="p-5 h-full transition-colors group-hover:border-[#0B5ED7]">
                  <div className="text-xs font-semibold text-[#5C7089]">Resolved &amp; closed</div>
                  <div className="text-3xl font-extrabold text-[#0B4A99] font-display tabular-nums mt-2">
                    {data.counts.resolved + data.counts.closed}
                  </div>
                </Card>
              </Link>
            </div>
          )
        )}

        {/* Main 8/4 Grid: Needs Your Attention + Open by Status */}
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Left 8 Cols: Needs your attention */}
          <Card className="lg:col-span-8 overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E3EAF2] flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display font-bold text-base text-[#0B4A99]">Needs your attention</h2>

              <div className="inline-flex rounded-full border border-[#C8DAEE] bg-[#F4F8FD] p-0.5 text-xs">
                {[
                  { id: 'mine', label: 'Mine' },
                  { id: 'branch', label: 'Branch' },
                  { id: 'all', label: 'All' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setQueueMode(opt.id as 'mine' | 'branch' | 'all')}
                    className={cn(
                      'px-3.5 py-1 rounded-full font-semibold transition-colors cursor-pointer',
                      queueMode === opt.id
                        ? 'bg-[#0B4A99] text-white'
                        : 'text-[#5C7089] hover:text-[#0B4A99]'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E3EAF2] text-[11px] uppercase tracking-wider text-[#5C7089]">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Ticket</th>
                    <th className="px-4 py-3 font-semibold">Customer</th>
                    <th className="px-4 py-3 font-semibold">Priority</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-5 py-3 font-semibold text-right">SLA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3EAF2]">
                  {loading && visibleTickets.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-[#5C7089]">
                        Loading ticket queue...
                      </td>
                    </tr>
                  ) : visibleTickets.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-[#5C7089]">
                        No tickets match the selected view.
                      </td>
                    </tr>
                  ) : (
                    visibleTickets.map((t) => {
                      const sla = formatTicketSlaText(t);
                      return (
                        <tr key={t.id} className="hover:bg-[#F7FAFE] transition-colors">
                          <td className="px-5 py-3.5 max-w-[230px]">
                            <Link
                              to={`/staff/tickets/${t.id}`}
                              className="font-mono font-bold text-[#0B4A99] hover:text-[#0B5ED7] hover:underline block tabular-nums"
                            >
                              {t.ticket_number}
                            </Link>
                            <div className="text-[11px] text-[#5C7089] truncate mt-0.5">{t.subject}</div>
                          </td>
                          <td className="px-4 py-3.5 font-medium text-[#142A43] whitespace-nowrap">
                            {t.customer_name}
                          </td>
                          <td className="px-4 py-3.5">
                            <PriorityBadge priority={t.priority} />
                          </td>
                          <td className="px-4 py-3.5">
                            <StatusBadge status={t.status} />
                          </td>
                          <td className="px-5 py-3.5 text-right font-mono font-semibold whitespace-nowrap tabular-nums">
                            <span
                              className={cn(
                                sla.tone === 'breach'
                                  ? 'text-[#D83A12]'
                                  : sla.tone === 'warn'
                                    ? 'text-[#B93815]'
                                    : sla.tone === 'ok'
                                      ? 'text-[#159B69]'
                                      : 'text-[#5C7089]'
                              )}
                            >
                              {sla.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-5 py-3.5 border-t border-[#E3EAF2] bg-[#FAFBFD]">
              <Link
                to={queueMode === 'mine' ? '/staff/tickets?mine=true' : '/staff/tickets'}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B4A99] hover:text-[#0B5ED7]"
              >
                <span>View all {openCount} open tickets</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </Card>

          {/* Right 4 Cols: Open by status + Follow-up reminders */}
          <div className="lg:col-span-4 space-y-5">
            <Card className="p-5 space-y-4">
              <h2 className="font-display font-bold text-base text-[#0B4A99]">Open by status</h2>
              <div className="space-y-3.5">
                {statusBreakdown.map((row) => {
                  const pct = row.max > 0 ? Math.round((row.value / row.max) * 100) : 0;
                  return (
                    <div key={row.label} className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#142A43]">{row.label}</span>
                        <span
                          className={cn(
                            'font-mono font-bold tabular-nums',
                            row.label === 'Escalated' && row.value > 0 ? 'text-[#D83A12]' : 'text-[#0B4A99]'
                          )}
                        >
                          {row.value}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#E6EEF8] overflow-hidden">
                        <div
                          className={cn('h-full rounded-full transition-all', row.color)}
                          style={{ width: `${row.value > 0 ? Math.max(8, pct) : 0}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#E3EAF2] pb-2.5">
                <h2 className="font-display font-bold text-sm text-[#0B4A99]">Follow-up reminders</h2>
                <span className="font-mono text-xs font-bold text-[#5C7089] tabular-nums">
                  {data?.followups.length ?? 0} due
                </span>
              </div>

              {!data || data.followups.length === 0 ? (
                <div className="rounded-xl bg-[#E9F8F1] border border-[#BCE6D3] p-3 text-xs text-[#0E6E4A] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#159B69] shrink-0" />
                  <span>All investigation follow-ups are up to date.</span>
                </div>
              ) : (
                <div className="space-y-2">
                  {data.followups.slice(0, 4).map((f) => (
                    <Link
                      key={f.investigation_id}
                      to={`/staff/tickets/${f.ticket_id}`}
                      className="block rounded-xl border border-[#D6E3F2] p-3 hover:border-[#0B5ED7] hover:bg-[#F7FAFE] transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#0B4A99] tabular-nums">
                          {f.ticket_number}
                        </span>
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 text-[11px] font-mono font-semibold tabular-nums',
                            f.is_overdue ? 'text-[#D83A12]' : 'text-[#9A630C]'
                          )}
                        >
                          {f.is_overdue ? <AlertCircle className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          {formatIST(f.next_followup_date)}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-[#142A43] truncate">{f.subject}</div>
                    </Link>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      </div>
    </StaffLayout>
  );
}
