import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, RotateCcw, Search } from 'lucide-react';
import { TICKET_PRIORITIES, TICKET_STATUSES } from '@gcs/shared';
import { StaffLayout } from '../../components/Layout';
import { Button, Card, Input, PriorityBadge, Select, StatusBadge } from '../../components/ui';
import { apiFetch, formatIST } from '../../lib/api';

interface TicketRow {
  id: string;
  ticket_number: string;
  created_at: string;
  updated_at: string;
  tracking_number: string | null;
  subject: string;
  priority: string;
  status: string;
  due_at: string | null;
  sla_breached: boolean;
  customer_name: string;
  category_name: string;
  assigned_employee: string | null;
  branch_name: string | null;
}

interface Directory {
  employees: Array<{ id: string; full_name: string }>;
  branches: Array<{ id: string; name: string }>;
  departments: Array<{ id: string; name: string }>;
  categories: Array<{ id: string; name: string }>;
}

export function TicketListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [directory, setDirectory] = useState<Directory | null>(null);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState(searchParams.get('q') || '');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [priority, setPriority] = useState(searchParams.get('priority') || '');
  const [categoryId, setCategoryId] = useState(searchParams.get('categoryId') || '');
  const [branchId, setBranchId] = useState(searchParams.get('branchId') || '');
  const [departmentId, setDepartmentId] = useState(searchParams.get('departmentId') || '');
  const [assignedTo, setAssignedTo] = useState(searchParams.get('assignedTo') || '');
  const [dateFrom, setDateFrom] = useState(searchParams.get('dateFrom') || '');
  const [dateTo, setDateTo] = useState(searchParams.get('dateTo') || '');
  const mine = searchParams.get('mine') === 'true';
  const overdue = searchParams.get('overdue') === 'true';
  const pending = searchParams.get('pending') === 'true';

  useEffect(() => {
    apiFetch<Directory>('/api/staff/directory', { authMode: 'staff' }).then(setDirectory).catch(() => undefined);
  }, []);

  useEffect(() => {
    setStatus(searchParams.get('status') || '');
    setQ(searchParams.get('q') || '');
  }, [searchParams]);

  const loadTickets = async () => {
    setLoading(true);
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (status) qs.set('status', status);
    if (priority) qs.set('priority', priority);
    if (categoryId) qs.set('categoryId', categoryId);
    if (branchId) qs.set('branchId', branchId);
    if (departmentId) qs.set('departmentId', departmentId);
    if (assignedTo) qs.set('assignedTo', assignedTo);
    if (dateFrom) qs.set('dateFrom', dateFrom);
    if (dateTo) qs.set('dateTo', dateTo);
    if (mine) qs.set('mine', 'true');
    if (overdue) qs.set('overdue', 'true');
    if (pending) qs.set('pending', 'true');

    try {
      const res = await apiFetch<{ tickets: TicketRow[] }>(`/api/staff/tickets?${qs.toString()}`, {
        authMode: 'staff',
      });
      setTickets(res.tickets);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTickets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, priority, categoryId, branchId, departmentId, assignedTo, mine, overdue, pending, dateFrom, dateTo]);

  const quickTabs = [
    { label: 'All Tickets', params: '', active: !mine && !overdue && !pending && !status },
    { label: 'My Tickets', params: '?mine=true', active: mine },
    { label: 'Pending', params: '?pending=true', active: pending },
    { label: 'Escalated', params: '?status=ESCALATED', active: status === 'ESCALATED' },
    { label: 'Resolved', params: '?status=RESOLVED', active: status === 'RESOLVED' },
    { label: 'Closed', params: '?status=CLOSED', active: status === 'CLOSED' },
    { label: 'Overdue', params: '?overdue=true', active: overdue },
  ];

  return (
    <StaffLayout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#102C49] font-display tracking-tight">Ticket Queue</h1>
            <p className="text-xs text-[#65758A] mt-0.5 tabular-nums">
              Showing {tickets.length} matching complaint{tickets.length === 1 ? '' : 's'}
            </p>
          </div>
          <div className="flex flex-wrap gap-1 bg-white p-1 rounded-xl border border-[#E3EAF2]">
            {quickTabs.map((t) => (
              <Link
                key={t.label}
                to={`/staff/tickets${t.params}`}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  t.active
                    ? 'bg-[#102C49] text-white'
                    : 'text-[#65758A] hover:bg-[#F5F8FC] hover:text-[#102C49]'
                }`}
              >
                {t.label}
              </Link>
            ))}
          </div>
        </div>

        <Card className="p-4 space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadTickets();
            }}
            className="flex flex-wrap gap-2"
          >
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-[#65758A] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by ticket #, customer name, phone, email, tracking #, or subject..."
                className="pl-10"
              />
            </div>
            <Button type="submit">Search</Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setQ('');
                setStatus('');
                setPriority('');
                setCategoryId('');
                setBranchId('');
                setDepartmentId('');
                setAssignedTo('');
                setDateFrom('');
                setDateTo('');
                setSearchParams({});
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </Button>
          </form>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All Statuses</option>
              {TICKET_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.replaceAll('_', ' ')}
                </option>
              ))}
            </Select>
            <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="">All Priorities</option>
              {TICKET_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">All Categories</option>
              {directory?.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              <option value="">All Branches</option>
              {directory?.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
            <Select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
              <option value="">All Departments</option>
              {directory?.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
            <Select value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
              <option value="">All Assignees</option>
              {directory?.employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name}
                </option>
              ))}
            </Select>
            <div className="flex gap-1">
              <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} title="From date" />
              <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} title="To date" />
            </div>
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F8FC] border-b border-[#E3EAF2] text-[#65758A] font-semibold">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Ticket #</th>
                  <th className="px-4 py-3 whitespace-nowrap">Date Created</th>
                  <th className="px-4 py-3 whitespace-nowrap">Customer &amp; Subject</th>
                  <th className="px-4 py-3 whitespace-nowrap">Tracking #</th>
                  <th className="px-4 py-3 whitespace-nowrap">Category</th>
                  <th className="px-4 py-3 whitespace-nowrap">Priority</th>
                  <th className="px-4 py-3 whitespace-nowrap">Assigned</th>
                  <th className="px-4 py-3 whitespace-nowrap">Branch</th>
                  <th className="px-4 py-3 whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 whitespace-nowrap">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3EAF2]">
                {loading ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-10 text-center text-[#65758A]">
                      Loading tickets...
                    </td>
                  </tr>
                ) : tickets.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-10 text-center text-[#65758A]">
                      No tickets match the selected filters.
                    </td>
                  </tr>
                ) : (
                  tickets.map((t) => (
                    <tr key={t.id} className="hover:bg-[#F5F8FC]/80 transition-colors">
                      <td className="px-4 py-3 font-mono font-bold text-[#102C49] whitespace-nowrap tabular-nums">
                        <Link to={`/staff/tickets/${t.id}`} className="hover:text-[#1675D1] hover:underline">
                          {t.ticket_number}
                        </Link>
                        {t.sla_breached && (
                          <span className="ml-1.5 inline-flex items-center gap-0.5 rounded-md border border-[#F6C4CC] bg-[#FDECEF] px-1.5 py-0.5 text-[10px] font-bold text-[#9E1724]">
                            <AlertTriangle className="w-2.5 h-2.5" /> SLA
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[#65758A] font-mono tabular-nums">
                        {formatIST(t.created_at)}
                      </td>
                      <td className="px-4 py-3 max-w-[240px]">
                        <div className="font-semibold text-[#142A43] truncate">{t.customer_name}</div>
                        <div className="text-[11px] text-[#65758A] truncate">{t.subject}</div>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-[#65758A]">
                        {t.tracking_number || '\u2014'}
                      </td>
                      <td className="px-4 py-3 text-[#142A43] whitespace-nowrap">{t.category_name}</td>
                      <td className="px-4 py-3">
                        <PriorityBadge priority={t.priority} />
                      </td>
                      <td className="px-4 py-3 text-[#142A43] whitespace-nowrap">
                        {t.assigned_employee || <span className="text-[#65758A] italic">Unassigned</span>}
                      </td>
                      <td className="px-4 py-3 text-[#142A43] whitespace-nowrap">
                        {t.branch_name || '\u2014'}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[#65758A] font-mono tabular-nums">
                        {formatIST(t.updated_at)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </StaffLayout>
  );
}
