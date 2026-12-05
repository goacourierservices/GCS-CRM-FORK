import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, RotateCcw, Search, Trash2 } from 'lucide-react';
import { TICKET_PRIORITIES, TICKET_STATUSES } from '@gcs/shared';
import { StaffLayout } from '../../components/Layout';
import { Button, Card, Input, PriorityBadge, Select, StatusBadge } from '../../components/ui';
import { apiFetch, formatIST } from '../../lib/api';
import { useAuth } from '../../lib/auth';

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
  const { hasPerm } = useAuth();
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [directory, setDirectory] = useState<Directory | null>(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(() => {
    const deleted = searchParams.get('deleted');
    if (!deleted) return null;
    const pdfSent = searchParams.get('pdfSent') === '1';
    return {
      type: 'ok',
      text: pdfSent
        ? `Ticket ${deleted} deleted and official closure summary PDF sent to customer.`
        : `Ticket ${deleted} deleted.`,
    };
  });
  const [confirmTarget, setConfirmTarget] = useState<TicketRow | null>(null);
  const [deleting, setDeleting] = useState(false);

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
    { label: 'All tickets', params: '', active: !mine && !overdue && !pending && !status },
    { label: 'My tickets', params: '?mine=true', active: mine },
    { label: 'Pending', params: '?pending=true', active: pending },
    { label: 'Escalated', params: '?status=ESCALATED', active: status === 'ESCALATED' },
    { label: 'Resolved', params: '?status=RESOLVED', active: status === 'RESOLVED' },
    { label: 'Closed', params: '?status=CLOSED', active: status === 'CLOSED' },
    { label: 'Overdue', params: '?overdue=true', active: overdue },
  ];

  return (
    <StaffLayout>
      <div className="space-y-3.5 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h1 className="text-xl font-extrabold text-[#0B4A99] font-display tracking-tight">Ticket queue</h1>
            <p className="text-[11.5px] text-[#5C7089] tabular-nums">
              Showing {tickets.length} matching complaint{tickets.length === 1 ? '' : 's'}
            </p>
          </div>
          <div className="flex flex-wrap gap-1 bg-white p-1 rounded-lg border border-[#C8DAEE] max-w-full">
            {quickTabs.map((t) => (
              <Link
                key={t.label}
                to={`/staff/tickets${t.params}`}
                className={`rounded-md px-2.5 py-1 text-[11.5px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  t.active
                    ? 'bg-[#0B4A99] text-white'
                    : 'text-[#5C7089] hover:bg-[#F4F8FD] hover:text-[#0B4A99]'
                }`}
              >
                {t.label}
              </Link>
            ))}
          </div>
        </div>

        {banner && (
          <div
            className={`rounded-lg border px-3.5 py-2.5 text-xs sm:text-[13px] ${
              banner.type === 'ok'
                ? 'bg-[#E9F8F1] border-[#BCE6D3] text-[#0E6E4A]'
                : 'bg-[#FEF1EC] border-[#F4C4B2] text-[#9E1724]'
            }`}
          >
            {banner.text}
          </div>
        )}

        {confirmTarget && (
          <Card className="p-3.5 border-2 border-[#F4C4B2] bg-[#FEF1EC]/70 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#6B1D26]">
              <strong className="text-[#9E1724]">Delete resolved ticket {confirmTarget.ticket_number}?</strong>{' '}
              The official closure summary PDF will be emailed to the customer before removal.
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="danger"
                className="rounded-full"
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true);
                  try {
                    const res = await apiFetch<{ deletedTicketNumber: string; closurePdfSent: boolean }>(
                      `/api/staff/tickets/${confirmTarget.id}?sendClosurePdf=true`,
                      { method: 'DELETE', authMode: 'staff' }
                    );
                    setBanner({
                      type: 'ok',
                      text: res.closurePdfSent
                        ? `Ticket ${res.deletedTicketNumber} deleted and closure PDF sent to customer.`
                        : `Ticket ${res.deletedTicketNumber} deleted.`,
                    });
                    setConfirmTarget(null);
                    await loadTickets();
                  } catch (e) {
                    setBanner({ type: 'err', text: e instanceof Error ? e.message : 'Unable to delete ticket.' });
                  } finally {
                    setDeleting(false);
                  }
                }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deleting ? 'Deleting...' : 'Confirm delete'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-full"
                disabled={deleting}
                onClick={() => setConfirmTarget(null)}
              >
                Cancel
              </Button>
            </div>
          </Card>
        )}

        <Card className="p-3.5 space-y-2.5 overflow-hidden">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadTickets();
            }}
            className="flex flex-wrap gap-2 items-center"
          >
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#5C7089] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search by ticket #, customer name, phone, email, tracking #, or subject..."
                className="pl-8.5"
              />
            </div>
            <Button type="submit" size="md">
              Search
            </Button>
            <Button
              type="button"
              size="md"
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

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2">
            <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
              <option value="">All statuses</option>
              {TICKET_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.replaceAll('_', ' ')}
                </option>
              ))}
            </Select>
            <Select value={priority} onChange={(e) => setPriority(e.target.value)} aria-label="Filter by priority">
              <option value="">All priorities</option>
              {TICKET_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label="Filter by category">
              <option value="">All categories</option>
              {directory?.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label="Filter by branch">
              <option value="">All branches</option>
              {directory?.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
            <Select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              aria-label="Filter by department"
            >
              <option value="">All departments</option>
              {directory?.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
            <Select value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} aria-label="Filter by assignee">
              <option value="">All assignees</option>
              {directory?.employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name}
                </option>
              ))}
            </Select>
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-semibold text-[#5C7089] shrink-0">From</span>
              <Input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                title="From date"
                aria-label="From date"
                className="min-w-0 flex-1 text-xs px-2"
              />
            </div>
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-semibold text-[#5C7089] shrink-0">To</span>
              <Input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                title="To date"
                aria-label="To date"
                className="min-w-0 flex-1 text-xs px-2"
              />
            </div>
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11.5px]">
              <thead className="bg-[#F4F8FD] border-b border-[#D6E3F2] text-[#5C7089] font-semibold">
                <tr>
                  <th className="px-3 py-2.5 whitespace-nowrap">Ticket #</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap">Customer &amp; subject</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap">Tracking #</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap">Category</th>
                  <th className="px-2 py-2.5 whitespace-nowrap">Priority</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap">Assigned / Branch</th>
                  <th className="px-2 py-2.5 whitespace-nowrap">Status</th>
                  <th className="px-2.5 py-2.5 whitespace-nowrap">Created / Updated</th>
                  {hasPerm('ticket:resolve') && <th className="px-3 py-2.5 whitespace-nowrap text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3EAF2]">
                {loading ? (
                  <tr>
                    <td colSpan={hasPerm('ticket:resolve') ? 9 : 8} className="px-4 py-8 text-center text-[#5C7089]">
                      Loading tickets...
                    </td>
                  </tr>
                ) : tickets.length === 0 ? (
                  <tr>
                    <td colSpan={hasPerm('ticket:resolve') ? 9 : 8} className="px-4 py-8 text-center text-[#5C7089]">
                      No tickets match the selected filters.
                    </td>
                  </tr>
                ) : (
                  tickets.map((t) => (
                    <tr key={t.id} className="hover:bg-[#F7FAFE] transition-colors">
                      <td className="px-3 py-2 font-mono font-bold text-[#0B4A99] whitespace-nowrap tabular-nums">
                        <Link to={`/staff/tickets/${t.id}`} className="hover:text-[#0B5ED7] hover:underline block">
                          {t.ticket_number}
                        </Link>
                        {t.sla_breached && (
                          <span className="mt-0.5 inline-flex items-center gap-0.5 rounded border border-[#F4C4B2] bg-[#FEF1EC] px-1 py-0.5 text-[9.5px] font-bold text-[#D83A12]">
                            <AlertTriangle className="w-2.5 h-2.5" /> SLA
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 py-2 max-w-[200px]">
                        <div className="font-semibold text-[#142A43] truncate">{t.customer_name}</div>
                        <div className="text-[11px] text-[#5C7089] truncate">{t.subject}</div>
                      </td>
                      <td className="px-2.5 py-2 font-mono tabular-nums text-[#5C7089] whitespace-nowrap">
                        {t.tracking_number || '\u2014'}
                      </td>
                      <td className="px-2.5 py-2 text-[#142A43] max-w-[135px] truncate" title={t.category_name}>
                        {t.category_name}
                      </td>
                      <td className="px-2 py-2">
                        <PriorityBadge priority={t.priority} />
                      </td>
                      <td className="px-2.5 py-2 max-w-[140px]">
                        <div className="text-[#142A43] font-medium truncate">
                          {t.assigned_employee || <span className="text-[#5C7089] italic font-normal">Unassigned</span>}
                        </div>
                        <div className="text-[10.5px] text-[#5C7089] truncate">{t.branch_name || '\u2014'}</div>
                      </td>
                      <td className="px-2 py-2">
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="px-2.5 py-2 whitespace-nowrap font-mono tabular-nums">
                        <div className="text-[11px] text-[#142A43]">{formatIST(t.created_at)}</div>
                        <div className="text-[10px] text-[#5C7089]">Upd {formatIST(t.updated_at)}</div>
                      </td>
                      {hasPerm('ticket:resolve') && (
                        <td className="px-3 py-2 whitespace-nowrap text-right">
                          {t.status === 'RESOLVED' || t.status === 'CLOSED' ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="danger"
                              className="rounded-lg px-2"
                              title="Delete resolved ticket"
                              onClick={() => setConfirmTarget(t)}
                            >
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          ) : (
                            <span className="text-[#94A3B8]">&mdash;</span>
                          )}
                        </td>
                      )}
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
