import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BellRing,
  Calendar,
  CheckCircle2,
  Clock,
  FolderKanban,
  RefreshCw,
  TicketCheck,
  UserCheck,
} from 'lucide-react';
import { GoaSkylineSilhouette } from '../../components/GcsBrandMark';
import { StaffLayout } from '../../components/Layout';
import { Card, PriorityBadge, Select, StatusBadge, cn } from '../../components/ui';
import { apiFetch, formatIST } from '../../lib/api';
import { StaffLiveSync } from '../../lib/realtime';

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
  sla_breached: boolean;
  created_at: string;
  updated_at: string;
}

export function StaffDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [myTickets, setMyTickets] = useState<TicketSummary[]>([]);
  const [allTickets, setAllTickets] = useState<TicketSummary[]>([]);
  const [queueMode, setQueueMode] = useState<'mine' | 'all'>('mine');
  const [timeframe, setTimeframe] = useState<'7d' | '30d' | 'all'>('all');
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

  const visibleTickets = useMemo(() => {
    const source = queueMode === 'mine' && myTickets.length > 0 ? myTickets : allTickets;
    if (timeframe === 'all') return source.slice(0, 8);
    const days = timeframe === '7d' ? 7 : 30;
    const cutoff = Date.now() - days * 86400_000;
    return source.filter((t) => new Date(t.updated_at || t.created_at).getTime() >= cutoff).slice(0, 8);
  }, [queueMode, myTickets, allTickets, timeframe]);

  const kpiCards = data
    ? [
        {
          label: 'Total Tickets',
          value: data.counts.total,
          to: '/staff/tickets',
          icon: FolderKanban,
          iconTone: 'text-[#159B69] bg-[#E9F8F1]',
        },
        {
          label: 'New',
          value: data.counts.new,
          to: '/staff/tickets?status=NEW',
          icon: TicketCheck,
          iconTone: 'text-[#5B2E91] bg-[#F3EEFE]',
        },
        {
          label: 'In Progress',
          value: data.counts.inProgress + data.counts.assigned,
          to: '/staff/tickets?pending=true',
          icon: RefreshCw,
          iconTone: 'text-[#1675D1] bg-[#EAF3FC]',
        },
        {
          label: 'Awaiting Customer',
          value: data.counts.awaitingResponse,
          to: '/staff/tickets?status=AWAITING_CUSTOMER',
          icon: UserCheck,
          iconTone: 'text-[#D99525] bg-[#FEF6E6]',
        },
        {
          label: 'Escalated',
          value: data.counts.escalated,
          to: '/staff/tickets?status=ESCALATED',
          icon: AlertTriangle,
          iconTone: 'text-[#C8202F] bg-[#FDECEF]',
        },
        {
          label: 'Resolved',
          value: data.counts.resolved + data.counts.closed,
          to: '/staff/tickets?status=RESOLVED',
          icon: CheckCircle2,
          iconTone: 'text-[#159B69] bg-[#E9F8F1]',
        },
      ]
    : [];

  // Donut Chart Segments from live counts
  const chartSegments = useMemo(() => {
    if (!data) return [];
    const items = [
      { label: 'New', value: data.counts.new, color: '#1675D1', to: '/staff/tickets?status=NEW' },
      {
        label: 'In Progress',
        value: data.counts.inProgress + data.counts.assigned,
        color: '#22B573',
        to: '/staff/tickets?pending=true',
      },
      {
        label: 'Awaiting Customer',
        value: data.counts.awaitingResponse,
        color: '#F59E0B',
        to: '/staff/tickets?status=AWAITING_CUSTOMER',
      },
      { label: 'Escalated', value: data.counts.escalated, color: '#C8202F', to: '/staff/tickets?status=ESCALATED' },
      { label: 'Resolved', value: data.counts.resolved, color: '#0B1F35', to: '/staff/tickets?status=RESOLVED' },
      { label: 'Closed', value: data.counts.closed, color: '#65758A', to: '/staff/tickets?status=CLOSED' },
    ];
    return items;
  }, [data]);

  const totalCount = data?.counts.total || 0;
  const radius = 50;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;
  const donutArcs = chartSegments.map((seg) => {
    const fraction = totalCount > 0 ? seg.value / totalCount : 0;
    const dashLength = fraction * circumference;
    const arc = {
      ...seg,
      dashArray: `${dashLength} ${Math.max(0, circumference - dashLength)}`,
      dashOffset: -cumulativeOffset,
    };
    cumulativeOffset += dashLength;
    return arc;
  });

  return (
    <StaffLayout>
      <div className="space-y-6">
        {/* Top Row: Dashboard Title + Goa Skyline Accent + Timeframe Selector */}
        <div className="relative flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white/80 backdrop-blur-xs border border-[#DCE8F6] px-6 py-5 shadow-[0_6px_22px_rgba(16,44,73,0.04)] overflow-hidden">
          <div className="relative z-10 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#EAF3FD] border border-[#CFE1FA] text-[#0B66E4] flex items-center justify-center shrink-0">
              <FolderKanban className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-[#0B1F35] font-display tracking-tight">Dashboard</h1>
              <p className="text-sm text-[#65758A] mt-0.5">
                Overview of complaint tickets and your assigned cases
              </p>
            </div>
          </div>

          <GoaSkylineSilhouette className="hidden lg:block pointer-events-none select-none absolute right-56 bottom-0 h-16 w-auto text-[#8EB7E5]/55" />

          <div className="relative z-10 flex items-center gap-2.5">
            <StaffLiveSync onTicketsChanged={() => loadDashboard(false)} />
            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-[#65758A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Select
                aria-label="Filter recent tickets timeframe"
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value as '7d' | '30d' | 'all')}
                className="min-h-[38px] py-1.5 pl-8 pr-7 text-xs font-semibold w-36 rounded-xl border-[#D4E2F2]"
              >
                <option value="all">All Time</option>
                <option value="7d">Last 7 Days</option>
                <option value="30d">Last 30 Days</option>
              </Select>
            </div>
          </div>
        </div>

        {/* 6-Card Single-Row KPI Strip */}
        {loading && !data ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3.5">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <Card key={idx} className="p-4 h-[106px] animate-pulse bg-white" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3.5">
            {kpiCards.map((kpi) => {
              const Icon = kpi.icon;
              return (
                <Link key={kpi.label} to={kpi.to} className="group">
                  <Card className="p-4 h-full transition-all duration-150 group-hover:border-[#1675D1]/60">
                    <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center mb-2.5', kpi.iconTone)}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="text-2xl font-extrabold text-[#102C49] font-display tabular-nums leading-none">
                      {kpi.value}
                    </div>
                    <div className="text-xs font-medium text-[#65758A] mt-1.5 truncate">{kpi.label}</div>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}

        {/* Main 2-Column Workspace: Assigned/Recent Tickets Table + Ticket Status Overview Donut */}
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* Left 8 Cols: My Assigned Tickets / Recent Table */}
          <Card className="lg:col-span-8 overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E3EAF2] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h2 className="font-bold text-sm text-[#102C49] font-display tabular-nums">
                  {queueMode === 'mine' && myTickets.length > 0
                    ? `My Assigned Tickets (${myTickets.length})`
                    : `Recent Complaints (${allTickets.length})`}
                </h2>
                <div className="inline-flex rounded-lg border border-[#E3EAF2] bg-[#F5F8FC] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setQueueMode('mine')}
                    className={cn(
                      'px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer',
                      queueMode === 'mine' ? 'bg-white text-[#102C49] shadow-2xs' : 'text-[#65758A]'
                    )}
                  >
                    My Queue
                  </button>
                  <button
                    type="button"
                    onClick={() => setQueueMode('all')}
                    className={cn(
                      'px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer',
                      queueMode === 'all' ? 'bg-white text-[#102C49] shadow-2xs' : 'text-[#65758A]'
                    )}
                  >
                    All Recent
                  </button>
                </div>
              </div>

              <Link
                to={queueMode === 'mine' ? '/staff/tickets?mine=true' : '/staff/tickets'}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1675D1] hover:text-[#102C49]"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F5F8FC] border-b border-[#E3EAF2] text-[#65758A] font-semibold">
                  <tr>
                    <th className="px-4 py-3 whitespace-nowrap">Ticket No.</th>
                    <th className="px-4 py-3 whitespace-nowrap">Customer</th>
                    <th className="px-4 py-3 whitespace-nowrap">Category</th>
                    <th className="px-4 py-3 whitespace-nowrap">Priority</th>
                    <th className="px-4 py-3 whitespace-nowrap">Status</th>
                    <th className="px-4 py-3 whitespace-nowrap">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3EAF2]">
                  {loading && visibleTickets.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[#65758A]">
                        Loading ticket queue...
                      </td>
                    </tr>
                  ) : visibleTickets.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[#65758A]">
                        No tickets match the selected view.
                      </td>
                    </tr>
                  ) : (
                    visibleTickets.map((t) => (
                      <tr key={t.id} className="hover:bg-[#F5F8FC]/80 transition-colors">
                        <td className="px-4 py-3 font-mono font-bold text-[#102C49] whitespace-nowrap tabular-nums">
                          <Link to={`/staff/tickets/${t.id}`} className="hover:text-[#1675D1] hover:underline">
                            {t.ticket_number}
                          </Link>
                          {t.sla_breached && (
                            <span className="ml-1.5 inline-flex items-center rounded bg-[#FDECEF] px-1 py-0.5 text-[10px] font-bold text-[#9E1724]">
                              SLA
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-medium text-[#142A43] whitespace-nowrap">
                          {t.customer_name}
                        </td>
                        <td className="px-4 py-3 text-[#65758A] whitespace-nowrap">{t.category_name}</td>
                        <td className="px-4 py-3">
                          <PriorityBadge priority={t.priority} />
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={t.status} />
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-[#65758A] whitespace-nowrap">
                          {formatIST(t.updated_at || t.created_at)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Right 4 Cols: Ticket Status Overview Donut + Follow-up Reminders */}
          <div className="lg:col-span-4 space-y-5">
            <Card className="p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#E3EAF2] pb-3">
                <h2 className="font-bold text-sm text-[#102C49] font-display">Ticket Status Overview</h2>
                <span className="text-xs font-mono tabular-nums text-[#65758A]">{totalCount} total</span>
              </div>

              <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-5">
                <div className="relative w-36 h-36 shrink-0">
                  <svg viewBox="0 0 130 130" className="w-full h-full -rotate-90" aria-hidden="true">
                    <circle
                      cx="65"
                      cy="65"
                      r={radius}
                      fill="transparent"
                      stroke="#EAF3FC"
                      strokeWidth="16"
                    />
                    {donutArcs.map((arc) =>
                      arc.value > 0 ? (
                        <circle
                          key={arc.label}
                          cx="65"
                          cy="65"
                          r={radius}
                          fill="transparent"
                          stroke={arc.color}
                          strokeWidth="16"
                          strokeDasharray={arc.dashArray}
                          strokeDashoffset={arc.dashOffset}
                        />
                      ) : null
                    )}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-2xl font-extrabold text-[#102C49] font-display tabular-nums leading-none">
                      {totalCount}
                    </span>
                    <span className="text-[11px] font-medium text-[#65758A] mt-0.5">Tickets</span>
                  </div>
                </div>

                <ul className="flex-1 w-full space-y-1.5 text-xs">
                  {chartSegments.map((seg) => (
                    <li key={seg.label}>
                      <Link
                        to={seg.to}
                        className="flex items-center justify-between gap-2 rounded-md px-2 py-1 hover:bg-[#F5F8FC] transition-colors"
                      >
                        <span className="flex items-center gap-2 text-[#142A43] truncate">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: seg.color }}
                          />
                          <span className="truncate">{seg.label}</span>
                        </span>
                        <span className="font-mono font-bold text-[#102C49] tabular-nums">{seg.value}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </Card>

            <Card className="p-5 space-y-3.5">
              <div className="flex items-center justify-between border-b border-[#E3EAF2] pb-3">
                <div className="flex items-center gap-2 font-bold text-sm text-[#102C49] font-display">
                  <BellRing className="w-4 h-4 text-[#C8202F]" />
                  <span>Follow-up Reminders</span>
                </div>
                <span className="font-mono text-xs font-bold text-[#102C49] tabular-nums">
                  {data?.followups.length ?? 0} due
                </span>
              </div>

              {!data || data.followups.length === 0 ? (
                <div className="rounded-lg bg-[#E9F8F1] border border-[#BCE6D3] p-3.5 text-xs text-[#0E6E4A] flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#159B69] shrink-0" />
                  <span>All investigation follow-ups are up to date.</span>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {data.followups.map((f) => (
                    <Link
                      key={f.investigation_id}
                      to={`/staff/tickets/${f.ticket_id}`}
                      className="block rounded-lg border border-[#E3EAF2] p-3 hover:border-[#1675D1] hover:bg-[#F5F8FC] transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#102C49] tabular-nums">
                          {f.ticket_number}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-mono font-semibold tabular-nums ${
                            f.is_overdue ? 'text-[#C8202F]' : 'text-[#9A630C]'
                          }`}
                        >
                          {f.is_overdue ? <AlertCircle className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          {formatIST(f.next_followup_date)}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-[#142A43] truncate">{f.subject}</div>
                      <div className="text-[11px] text-[#65758A] truncate">{f.action_taken}</div>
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
