import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  Filter,
  Hash,
  KeyRound,
  Layers,
  Lock,
  Mail,
  Pencil,
  Phone,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  Store,
  Trash2,
  User,
  UserPlus,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { StaffLayout } from '../../components/Layout';
import { Button, Card, Input, Select, Textarea, cn } from '../../components/ui';
import { apiFetch, formatIST } from '../../lib/api';
import { useAuth } from '../../lib/auth';

const AVATAR_TONES = [
  'bg-[#0B4A99] text-white',
  'bg-[#159B69] text-white',
  'bg-[#072E66] text-white',
  'bg-[#D83A12] text-white',
  'bg-[#0B5ED7] text-white',
];

function getInitials(name: string | null | undefined): string {
  return (name || 'GC')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

interface AdminConfigPayload {
  branches: Array<{ id: string; code: string; name: string; city: string | null; is_active: boolean }>;
  departments: Array<{ id: string; code: string; name: string; is_active: boolean }>;
  categories: Array<{ id: string; name: string; is_active: boolean }>;
  subcategories: Array<{ id: string; category_id: string; name: string }>;
  partners: Array<{ id: string; name: string }>;
  slaPolicies: Array<{
    priority: string;
    first_response_minutes: number;
    investigation_review_minutes: number;
    reminder_before_minutes: number;
    auto_escalate_after_breach_minutes: number;
  }>;
  holidays: Array<{ id: string; holiday_date: string; name: string }>;
  emailTemplates: Array<{ key: string; name: string; subject_template: string; body_template: string }>;
  settings: Array<{ key: string; value: Record<string, unknown>; description: string | null }>;
  ticketSequence?: {
    year: number;
    prefix: string;
    lastSeq: number;
    startSequence: number;
    nextSeq: number;
    nextTicketPreview: string;
    maxExistingSeq: number;
  };
}

interface AdminTicketRow {
  id: string;
  ticket_number: string;
  subject: string;
  status: string;
  priority: string;
  created_at: string;
  customer_name: string;
  customer_email: string;
  assigned_to_name: string | null;
}

interface EditUserForm {
  id: string;
  employeeId: string;
  fullName: string;
  email: string;
  phone: string;
  designation: string;
  branchId: string;
  departmentId: string;
  accountStatus: 'ACTIVE' | 'DEACTIVATED';
  newPassword: string;
}

export function AdminPage() {
  const { user: currentUser, refresh: refreshAuth } = useAuth();
  const [tab, setTab] = useState<'users' | 'data' | 'org' | 'sla' | 'emails' | 'audit'>('users');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [users, setUsers] = useState<Array<Record<string, string | null>>>([]);
  const [cfg, setCfg] = useState<AdminConfigPayload | null>(null);
  const [adminTickets, setAdminTickets] = useState<AdminTicketRow[]>([]);
  const [notifications, setNotifications] = useState<Array<Record<string, string | number | null>>>([]);
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([]);

  // New user form
  const [newEmpId, setNewEmpId] = useState('');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newDesignation, setNewDesignation] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [newBranchId, setNewBranchId] = useState('');
  const [newDeptId, setNewDeptId] = useState('');

  // Edit user form
  const [editUser, setEditUser] = useState<EditUserForm | null>(null);
  const [showEditPwd, setShowEditPwd] = useState(false);
  const [editScrollTick, setEditScrollTick] = useState(0);
  const editFormRef = useRef<HTMLDivElement | null>(null);

  // Employee list filters
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<'ALL' | 'ACTIVE' | 'DEACTIVATED'>('ALL');

  // Dummy data cleanup controls
  const [keepOneTicket, setKeepOneTicket] = useState(true);
  const [keepTicketId, setKeepTicketId] = useState('');
  const [removeDemoStaff, setRemoveDemoStaff] = useState(false);

  // Quick org inputs
  const [branchCode, setBranchCode] = useState('');
  const [branchName, setBranchName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptName, setDeptName] = useState('');
  const [catName, setCatName] = useState('');
  const [holidayDate, setHolidayDate] = useState('');
  const [holidayName, setHolidayName] = useState('');

  // Ticket start sequence settings
  const [seqPrefix, setSeqPrefix] = useState('GCS');
  const [seqYear, setSeqYear] = useState(String(new Date().getFullYear()));
  const [seqNext, setSeqNext] = useState('1');
  const [seqApplyFuture, setSeqApplyFuture] = useState(false);

  const load = async () => {
    const [uRes, cRes, tRes, nRes, aRes] = await Promise.all([
      apiFetch<{ users: Array<Record<string, string | null>> }>('/api/admin/users', { authMode: 'staff' }).catch(() => ({
        users: [],
      })),
      apiFetch<AdminConfigPayload>('/api/admin/config', { authMode: 'staff' }).catch(() => null),
      apiFetch<{ tickets: AdminTicketRow[] }>('/api/admin/tickets', { authMode: 'staff' }).catch(() => ({
        tickets: [],
      })),
      apiFetch<{ notifications: Array<Record<string, string | number | null>> }>('/api/admin/notifications', {
        authMode: 'staff',
      }).catch(() => ({ notifications: [] })),
      apiFetch<{ logs: Array<Record<string, unknown>> }>('/api/admin/audit-logs', { authMode: 'staff' }).catch(() => ({
        logs: [],
      })),
    ]);
    setUsers(uRes.users);
    setCfg(cRes);
    if (cRes?.ticketSequence) {
      setSeqPrefix(cRes.ticketSequence.prefix);
      setSeqYear(String(cRes.ticketSequence.year));
      setSeqNext(String(cRes.ticketSequence.nextSeq));
      setSeqApplyFuture(cRes.ticketSequence.startSequence > 1);
    }
    setAdminTickets(tRes.tickets);
    if (tRes.tickets.length && !tRes.tickets.some((t) => t.id === keepTicketId)) {
      setKeepTicketId(tRes.tickets[tRes.tickets.length - 1].id);
    }
    setNotifications(nRes.notifications);
    setAuditLogs(aRes.logs);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (editScrollTick === 0) return;
    requestAnimationFrame(() => {
      editFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [editScrollTick]);

  const openEditUser = (u: Record<string, string | null>) => {
    setShowEditPwd(false);
    setEditUser({
      id: String(u.id),
      employeeId: String(u.employee_id || ''),
      fullName: String(u.full_name || ''),
      email: String(u.email || ''),
      phone: String(u.phone || ''),
      designation: String(u.designation || ''),
      branchId: String(u.branch_id || ''),
      departmentId: String(u.department_id || ''),
      accountStatus: u.account_status === 'DEACTIVATED' ? 'DEACTIVATED' : 'ACTIVE',
      newPassword: '',
    });
    setEditScrollTick((n) => n + 1);
  };

  const act = async (fn: () => Promise<void>, success: string) => {
    setMsg(null);
    setErr(null);
    try {
      await fn();
      setMsg(success);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Operation failed.');
    }
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userStatusFilter !== 'ALL' && u.account_status !== userStatusFilter) return false;
      if (!q) return true;
      return (
        String(u.employee_id || '').toLowerCase().includes(q) ||
        String(u.full_name || '').toLowerCase().includes(q) ||
        String(u.email || '').toLowerCase().includes(q) ||
        String(u.designation || '').toLowerCase().includes(q) ||
        String(u.department_name || '').toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userStatusFilter]);

  const userStats = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => u.account_status === 'ACTIVE').length;
    const deactivated = users.filter((u) => u.account_status === 'DEACTIVATED').length;
    const departments = cfg?.departments.length ?? 0;
    return { total, active, departments, deactivated };
  }, [users, cfg]);

  return (
    <StaffLayout hideTopBar>
      <div className="space-y-4 min-w-0">
        {/* Coastal System Administration Hero Banner */}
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
              className="absolute inset-0 bg-gradient-to-r from-[#072E66] via-[#093D82]/90 via-55% to-[#072E66]/50"
              aria-hidden="true"
            />
          </div>

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-white/15 border border-white/25 text-white flex items-center justify-center shrink-0">
                <Settings className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[11px] font-semibold text-sky-200">Super Admin</div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-white font-display tracking-tight mt-0.5">
                  System Administration
                </h1>
                <p className="text-xs text-sky-100/90 mt-0.5">
                  Manage employee accounts, departments, branches, categories, SLAs, holidays, email templates, and audit logs.
                </p>
              </div>
            </div>
          </div>
        </section>

        {msg && (
          <div className="rounded-lg bg-[#E9F8F1] border border-[#BCE6D3] p-3 text-xs sm:text-[13px] text-[#0E6E4A] shadow-2xs">{msg}</div>
        )}
        {err && (
          <div className="rounded-lg bg-[#FEF1EC] border border-[#F4B69F] p-3 text-xs sm:text-[13px] text-[#B32D0C] shadow-2xs">{err}</div>
        )}

        {/* Underline Tabs harmonized with Reports */}
        <div className="border-b border-[#D6E3F2] flex items-center gap-5 overflow-x-auto">
          {[
            { id: 'users', label: 'Employees', icon: Users },
            { id: 'data', label: 'Tickets & Sequence', icon: Database },
            { id: 'org', label: 'Branches, Categories & Partners', icon: Store },
            { id: 'sla', label: 'SLAs & Holidays', icon: Calendar },
            { id: 'emails', label: 'Email Templates & Queue', icon: Mail },
            { id: 'audit', label: 'Audit Logs', icon: Layers },
          ].map((t) => {
            const TabIcon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={cn(
                  'relative pb-2.5 inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors',
                  active ? 'text-[#0B4A99]' : 'text-[#5C7089] hover:text-[#0B4A99]'
                )}
              >
                <TabIcon className={cn('w-3.5 h-3.5', active ? 'text-[#0B4A99]' : 'text-[#5C7089]')} />
                <span>{t.label}</span>
                {active && <span className="absolute bottom-0 inset-x-0 h-[2.5px] rounded-full bg-[#0B4A99]" />}
              </button>
            );
          })}
        </div>

        {tab === 'users' && (
          <div className="space-y-4">
            {/* 4 Clean KPI Cards */}
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
              <div className="rounded-xl bg-[#0B4A99] text-white p-4 flex items-center gap-3 shadow-[0_8px_18px_rgba(11,74,153,0.14)]">
                <div className="w-9 h-9 rounded-lg bg-white/15 text-white flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-2xl font-extrabold font-display tabular-nums leading-none">
                    {userStats.total}
                  </div>
                  <div className="text-[11px] font-medium text-sky-100 mt-1">Total Employees</div>
                </div>
              </div>

              <Card className="p-4 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#E9F8F1] border border-[#BCE6D3] text-[#159B69] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-[#0B4A99] font-display tabular-nums leading-none">
                    {userStats.active}
                  </div>
                  <div className="text-[11px] font-medium text-[#5C7089] mt-1">Active Accounts</div>
                </div>
              </Card>

              <Card className="p-4 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#EAF3FC] border border-[#C5DCF5] text-[#0B5ED7] flex items-center justify-center shrink-0">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-[#0B4A99] font-display tabular-nums leading-none">
                    {userStats.departments}
                  </div>
                  <div className="text-[11px] font-medium text-[#5C7089] mt-1">Departments</div>
                </div>
              </Card>

              <div className="rounded-xl bg-[#D83A12] text-white p-4 flex items-center gap-3 shadow-[0_8px_18px_rgba(216,58,18,0.2)]">
                <div className="w-9 h-9 rounded-lg bg-white/15 text-white flex items-center justify-center shrink-0">
                  <UserX className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-2xl font-extrabold font-display tabular-nums leading-none">
                    {userStats.deactivated}
                  </div>
                  <div className="text-[11px] font-medium text-white/90 mt-1">Deactivated Accounts</div>
                </div>
              </div>
            </div>
            {editUser && (
              <div ref={editFormRef} className="scroll-mt-4">
                <Card className="p-5 space-y-4 border-2 border-[#0B5ED7]/40 bg-[#F4F8FD]">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-bold text-sm text-[#0B4A99] font-display flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#0B5ED7]" />
                    <span>Adjust Employee Account &amp; Credentials: {editUser.fullName}</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setEditUser(null);
                      setShowEditPwd(false);
                    }}
                    className="text-[#5C7089] hover:text-[#0B4A99] p-1 cursor-pointer"
                    aria-label="Close editor"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <form
                  className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    act(async () => {
                      await apiFetch(`/api/admin/users/${editUser.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({
                          employeeId: editUser.employeeId,
                          fullName: editUser.fullName,
                          email: editUser.email,
                          phone: editUser.phone || null,
                          designation: editUser.designation || null,
                          branchId: editUser.branchId || null,
                          departmentId: editUser.departmentId || null,
                          accountStatus: editUser.accountStatus,
                          ...(editUser.newPassword ? { newPassword: editUser.newPassword } : {}),
                        }),
                        authMode: 'staff',
                      });
                      if (currentUser?.id === editUser.id) {
                        await refreshAuth();
                      }
                      setEditUser(null);
                      setShowEditPwd(false);
                    }, `Updated account & credentials for ${editUser.fullName}.`);
                  }}
                >
                  <div>
                    <label className="block text-[11px] font-semibold text-[#65758A] mb-1">Employee ID</label>
                    <Input
                      required
                      value={editUser.employeeId}
                      onChange={(e) => setEditUser({ ...editUser, employeeId: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#65758A] mb-1">Full Name</label>
                    <Input
                      required
                      value={editUser.fullName}
                      onChange={(e) => setEditUser({ ...editUser, fullName: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#65758A] mb-1">Login Email</label>
                    <Input
                      type="email"
                      required
                      value={editUser.email}
                      onChange={(e) => setEditUser({ ...editUser, email: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#65758A] mb-1">Phone</label>
                    <Input
                      value={editUser.phone}
                      onChange={(e) => setEditUser({ ...editUser, phone: e.target.value })}
                      placeholder="+91..."
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#65758A] mb-1">Designation</label>
                    <Input
                      type="text"
                      value={editUser.designation}
                      onChange={(e) => setEditUser({ ...editUser, designation: e.target.value })}
                      placeholder="Type designation (e.g. Booking Executive)"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#65758A] mb-1">Branch</label>
                    <Select
                      value={editUser.branchId}
                      onChange={(e) => setEditUser({ ...editUser, branchId: e.target.value })}
                    >
                      <option value="">All / No Specific Branch</option>
                      {cfg?.branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#65758A] mb-1">Department</label>
                    <Select
                      value={editUser.departmentId}
                      onChange={(e) => setEditUser({ ...editUser, departmentId: e.target.value })}
                    >
                      <option value="">Department (Optional)</option>
                      {cfg?.departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#65758A] mb-1">Account Status</label>
                    <Select
                      value={editUser.accountStatus}
                      disabled={currentUser?.id === editUser.id}
                      onChange={(e) =>
                        setEditUser({
                          ...editUser,
                          accountStatus: e.target.value as 'ACTIVE' | 'DEACTIVATED',
                        })
                      }
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="DEACTIVATED">DEACTIVATED</option>
                    </Select>
                  </div>
                  <div className="md:col-span-2 xl:col-span-2">
                    <label className="block text-[11px] font-semibold text-[#65758A] mb-1">
                      Set / Reset Password (leave blank to keep current)
                    </label>
                    <div className="relative">
                      <Input
                        type={showEditPwd ? 'text' : 'password'}
                        minLength={8}
                        value={editUser.newPassword}
                        onChange={(e) => setEditUser({ ...editUser, newPassword: e.target.value })}
                        placeholder="New password (min 8 characters)"
                        className="pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowEditPwd((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#65758A] hover:text-[#102C49] cursor-pointer"
                        aria-label={showEditPwd ? 'Hide password' : 'Show password'}
                      >
                        {showEditPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-end gap-2">
                    <Button type="submit" size="md">
                      Save Changes
                    </Button>
                    <Button
                      type="button"
                      size="md"
                      variant="outline"
                      onClick={() => {
                        setEditUser(null);
                        setShowEditPwd(false);
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
                </Card>
              </div>
            )}

            <Card className="overflow-hidden">
              <div className="px-4 py-3 bg-[#F4F8FD] border-b border-[#D6E3F2] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#0B5ED7]" />
                  <h2 className="font-bold text-sm text-[#0B4A99] font-display">Create Employee Account</h2>
                </div>
                <span className="text-[11px] font-medium text-[#0E6E4A] bg-[#E9F8F1] border border-[#BCE6D3] rounded-full px-2.5 py-0.5">
                  Active immediately &middot; No email verification needed
                </span>
              </div>
              <form
                className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  act(async () => {
                    await apiFetch('/api/admin/users', {
                      method: 'POST',
                      body: JSON.stringify({
                        employeeId: newEmpId,
                        fullName: newName,
                        email: newEmail,
                        phone: newPhone || null,
                        designation: newDesignation || null,
                        password: newPassword,
                        branchId: newBranchId || null,
                        departmentId: newDeptId || null,
                      }),
                      authMode: 'staff',
                    });
                    setNewEmpId('');
                    setNewName('');
                    setNewEmail('');
                    setNewPhone('');
                    setNewDesignation('');
                    setNewPassword('');
                    setShowNewPwd(false);
                  }, 'Employee account created.');
                }}
              >
                <div>
                  <label className="block text-[11px] font-semibold text-[#142A43] mb-1">
                    Login Email <span className="text-[#C8202F]">*</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#65758A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      type="email"
                      required
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="name@goacourierservices.com"
                      className="pl-9 rounded-xl border-[#D4E2F2]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#142A43] mb-1">
                    Full Name <span className="text-[#C8202F]">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#65758A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      required
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Enter full name"
                      className="pl-9 rounded-xl border-[#D4E2F2]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#142A43] mb-1">
                    Login Password <span className="text-[#C8202F]">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#65758A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      type={showNewPwd ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Initial password (min 8)"
                      className="pl-9 pr-10 rounded-xl border-[#D4E2F2]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPwd((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#65758A] hover:text-[#102C49] cursor-pointer"
                      aria-label={showNewPwd ? 'Hide password' : 'Show password'}
                    >
                      {showNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#142A43] mb-1">
                    Employee ID <span className="text-[#C8202F]">*</span>
                  </label>
                  <div className="relative">
                    <BadgeCheck className="w-4 h-4 text-[#65758A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      required
                      value={newEmpId}
                      onChange={(e) => setNewEmpId(e.target.value)}
                      placeholder="GCS-EXE-009"
                      className="pl-9 font-mono rounded-xl border-[#D4E2F2]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#142A43] mb-1">
                    Phone <span className="text-[#65758A] font-normal">(Optional)</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#65758A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      placeholder="Enter phone number"
                      className="pl-9 rounded-xl border-[#D4E2F2]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#142A43] mb-1">
                    Designation <span className="text-[#65758A] font-normal">(Optional)</span>
                  </label>
                  <div className="relative">
                    <Briefcase className="w-4 h-4 text-[#65758A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      type="text"
                      value={newDesignation}
                      onChange={(e) => setNewDesignation(e.target.value)}
                      placeholder="Type designation (e.g. Packing Executive)"
                      className="pl-9 rounded-xl border-[#D4E2F2]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#142A43] mb-1">
                    Branch <span className="text-[#C8202F]">*</span>
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-[#65758A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Select
                      value={newBranchId}
                      onChange={(e) => setNewBranchId(e.target.value)}
                      className="pl-9 rounded-xl border-[#D4E2F2]"
                    >
                      <option value="">All / No Specific Branch</option>
                      {cfg?.branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#142A43] mb-1">
                    Department <span className="text-[#65758A] font-normal">(Optional)</span>
                  </label>
                  <div className="relative">
                    <Layers className="w-4 h-4 text-[#65758A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Select
                      value={newDeptId}
                      onChange={(e) => setNewDeptId(e.target.value)}
                      className="pl-9 rounded-xl border-[#D4E2F2]"
                    >
                      <option value="">Select department</option>
                      {cfg?.departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="md:col-span-2 xl:col-span-3 pt-1">
                  <Button type="submit" variant="secondary" size="md" className="w-full sm:w-auto">
                    <UserPlus className="w-4 h-4" />
                    Create Employee
                  </Button>
                </div>
              </form>
            </Card>

            <Card className="overflow-hidden">
              <div className="px-4 sm:px-5 py-4 border-b border-[#D6E3F2] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="font-bold text-sm text-[#0B4A99] font-display flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#0B5ED7]" />
                  <span>Employee Accounts ({filteredUsers.length})</span>
                </h2>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto">
                  <div className="relative flex-1 sm:flex-none">
                    <Search className="w-3.5 h-3.5 text-[#5C7089] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search employee (ID, name, email)..."
                      className="h-9 w-full sm:w-56 md:w-64 rounded-xl border border-[#C8DAEE] bg-[#F4F8FD] pl-8 pr-3 text-xs text-[#0B4A99] placeholder:text-[#5C7089]/75 focus:bg-white focus:border-[#0B5ED7] focus:outline-none"
                    />
                  </div>
                  <div className="relative">
                    <Filter className="w-3.5 h-3.5 text-[#65758A] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      aria-label="Filter accounts by status"
                      value={userStatusFilter}
                      onChange={(e) => setUserStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'DEACTIVATED')}
                      className="h-9 w-full sm:w-auto rounded-xl border border-[#D4E2F2] bg-white pl-8 pr-3 text-xs font-semibold text-[#102C49] focus:border-[#0B66E4] focus:outline-none cursor-pointer"
                    >
                      <option value="ALL">All Status</option>
                      <option value="ACTIVE">Active</option>
                      <option value="DEACTIVATED">Deactivated</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Mobile Card View */}
              <div className="md:hidden divide-y divide-[#E3EAF2]">
                {filteredUsers.map((u, idx) => {
                  const isSelf = currentUser?.id === String(u.id);
                  const avatarClass = AVATAR_TONES[idx % AVATAR_TONES.length];
                  return (
                    <div key={String(u.id)} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={cn(
                              'w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center shrink-0',
                              avatarClass
                            )}
                          >
                            {getInitials(u.full_name)}
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-[#142A43] truncate">
                              {u.full_name}
                              {isSelf && <span className="ml-1.5 text-[11px] font-normal text-[#0B66E4]">(You)</span>}
                            </div>
                            <div className="text-[11px] font-mono text-[#65758A] truncate">{u.employee_id}</div>
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${
                            u.account_status === 'ACTIVE'
                              ? 'bg-[#E9F8F1] border-[#BCE6D3] text-[#0E6E4A]'
                              : 'bg-[#FDECEF] border-[#F6C4CC] text-[#9E1724]'
                          }`}
                        >
                          {u.account_status}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs bg-[#F6F9FD] rounded-xl p-3">
                        <div className="col-span-2 truncate">
                          <span className="text-[#65758A]">Email: </span>
                          <span className="font-medium text-[#142A43]">{u.email}</span>
                        </div>
                        <div>
                          <span className="text-[#65758A]">Designation: </span>
                          <span className="font-medium text-[#142A43]">{u.designation || '\u2014'}</span>
                        </div>
                        <div>
                          <span className="text-[#65758A]">Department: </span>
                          <span className="font-medium text-[#142A43]">{u.department_name || '\u2014'}</span>
                        </div>
                        <div>
                          <span className="text-[#65758A]">Branch: </span>
                          <span className="font-medium text-[#142A43]">{u.branch_name || '\u2014'}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-xl flex-1"
                          onClick={() => openEditUser(u)}
                        >
                          <Pencil className="w-3 h-3" />
                          Adjust
                        </Button>
                        {!isSelf && (
                          <>
                            <Button
                              size="sm"
                              variant={u.account_status === 'ACTIVE' ? 'danger' : 'outline'}
                              className="rounded-xl flex-1"
                              onClick={() =>
                                act(async () => {
                                  await apiFetch(`/api/admin/users/${u.id}`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({
                                      accountStatus: u.account_status === 'ACTIVE' ? 'DEACTIVATED' : 'ACTIVE',
                                    }),
                                    authMode: 'staff',
                                  });
                                }, `Account status updated for ${u.full_name}.`)
                              }
                            >
                              {u.account_status === 'ACTIVE' ? 'Deactivate' : 'Reactivate'}
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              className="rounded-xl"
                              title="Delete employee account"
                              onClick={() => {
                                if (!window.confirm(`Delete employee account ${u.full_name} (${u.email})?`)) return;
                                act(async () => {
                                  await apiFetch(`/api/admin/users/${u.id}`, {
                                    method: 'DELETE',
                                    authMode: 'staff',
                                  });
                                  if (editUser?.id === String(u.id)) setEditUser(null);
                                }, `Deleted employee account ${u.full_name}.`);
                              }}
                            >
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
                {filteredUsers.length === 0 && (
                  <div className="p-6 text-center text-xs text-[#65758A]">
                    No employee accounts match your search/filter.
                  </div>
                )}
              </div>

              {/* Desktop / Tablet Table View */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-[11.5px] text-left">
                  <thead className="bg-[#F6F9FD] border-b border-[#E3EAF2] text-[#65758A] font-semibold">
                    <tr>
                      <th className="px-2.5 py-2.5 whitespace-nowrap">Employee ID</th>
                      <th className="px-2.5 py-2.5 whitespace-nowrap">Name &amp; Email</th>
                      <th className="px-2.5 py-2.5 whitespace-nowrap">Designation</th>
                      <th className="px-2.5 py-2.5 whitespace-nowrap">Dept / Branch</th>
                      <th className="px-2.5 py-2.5 whitespace-nowrap">Status</th>
                      <th className="px-2.5 py-2.5 whitespace-nowrap text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3EAF2]">
                    {filteredUsers.map((u, idx) => {
                      const isSelf = currentUser?.id === String(u.id);
                      const avatarClass = AVATAR_TONES[idx % AVATAR_TONES.length];
                      return (
                        <tr key={String(u.id)} className="hover:bg-[#F5F8FC]/70 transition-colors">
                          <td className="px-2.5 py-2 font-mono tabular-nums text-[#102C49] whitespace-nowrap">
                            {u.employee_id}
                          </td>
                          <td className="px-2.5 py-2 max-w-[190px]">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={cn(
                                  'w-6.5 h-6.5 rounded-full text-[10.5px] font-bold flex items-center justify-center shrink-0',
                                  avatarClass
                                )}
                              >
                                {getInitials(u.full_name)}
                              </span>
                              <div className="min-w-0">
                                <div className="font-semibold text-[#142A43] truncate">
                                  {u.full_name}
                                  {isSelf && (
                                    <span className="ml-1 text-[10px] font-normal text-[#0B66E4]">(You)</span>
                                  )}
                                </div>
                                <div className="text-[11px] text-[#65758A] truncate">{u.email}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-2.5 py-2 text-[#142A43] max-w-[120px] truncate">{u.designation || '\u2014'}</td>
                          <td className="px-2.5 py-2 max-w-[130px]">
                            <div className="text-[#142A43] truncate">{u.department_name || '\u2014'}</div>
                            <div className="text-[10.5px] text-[#65758A] truncate">{u.branch_name || '\u2014'}</div>
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${
                                u.account_status === 'ACTIVE'
                                  ? 'bg-[#E9F8F1] border-[#BCE6D3] text-[#0E6E4A]'
                                  : 'bg-[#FDECEF] border-[#F6C4CC] text-[#9E1724]'
                              }`}
                            >
                              {u.account_status}
                            </span>
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5 flex-nowrap">
                              <Button
                                size="sm"
                                variant="outline"
                                className="rounded-lg whitespace-nowrap"
                                onClick={() => openEditUser(u)}
                              >
                                <Pencil className="w-3 h-3" />
                                Adjust
                              </Button>
                              {!isSelf && (
                                <>
                                  <Button
                                    size="sm"
                                    variant={u.account_status === 'ACTIVE' ? 'danger' : 'outline'}
                                    className="rounded-lg whitespace-nowrap"
                                    onClick={() =>
                                      act(async () => {
                                        await apiFetch(`/api/admin/users/${u.id}`, {
                                          method: 'PATCH',
                                          body: JSON.stringify({
                                            accountStatus: u.account_status === 'ACTIVE' ? 'DEACTIVATED' : 'ACTIVE',
                                          }),
                                          authMode: 'staff',
                                        });
                                      }, `Account status updated for ${u.full_name}.`)
                                    }
                                  >
                                    {u.account_status === 'ACTIVE' ? 'Deactivate' : 'Reactivate'}
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="danger"
                                    className="rounded-lg shrink-0 px-2"
                                    title="Delete employee account"
                                    onClick={() => {
                                      if (!window.confirm(`Delete employee account ${u.full_name} (${u.email})?`)) return;
                                      act(async () => {
                                        await apiFetch(`/api/admin/users/${u.id}`, {
                                          method: 'DELETE',
                                          authMode: 'staff',
                                        });
                                        if (editUser?.id === String(u.id)) setEditUser(null);
                                      }, `Deleted employee account ${u.full_name}.`);
                                    }}
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </Button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredUsers.length === 0 && (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-[#65758A]">
                          No employee accounts match your search/filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}

        {tab === 'data' && (
          <div className="space-y-5">
            <Card className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="font-bold text-sm text-[#0B4A99] font-display flex items-center gap-2">
                    <Hash className="w-4 h-4 text-[#0B5ED7]" />
                    <span>Ticket Numbering &amp; Start Sequence</span>
                  </h2>
                  <p className="text-xs text-[#5C7089] mt-1">
                    Configure the starting sequence number for newly raised complaints (minimum allowed:{' '}
                    <span className="font-mono font-semibold text-[#102C49]">
                      #{(cfg?.ticketSequence?.maxExistingSeq ?? 0) + 1}
                    </span>
                    ).
                  </p>
                </div>
                <div className="rounded-lg bg-[#EAF3FC] border border-[#C5DCF5] px-3 py-1.5 text-xs font-mono font-semibold text-[#0B4A99]">
                  Next:{' '}
                  {`${(seqPrefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'GCS').slice(0, 10)}-${
                    Number.parseInt(seqYear, 10) >= 2000 && Number.parseInt(seqYear, 10) <= 9999
                      ? Number.parseInt(seqYear, 10)
                      : cfg?.ticketSequence?.year ?? new Date().getFullYear()
                  }-${String(
                    Number.parseInt(seqNext, 10) >= 1 ? Number.parseInt(seqNext, 10) : 1
                  ).padStart(6, '0')}`}
                </div>
              </div>

              <form
                className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
                onSubmit={(e) => {
                  e.preventDefault();
                  const nextNum = Number.parseInt(seqNext, 10);
                  const yrNum = Number.parseInt(seqYear, 10);
                  act(async () => {
                    await apiFetch('/api/admin/ticket-sequence', {
                      method: 'PUT',
                      body: JSON.stringify({
                        prefix: seqPrefix.trim().toUpperCase(),
                        year: yrNum,
                        nextSequence: nextNum,
                        applyToFutureYears: seqApplyFuture,
                      }),
                      authMode: 'staff',
                    });
                  }, `Updated next ticket start sequence to #${nextNum}.`);
                }}
              >
                <div>
                  <label className="block text-[11px] font-semibold text-[#142A43] mb-1">
                    Ticket Prefix
                  </label>
                  <Input
                    required
                    maxLength={10}
                    value={seqPrefix}
                    onChange={(e) => setSeqPrefix(e.target.value.toUpperCase())}
                    placeholder="GCS"
                    className="font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#142A43] mb-1">
                    Target Year
                  </label>
                  <Input
                    type="number"
                    required
                    min={2000}
                    max={9999}
                    value={seqYear}
                    onChange={(e) => setSeqYear(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#142A43] mb-1">
                    Next / Start Sequence #
                  </label>
                  <Input
                    type="number"
                    required
                    min={(cfg?.ticketSequence?.maxExistingSeq ?? 0) + 1}
                    max={99999999}
                    step={1}
                    value={seqNext}
                    onChange={(e) => setSeqNext(e.target.value)}
                    placeholder="e.g. 1 or 1001"
                    className="font-mono tabular-nums"
                  />
                </div>

                <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="flex items-center gap-2 text-xs text-[#102C49] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={seqApplyFuture}
                      onChange={(e) => setSeqApplyFuture(e.target.checked)}
                    />
                    <span>Also start future calendar years from this sequence number</span>
                  </label>
                  <Button type="submit" size="md">
                    Save Start Sequence
                  </Button>
                </div>
              </form>
            </Card>

            <Card className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <h2 className="font-bold text-sm text-[#0B4A99] font-display flex items-center gap-2">
                    <Database className="w-4 h-4 text-[#0B5ED7]" />
                    <span>Clean Up Dummy Data</span>
                  </h2>
                  <p className="text-xs text-[#5C7089] mt-1">
                    Remove test/dummy tickets and orphaned customer records, keeping a single sample ticket if desired.
                  </p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-2 rounded-lg border border-[#E3EAF2] bg-[#F5F8FC]/60 p-3.5">
                  <label className="flex items-center gap-2 font-semibold text-[#102C49] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={keepOneTicket}
                      onChange={(e) => setKeepOneTicket(e.target.checked)}
                    />
                    Keep one sample/dummy ticket
                  </label>
                  {keepOneTicket && adminTickets.length > 0 && (
                    <Select value={keepTicketId} onChange={(e) => setKeepTicketId(e.target.value)}>
                      {adminTickets.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.ticket_number} — {t.subject.slice(0, 50)}
                        </option>
                      ))}
                    </Select>
                  )}
                </div>

                <div className="space-y-2 rounded-lg border border-[#E3EAF2] bg-[#F5F8FC]/60 p-3.5">
                  <label className="flex items-center gap-2 font-semibold text-[#102C49] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={removeDemoStaff}
                      onChange={(e) => setRemoveDemoStaff(e.target.checked)}
                    />
                    Also remove seeded demo staff accounts
                  </label>
                  <p className="text-[11px] text-[#65758A]">
                    Keeps your currently signed-in Super Admin account and any custom employee accounts you created.
                  </p>
                </div>
              </div>

              <div>
                <Button
                  size="md"
                  variant="danger"
                  onClick={() => {
                    const summary = keepOneTicket
                      ? 'Remove all other tickets (keeping 1 selected ticket)'
                      : 'Remove ALL tickets';
                    const demoNote = removeDemoStaff ? ' and remove seeded demo staff accounts' : '';
                    if (!window.confirm(`${summary}${demoNote}? This cannot be undone.`)) return;
                    act(async () => {
                      await apiFetch('/api/admin/cleanup-dummy-data', {
                        method: 'POST',
                        body: JSON.stringify({
                          keepOneTicket,
                          keepTicketId: keepOneTicket && keepTicketId ? keepTicketId : null,
                          removeDemoStaff,
                        }),
                        authMode: 'staff',
                      });
                    }, 'Dummy data cleaned up.');
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Run Cleanup
                </Button>
              </div>
            </Card>

            <Card className="overflow-hidden">
              <div className="px-4 py-3 border-b border-[#D6E3F2] flex items-center justify-between">
                <h3 className="font-bold text-sm text-[#0B4A99] font-display tabular-nums">
                  All Tickets ({adminTickets.length})
                </h3>
              </div>

              <div className="md:hidden divide-y divide-[#E3EAF2]">
                {adminTickets.map((t) => (
                  <div key={t.id} className="p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-[#0B4A99]">{t.ticket_number}</span>
                      <span className="font-semibold text-[#0B5ED7]">{t.status}</span>
                    </div>
                    <div className="font-semibold text-[#142A43]">{t.subject}</div>
                    <div className="text-[#65758A]">
                      {t.customer_name} ({t.customer_email})
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="font-mono text-[11px] text-[#65758A]">{formatIST(t.created_at)}</span>
                      <Button
                        size="sm"
                        variant="danger"
                        className="rounded-xl"
                        onClick={() => {
                          if (!window.confirm(`Delete ticket ${t.ticket_number} (${t.subject})?`)) return;
                          act(async () => {
                            await apiFetch(`/api/admin/tickets/${t.id}`, {
                              method: 'DELETE',
                              authMode: 'staff',
                            });
                          }, `Deleted ticket ${t.ticket_number}.`);
                        }}
                      >
                        <Trash2 className="w-3 h-3" />
                        Delete
                      </Button>
                    </div>
                  </div>
                ))}
                {adminTickets.length === 0 && (
                  <div className="p-6 text-center text-xs text-[#65758A]">No tickets in database.</div>
                )}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F5F8FC] border-b border-[#E3EAF2] text-[#65758A] font-semibold">
                    <tr>
                      <th className="p-3">Ticket #</th>
                      <th className="p-3">Subject</th>
                      <th className="p-3">Customer</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Created (IST)</th>
                      <th className="p-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3EAF2]">
                    {adminTickets.map((t) => (
                      <tr key={t.id} className="hover:bg-[#F5F8FC]/60">
                        <td className="p-3 font-mono font-semibold text-[#102C49] whitespace-nowrap">
                          {t.ticket_number}
                        </td>
                        <td className="p-3 text-[#142A43] max-w-xs truncate">{t.subject}</td>
                        <td className="p-3 text-[#65758A]">
                          {t.customer_name} ({t.customer_email})
                        </td>
                        <td className="p-3 font-semibold text-[#102C49]">{t.status}</td>
                        <td className="p-3 font-mono text-[#65758A] whitespace-nowrap">
                          {formatIST(t.created_at)}
                        </td>
                        <td className="p-3">
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => {
                              if (!window.confirm(`Delete ticket ${t.ticket_number} (${t.subject})?`)) return;
                              act(async () => {
                                await apiFetch(`/api/admin/tickets/${t.id}`, {
                                  method: 'DELETE',
                                  authMode: 'staff',
                                });
                              }, `Deleted ticket ${t.ticket_number}.`);
                            }}
                          >
                            <Trash2 className="w-3 h-3" />
                            Delete
                          </Button>
                        </td>
                      </tr>
                    ))}
                    {adminTickets.length === 0 && (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-[#65758A]">
                          No tickets in database.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}

        {tab === 'org' && cfg && (
          <div className="grid md:grid-cols-2 gap-5">
            <Card className="p-5 space-y-4">
              <h2 className="font-bold text-sm text-[#102C49] font-display tabular-nums">
                Branches ({cfg.branches.length})
              </h2>
              <form
                className="flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  act(async () => {
                    await apiFetch('/api/admin/branches', {
                      method: 'POST',
                      body: JSON.stringify({ code: branchCode, name: branchName }),
                      authMode: 'staff',
                    });
                    setBranchCode('');
                    setBranchName('');
                  }, 'Branch added.');
                }}
              >
                <Input
                  required
                  value={branchCode}
                  onChange={(e) => setBranchCode(e.target.value)}
                  placeholder="Code (GOA-PNJ)"
                  className="sm:w-32 shrink-0"
                />
                <Input
                  required
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder="Branch Name"
                  className="flex-1 min-w-[150px]"
                />
                <Button type="submit" size="sm">
                  Add
                </Button>
              </form>
              <div className="divide-y divide-[#E3EAF2] border-t border-[#E3EAF2] text-xs">
                {cfg.branches.map((b) => (
                  <div key={b.id} className="py-2 flex items-center justify-between">
                    <span className="font-semibold text-[#142A43]">{b.name}</span>
                    <span className="font-mono text-[#65758A]">{b.code}</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-5 space-y-4">
              <h2 className="font-bold text-sm text-[#102C49] font-display tabular-nums">
                Complaint Categories ({cfg.categories.length})
              </h2>
              <form
                className="flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  act(async () => {
                    await apiFetch('/api/admin/categories', {
                      method: 'POST',
                      body: JSON.stringify({ name: catName }),
                      authMode: 'staff',
                    });
                    setCatName('');
                  }, 'Category added.');
                }}
              >
                <Input
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="New Category Name"
                  className="flex-1 min-w-[180px]"
                />
                <Button type="submit" size="sm">
                  Add
                </Button>
              </form>
              <div className="divide-y divide-[#E3EAF2] border-t border-[#E3EAF2] text-xs">
                {cfg.categories.map((c) => (
                  <div key={c.id} className="py-2 font-medium text-[#142A43]">
                    {c.name}
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-5 space-y-4 md:col-span-2">
              <h2 className="font-bold text-sm text-[#102C49] font-display tabular-nums">
                Departments ({cfg.departments.length})
              </h2>
              <form
                className="flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  act(async () => {
                    await apiFetch('/api/admin/departments', {
                      method: 'POST',
                      body: JSON.stringify({ code: deptCode, name: deptName }),
                      authMode: 'staff',
                    });
                    setDeptCode('');
                    setDeptName('');
                  }, 'Department added.');
                }}
              >
                <Input
                  required
                  value={deptCode}
                  onChange={(e) => setDeptCode(e.target.value)}
                  placeholder="Code (e.g. PACKING)"
                  className="w-44 font-mono uppercase"
                />
                <Input
                  required
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  placeholder="Department Name"
                  className="flex-1 min-w-[200px]"
                />
                <Button type="submit" size="sm">
                  Add
                </Button>
              </form>
              <div className="divide-y divide-[#E3EAF2] border-t border-[#E3EAF2] text-xs">
                {cfg.departments.map((d) => (
                  <div key={d.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-[#142A43]">{d.name}</span>
                      <span className="ml-2 font-mono text-[#65758A]">({d.code})</span>
                    </div>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        if (!window.confirm(`Remove department ${d.name}?`)) return;
                        act(async () => {
                          await apiFetch(`/api/admin/departments/${d.id}`, {
                            method: 'DELETE',
                            authMode: 'staff',
                          });
                        }, `Department ${d.name} removed.`);
                      }}
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}

        {tab === 'sla' && cfg && (
          <div className="grid md:grid-cols-2 gap-5">
            <Card className="p-5 space-y-3">
              <h2 className="font-bold text-sm text-[#102C49] font-display">SLA Policies (Working Minutes)</h2>
              <div className="divide-y divide-[#E3EAF2] text-xs tabular-nums">
                {cfg.slaPolicies.map((s) => (
                  <div key={s.priority} className="flex items-center justify-between py-2.5">
                    <strong className="text-[#102C49]">{s.priority}</strong>
                    <span className="font-mono text-[#65758A]">
                      First Response: {s.first_response_minutes}m &middot; Investigation: {s.investigation_review_minutes}m
                    </span>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-5 space-y-4">
              <h2 className="font-bold text-sm text-[#102C49] font-display">Holiday Calendar</h2>
              <form
                className="flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  act(async () => {
                    await apiFetch('/api/admin/holidays', {
                      method: 'POST',
                      body: JSON.stringify({ holidayDate, name: holidayName }),
                      authMode: 'staff',
                    });
                    setHolidayDate('');
                    setHolidayName('');
                  }, 'Holiday added.');
                }}
              >
                <Input
                  type="date"
                  required
                  value={holidayDate}
                  onChange={(e) => setHolidayDate(e.target.value)}
                  className="sm:w-36 shrink-0"
                />
                <Input
                  required
                  value={holidayName}
                  onChange={(e) => setHolidayName(e.target.value)}
                  placeholder="Holiday Name"
                  className="flex-1 min-w-[150px]"
                />
                <Button type="submit" size="sm">
                  Add
                </Button>
              </form>
              <div className="divide-y divide-[#E3EAF2] text-xs tabular-nums">
                {cfg.holidays.map((h) => (
                  <div key={h.id} className="flex justify-between py-2">
                    <span className="text-[#142A43]">
                      <strong className="font-mono text-[#102C49]">{h.holiday_date}</strong> &mdash; {h.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        act(async () => {
                          await apiFetch(`/api/admin/holidays/${h.id}`, { method: 'DELETE', authMode: 'staff' });
                        }, 'Holiday removed.')
                      }
                      className="text-[#C8202F] font-semibold hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}

        {tab === 'emails' && (
          <div className="space-y-5">
            <Card className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold text-sm text-[#102C49] font-display">
                  Email Notification Queue &amp; Delivery Logs
                </h2>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    act(async () => {
                      await apiFetch('/api/admin/notifications/process-queue', { method: 'POST', authMode: 'staff' });
                    }, 'Notification queue processed.')
                  }
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Process Due Queue
                </Button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F5F8FC] border-b border-[#E3EAF2] text-[#65758A] font-semibold">
                    <tr>
                      <th className="p-3">Ticket</th>
                      <th className="p-3">Event</th>
                      <th className="p-3">Recipient</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Attempts</th>
                      <th className="p-3">Created</th>
                      <th className="p-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3EAF2] tabular-nums">
                    {notifications.map((n) => (
                      <tr key={String(n.id)} className="hover:bg-[#F5F8FC]/60">
                        <td className="p-2.5 font-mono text-[#102C49] whitespace-nowrap">{n.ticket_number || '\u2014'}</td>
                        <td className="p-2.5 text-[#142A43] max-w-[140px] truncate">{n.event_type}</td>
                        <td className="p-2.5 text-[#65758A] max-w-[180px] truncate">{n.recipient_email}</td>
                        <td className="p-2.5 font-semibold text-[#102C49] whitespace-nowrap">{n.status}</td>
                        <td className="p-2.5 text-right font-mono">{n.attempt_count}</td>
                        <td className="p-2.5 font-mono text-[#65758A] whitespace-nowrap">
                          {formatIST(String(n.created_at))}
                        </td>
                        <td className="p-2.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              act(async () => {
                                await apiFetch(`/api/admin/notifications/${n.id}/resend`, {
                                  method: 'POST',
                                  authMode: 'staff',
                                });
                              }, 'Notification resend triggered.')
                            }
                          >
                            Resend
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            {cfg && (
              <Card className="p-5 space-y-4">
                <h2 className="font-bold text-sm text-[#102C49] font-display">Editable Email Templates</h2>
                <div className="space-y-3">
                  {cfg.emailTemplates.slice(0, 4).map((tpl) => (
                    <TemplateEditor
                      key={tpl.key}
                      tpl={tpl}
                      onSave={(sub, body) =>
                        act(async () => {
                          await apiFetch(`/api/admin/email-templates/${tpl.key}`, {
                            method: 'PUT',
                            body: JSON.stringify({ subjectTemplate: sub, bodyTemplate: body }),
                            authMode: 'staff',
                          });
                        }, `Template ${tpl.name} saved.`)
                      }
                    />
                  ))}
                </div>
              </Card>
            )}
          </div>
        )}

        {tab === 'audit' && (
          <Card className="p-5 space-y-4">
            <h2 className="font-bold text-sm text-[#0B4A99] font-display flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#0B5ED7]" />
              <span>Security &amp; Activity Audit Logs</span>
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F4F8FD] border-b border-[#D6E3F2] text-[#5C7089] font-semibold">
                  <tr>
                    <th className="p-2.5">Time (IST)</th>
                    <th className="p-2.5">Actor</th>
                    <th className="p-2.5">Action</th>
                    <th className="p-2.5">Entity</th>
                    <th className="p-2.5">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3EAF2] tabular-nums">
                  {auditLogs.map((l) => (
                    <tr key={String(l.id)} className="hover:bg-[#F5F8FC]/60">
                      <td className="p-2.5 font-mono text-[#65758A] whitespace-nowrap">
                        {formatIST(String(l.created_at))}
                      </td>
                      <td className="p-2.5 text-[#142A43] max-w-[160px] truncate">{String(l.actor_name || l.actor_type)}</td>
                      <td className="p-2.5 font-mono font-semibold text-[#102C49] whitespace-nowrap">{String(l.action)}</td>
                      <td className="p-2.5 text-[#65758A] max-w-[200px] truncate">
                        {String(l.entity_type)} ({String(l.entity_id || '\u2014')})
                      </td>
                      <td className="p-2.5 font-mono text-[#65758A] whitespace-nowrap">{String(l.ip_address || '\u2014')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </StaffLayout>
  );
}

function TemplateEditor({
  tpl,
  onSave,
}: {
  tpl: { key: string; name: string; subject_template: string; body_template: string };
  onSave: (subject: string, body: string) => void;
}) {
  const [subject, setSubject] = useState(tpl.subject_template);
  const [body, setBody] = useState(tpl.body_template);
  return (
    <div className="rounded-lg border border-[#E3EAF2] bg-[#F5F8FC]/40 p-4 space-y-2.5 text-xs">
      <div className="font-bold text-[#102C49]">
        {tpl.name} <span className="font-mono font-normal text-[#65758A]">({tpl.key})</span>
      </div>
      <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
      <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} />
      <Button size="sm" variant="outline" onClick={() => onSave(subject, body)}>
        Save Template
      </Button>
    </div>
  );
}
