import { useEffect, useState } from 'react';
import { RefreshCw, ShieldAlert, UserPlus } from 'lucide-react';
import { StaffLayout } from '../../components/Layout';
import { Button, Card, Input, Select, Textarea } from '../../components/ui';
import { apiFetch, formatIST } from '../../lib/api';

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
}

export function AdminPage() {
  const [tab, setTab] = useState<'users' | 'org' | 'sla' | 'emails' | 'audit'>('users');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [users, setUsers] = useState<Array<Record<string, string | null>>>([]);
  const [roles, setRoles] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [cfg, setCfg] = useState<AdminConfigPayload | null>(null);
  const [notifications, setNotifications] = useState<Array<Record<string, string | number | null>>>([]);
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([]);

  // New user form
  const [newEmpId, setNewEmpId] = useState('');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRoleId, setNewRoleId] = useState('');
  const [newBranchId, setNewBranchId] = useState('');
  const [newDeptId, setNewDeptId] = useState('');

  // Quick org inputs
  const [branchCode, setBranchCode] = useState('');
  const [branchName, setBranchName] = useState('');
  const [catName, setCatName] = useState('');
  const [holidayDate, setHolidayDate] = useState('');
  const [holidayName, setHolidayName] = useState('');

  const load = async () => {
    const [uRes, cRes, nRes, aRes] = await Promise.all([
      apiFetch<{ users: Array<Record<string, string | null>>; roles: Array<{ id: string; code: string; name: string }> }>(
        '/api/admin/users',
        { authMode: 'staff' }
      ).catch(() => ({ users: [], roles: [] })),
      apiFetch<AdminConfigPayload>('/api/admin/config', { authMode: 'staff' }).catch(() => null),
      apiFetch<{ notifications: Array<Record<string, string | number | null>> }>('/api/admin/notifications', {
        authMode: 'staff',
      }).catch(() => ({ notifications: [] })),
      apiFetch<{ logs: Array<Record<string, unknown>> }>('/api/admin/audit-logs', { authMode: 'staff' }).catch(() => ({
        logs: [],
      })),
    ]);
    setUsers(uRes.users);
    setRoles(uRes.roles);
    if (uRes.roles.length && !newRoleId) setNewRoleId(uRes.roles[0].id);
    setCfg(cRes);
    setNotifications(nRes.notifications);
    setAuditLogs(aRes.logs);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  return (
    <StaffLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#102C49] font-display tracking-tight">System Administration</h1>
          <p className="text-sm text-[#65758A] mt-0.5">
            Manage employee accounts, branches, categories, SLAs, holidays, email templates, and audit logs.
          </p>
        </div>

        {msg && (
          <div className="rounded-lg bg-[#E9F8F1] border border-[#BCE6D3] p-3 text-sm text-[#0E6E4A]">{msg}</div>
        )}
        {err && (
          <div className="rounded-lg bg-[#FDECEF] border border-[#F6C4CC] p-3 text-sm text-[#9E1724]">{err}</div>
        )}

        <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-xl border border-[#E3EAF2] w-fit">
          {[
            { id: 'users', label: 'Users & Roles' },
            { id: 'org', label: 'Branches, Categories & Partners' },
            { id: 'sla', label: 'SLAs & Holidays' },
            { id: 'emails', label: 'Email Templates & Queue' },
            { id: 'audit', label: 'Audit Logs' },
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

        {tab === 'users' && (
          <div className="space-y-5">
            <Card className="p-5 space-y-4">
              <h2 className="font-bold text-sm text-[#102C49] font-display flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#1675D1]" />
                <span>Create Employee Account</span>
              </h2>
              <form
                className="grid sm:grid-cols-3 gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  act(async () => {
                    await apiFetch('/api/admin/users', {
                      method: 'POST',
                      body: JSON.stringify({
                        employeeId: newEmpId,
                        fullName: newName,
                        email: newEmail,
                        password: newPassword,
                        roleId: newRoleId,
                        branchId: newBranchId || null,
                        departmentId: newDeptId || null,
                      }),
                      authMode: 'staff',
                    });
                    setNewEmpId('');
                    setNewName('');
                    setNewEmail('');
                    setNewPassword('');
                  }, 'Employee account created.');
                }}
              >
                <Input
                  required
                  value={newEmpId}
                  onChange={(e) => setNewEmpId(e.target.value)}
                  placeholder="Employee ID (GCS-EXE-009)"
                />
                <Input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Full Name"
                />
                <Input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="Email"
                />
                <Input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Initial Password (min 8)"
                />
                <Select required value={newRoleId} onChange={(e) => setNewRoleId(e.target.value)}>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </Select>
                <Select value={newBranchId} onChange={(e) => setNewBranchId(e.target.value)}>
                  <option value="">All / No Specific Branch</option>
                  {cfg?.branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
                <Select value={newDeptId} onChange={(e) => setNewDeptId(e.target.value)}>
                  <option value="">Department (Optional)</option>
                  {cfg?.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </Select>
                <div>
                  <Button type="submit" size="md">
                    Create Employee
                  </Button>
                </div>
              </form>
            </Card>

            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#F5F8FC] border-b border-[#E3EAF2] text-[#65758A] font-semibold">
                    <tr>
                      <th className="p-3">Employee ID</th>
                      <th className="p-3">Name</th>
                      <th className="p-3">Email</th>
                      <th className="p-3">Role</th>
                      <th className="p-3">Branch</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3EAF2]">
                    {users.map((u) => (
                      <tr key={String(u.id)} className="hover:bg-[#F5F8FC]/60">
                        <td className="p-3 font-mono tabular-nums text-[#102C49]">{u.employee_id}</td>
                        <td className="p-3 font-semibold text-[#142A43]">{u.full_name}</td>
                        <td className="p-3 text-[#65758A]">{u.email}</td>
                        <td className="p-3 text-[#142A43]">{u.role_name}</td>
                        <td className="p-3 text-[#65758A]">{u.branch_name || '\u2014'}</td>
                        <td className="p-3">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                              u.account_status === 'ACTIVE'
                                ? 'bg-[#E9F8F1] border-[#BCE6D3] text-[#0E6E4A]'
                                : 'bg-[#FDECEF] border-[#F6C4CC] text-[#9E1724]'
                            }`}
                          >
                            {u.account_status}
                          </span>
                        </td>
                        <td className="p-3 flex gap-2">
                          <Button
                            size="sm"
                            variant={u.account_status === 'ACTIVE' ? 'danger' : 'outline'}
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
                        </td>
                      </tr>
                    ))}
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
                className="flex gap-2"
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
                  className="w-36"
                />
                <Input
                  required
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder="Branch Name"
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
                className="flex gap-2"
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
                className="flex gap-2"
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
                  className="w-40"
                />
                <Input
                  required
                  value={holidayName}
                  onChange={(e) => setHolidayName(e.target.value)}
                  placeholder="Holiday Name"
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
                        <td className="p-3 font-mono text-[#102C49]">{n.ticket_number || '\u2014'}</td>
                        <td className="p-3 text-[#142A43]">{n.event_type}</td>
                        <td className="p-3 text-[#65758A]">{n.recipient_email}</td>
                        <td className="p-3 font-semibold text-[#102C49]">{n.status}</td>
                        <td className="p-3 text-right font-mono">{n.attempt_count}</td>
                        <td className="p-3 font-mono text-[#65758A] whitespace-nowrap">
                          {formatIST(String(n.created_at))}
                        </td>
                        <td className="p-3">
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
            <h2 className="font-bold text-sm text-[#102C49] font-display flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#1675D1]" />
              <span>Security &amp; Activity Audit Logs</span>
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#F5F8FC] border-b border-[#E3EAF2] text-[#65758A] font-semibold">
                  <tr>
                    <th className="p-3">Time (IST)</th>
                    <th className="p-3">Actor</th>
                    <th className="p-3">Action</th>
                    <th className="p-3">Entity</th>
                    <th className="p-3">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3EAF2] tabular-nums">
                  {auditLogs.map((l) => (
                    <tr key={String(l.id)} className="hover:bg-[#F5F8FC]/60">
                      <td className="p-3 font-mono text-[#65758A] whitespace-nowrap">
                        {formatIST(String(l.created_at))}
                      </td>
                      <td className="p-3 text-[#142A43]">{String(l.actor_name || l.actor_type)}</td>
                      <td className="p-3 font-mono font-semibold text-[#102C49]">{String(l.action)}</td>
                      <td className="p-3 text-[#65758A]">
                        {String(l.entity_type)} ({String(l.entity_id || '\u2014')})
                      </td>
                      <td className="p-3 font-mono text-[#65758A]">{String(l.ip_address || '\u2014')}</td>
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
