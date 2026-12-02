import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BellRing,
  CheckCircle2,
  Clock,
  FolderKanban,
  Inbox,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { StaffLayout } from '../../components/Layout';
import { Card, PriorityBadge, StatusBadge } from '../../components/ui';
import { apiFetch, formatIST } from '../../lib/api';
import { useAuth } from '../../lib/auth';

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

interface RecentTicket {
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
}

export function StaffDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [recentTickets, setRecentTickets] = useState<RecentTicket[]>([]);

  useEffect(() => {
    apiFetch<DashboardData>('/api/staff/dashboard', { authMode: 'staff' }).then(setData).catch(() => undefined);
    apiFetch<{ tickets: RecentTicket[] }>('/api/staff/tickets', { authMode: 'staff' })
      .then((res) => setRecentTickets(res.tickets.slice(0, 8)))
      .catch(() => undefined);
  }, []);

  const primaryKpis = data
    ? [
        {
          label: 'Total Tickets',
          value: data.counts.total,
          to: '/staff/tickets',
          icon: FolderKanban,
          accent: 'from-[#0b2239] to-[#1d4b7a]',
          sub: 'All accessible complaints',
        },
        {
          label: 'New Unassigned',
          value: data.counts.new,
          to: '/staff/tickets?status=NEW',
          icon: Sparkles,
          accent: 'from-blue-600 to-blue-500',
          sub: 'Awaiting triage & assignment',
        },
        {
          label: 'In Progress',
          value: data.counts.inProgress + data.counts.assigned,
          to: '/staff/tickets?pending=true',
          icon: Inbox,
          accent: 'from-amber-500 to-orange-500',
          sub: 'Active investigation queue',
        },
        {
          label: 'SLA Overdue',
          value: data.counts.overdue,
          to: '/staff/tickets?overdue=true',
          icon: ShieldAlert,
          accent: 'from-[#c81e2b] to-rose-600',
          sub: 'Requires immediate action',
          alert: data.counts.overdue > 0,
        },
      ]
    : [];

  const pipelineStages = data
    ? [
        { label: 'New', value: data.counts.new, to: '/staff/tickets?status=NEW', dot: 'bg-blue-500' },
        { label: 'Assigned', value: data.counts.assigned, to: '/staff/tickets?status=ASSIGNED', dot: 'bg-indigo-500' },
        { label: 'In Progress', value: data.counts.inProgress, to: '/staff/tickets?status=IN_PROGRESS', dot: 'bg-amber-500' },
        { label: 'Awaiting Reply', value: data.counts.awaitingResponse, to: '/staff/tickets?status=AWAITING', dot: 'bg-purple-500' },
        { label: 'Escalated', value: data.counts.escalated, to: '/staff/tickets?status=ESCALATED', dot: 'bg-red-600' },
        { label: 'Resolved', value: data.counts.resolved, to: '/staff/tickets?status=RESOLVED', dot: 'bg-emerald-500' },
        { label: 'Closed', value: data.counts.closed, to: '/staff/tickets?status=CLOSED', dot: 'bg-slate-400' },
      ]
    : [];

  return (
    <StaffLayout>
      <div className="space-y-6">
        {/* Welcome Banner */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0b2239] tracking-tight">
              Welcome back, {user?.fullName?.split(' ')[0] || 'Team'}
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Monitor incoming complaints, track SLA deadlines, and resolve customer issues.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/staff/tickets?mine=true"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs transition"
            >
              My Assigned Queue
            </Link>
            <Link
              to="/staff/tickets"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b2239] px-4 py-2 text-xs font-semibold text-white hover:bg-[#153659] shadow-xs transition"
            >
              Open All Tickets
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* 4 Hero KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {primaryKpis.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <Link key={kpi.label} to={kpi.to} className="group">
                <Card
                  className={`p-5 relative overflow-hidden transition-all duration-150 group-hover:-translate-y-0.5 group-hover:shadow-md ${
                    kpi.alert ? 'ring-1 ring-red-200 bg-red-50/30' : ''
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{kpi.label}</div>
                      <div className="text-3xl font-extrabold text-slate-900 mt-2 font-display">{kpi.value}</div>
                      <div className="text-xs text-slate-500 mt-1">{kpi.sub}</div>
                    </div>
                    <div
                      className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${kpi.accent} text-white flex items-center justify-center shadow-sm`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>

        {/* Pipeline Status Strip */}
        <Card className="p-4">
          <div className="flex items-center justify-between mb-3 px-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Ticket Lifecycle Breakdown</h2>
            <span className="text-[11px] text-slate-400">Click any stage to filter queue</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {pipelineStages.map((s) => (
              <Link
                key={s.label}
                to={s.to}
                className="rounded-xl border border-slate-200/80 bg-slate-50/60 hover:bg-white hover:border-[#0b2239]/30 hover:shadow-xs px-3.5 py-3 transition flex flex-col justify-between"
              >
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <span className={`w-2 h-2 rounded-full ${s.dot}`} />
                  <span>{s.label}</span>
                </div>
                <div className="text-xl font-bold text-[#0b2239] mt-1 font-display">{s.value}</div>
              </Link>
            ))}
          </div>
        </Card>

        {/* Bottom 2-Column Workspace: Recent Tickets + Follow-ups */}
        <div className="grid lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="font-bold text-sm text-[#0b2239]">Recent Complaints</h2>
                <p className="text-xs text-slate-500">Latest tickets requiring attention or tracking</p>
              </div>
              <Link to="/staff/tickets" className="text-xs font-semibold text-[#c81e2b] hover:underline">
                View all &rarr;
              </Link>
            </div>
            <div className="divide-y divide-slate-100">
              {recentTickets.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">No tickets found in your scope.</div>
              ) : (
                recentTickets.map((t) => (
                  <Link
                    key={t.id}
                    to={`/staff/tickets/${t.id}`}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/80 transition"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-[#0b2239]">{t.ticket_number}</span>
                        <PriorityBadge priority={t.priority} />
                        <StatusBadge status={t.status} />
                        {t.sla_breached && (
                          <span className="inline-flex items-center gap-1 rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                            <AlertTriangle className="w-3 h-3" /> SLA
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-semibold text-slate-800 truncate">{t.subject}</div>
                      <div className="text-xs text-slate-500">
                        {t.customer_name} &bull; {t.category_name} &bull; {t.branch_name || 'Unassigned Branch'}
                      </div>
                    </div>
                    <div className="text-right text-[11px] text-slate-400 shrink-0">
                      {formatIST(t.created_at)}
                    </div>
                  </Link>
                ))
              )}
            </div>
          </Card>

          <Card className="p-5 space-y-4 h-fit">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 font-bold text-sm text-[#0b2239]">
                <BellRing className="w-4 h-4 text-[#c81e2b]" />
                <span>Follow-up Reminders</span>
              </div>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                {data?.followups.length ?? 0}
              </span>
            </div>

            {!data || data.followups.length === 0 ? (
              <div className="rounded-xl bg-emerald-50/60 border border-emerald-200/70 p-4 text-xs text-emerald-800 flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>All investigation follow-ups are up to date.</span>
              </div>
            ) : (
              <div className="space-y-2.5">
                {data.followups.map((f) => (
                  <Link
                    key={f.investigation_id}
                    to={`/staff/tickets/${f.ticket_id}`}
                    className="block rounded-xl border border-slate-200/80 p-3 hover:border-[#0b2239]/30 hover:bg-slate-50 transition space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#0b2239]">{f.ticket_number}</span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                          f.is_overdue ? 'text-red-600' : 'text-amber-700'
                        }`}
                      >
                        {f.is_overdue ? <AlertCircle className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                        {formatIST(f.next_followup_date)}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-slate-800 truncate">{f.subject}</div>
                    <div className="text-[11px] text-slate-500 truncate">{f.action_taken}</div>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </StaffLayout>
  );
}
