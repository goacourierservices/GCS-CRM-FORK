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
          <h1 className="text-2xl font-bold text-[#0f2942]">System Administration</h1>
          <p className="text-sm text-slate-600">
            Manage employee accounts, branches, categories, SLAs, holidays, email templates, and audit logs.
          </p>
        </div>

        {msg && <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">{msg}</div>}
        {err && <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">{err}</div>}

        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
          {[
            { id: 'users', label: 'Users & Roles' },
            { id: 'org', label: 'Branches, Categories & Partners' },
            { id: 'sla', label: 'SLAs & Holidays' },
            { id: 'emails', label: 'Email Templates & Queue' },
            { id: 'audit', label: 'Audit Logs' },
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

        {tab === 'users' && (
          <div className="space-y-5">
            <Card className="p-5 space-y-3">
              <h2 className="font-semibold text-sm text-[#0f2942] flex items-center gap-1.5">
                <UserPlus className="w-4 h-4" /> Create Employee Account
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
                <Input required value={newEmpId} onChange={(e) => setNewEmpId(e.target.value)} placeholder="Employee ID (GCS-EXE-009)" />
                <Input required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Full Name" />
                <Input type="email" required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="Email" />
                <Input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Initial Password (min 8)" />
                <Select required value={newRoleId} onChange={(e) => setNewRoleId(e.target.value)}>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </Select>
                <Select value={newBranchId} onChange={(e) => setNewBranchId(e.target.value)}>
                  <option value="">All / No Specific Branch</option>
                  {cfg?.branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </Select>
                <Select value={newDeptId} onChange={(e) => setNewDeptId(e.target.value)}>
                  <option value="">Department (Optional)</option>
                  {cfg?.departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </Select>
                <Button type="submit" size="sm">Create Employee</Button>
              </form>
            </Card>

            <Card className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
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
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={String(u.id)}>
                      <td className="p-3 font-mono">{u.employee_id}</td>
                      <td className="p-3 font-semibold">{u.full_name}</td>
                      <td className="p-3">{u.email}</td>
                      <td className="p-3">{u.role_name}</td>
                      <td className="p-3">{u.branch_name || '—'}</td>
                      <td className="p-3">
                        <span
                          className={`rounded-full px-2 py-0.5 font-semibold ${
                            u.account_status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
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
            </Card>
          </div>
        )}

        {tab === 'org' && cfg && (
          <div className="grid md:grid-cols-2 gap-5">
            <Card className="p-5 space-y-3">
              <h2 className="font-semibold text-sm text-[#0f2942]">Branches ({cfg.branches.length})</h2>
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
                <Input required value={branchCode} onChange={(e) => setBranchCode(e.target.value)} placeholder="Code (GOA-PNJ)" className="w-32" />
                <Input required value={branchName} onChange={(e) => setBranchName(e.target.value)} placeholder="Branch Name" />
                <Button type="submit" size="sm">Add</Button>
              </form>
              <div className="flex flex-wrap gap-1.5">
                {cfg.branches.map((b) => (
                  <span key={b.id} className="rounded bg-slate-100 px-2.5 py-1 text-xs font-medium">
                    {b.name} ({b.code})
                  </span>
                ))}
              </div>
            </Card>

            <Card className="p-5 space-y-3">
              <h2 className="font-semibold text-sm text-[#0f2942]">Complaint Categories ({cfg.categories.length})</h2>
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
                <Input required value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="New Category Name" />
                <Button type="submit" size="sm">Add</Button>
              </form>
              <div className="flex flex-wrap gap-1.5">
                {cfg.categories.map((c) => (
                  <span key={c.id} className="rounded bg-sky-50 border border-sky-200 px-2.5 py-1 text-xs font-medium">
                    {c.name}
                  </span>
                ))}
              </div>
            </Card>
          </div>
        )}

        {tab === 'sla' && cfg && (
          <div className="grid md:grid-cols-2 gap-5">
            <Card className="p-5 space-y-3">
              <h2 className="font-semibold text-sm text-[#0f2942]">SLA Policies (Working Minutes)</h2>
              <div className="space-y-2 text-xs">
                {cfg.slaPolicies.map((s) => (
                  <div key={s.priority} className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <strong>{s.priority}</strong>
                    <span>
                      First Response: {s.first_response_minutes}m &bull; Investigation: {s.investigation_review_minutes}m
                    </span>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-5 space-y-3">
              <h2 className="font-semibold text-sm text-[#0f2942]">Holiday Calendar</h2>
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
                <Input type="date" required value={holidayDate} onChange={(e) => setHolidayDate(e.target.value)} className="w-40" />
                <Input required value={holidayName} onChange={(e) => setHolidayName(e.target.value)} placeholder="Holiday Name" />
                <Button type="submit" size="sm">Add</Button>
              </form>
              <div className="space-y-1 text-xs">
                {cfg.holidays.map((h) => (
                  <div key={h.id} className="flex justify-between py-1 border-b border-slate-100">
                    <span><strong>{h.holiday_date}</strong> — {h.name}</span>
                    <button
                      onClick={() =>
                        act(async () => {
                          await apiFetch(`/api/admin/holidays/${h.id}`, { method: 'DELETE', authMode: 'staff' });
                        }, 'Holiday removed.')
                      }
                      className="text-red-600 hover:underline cursor-pointer"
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
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-sm text-[#0f2942]">Email Notification Queue &amp; Delivery Logs</h2>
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
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="p-2.5">Ticket</th>
                      <th className="p-2.5">Event</th>
                      <th className="p-2.5">Recipient</th>
                      <th className="p-2.5">Status</th>
                      <th className="p-2.5">Attempts</th>
                      <th className="p-2.5">Created</th>
                      <th className="p-2.5">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {notifications.map((n) => (
                      <tr key={String(n.id)}>
                        <td className="p-2.5 font-mono">{n.ticket_number || '—'}</td>
                        <td className="p-2.5">{n.event_type}</td>
                        <td className="p-2.5">{n.recipient_email}</td>
                        <td className="p-2.5 font-semibold">{n.status}</td>
                        <td className="p-2.5">{n.attempt_count}</td>
                        <td className="p-2.5">{formatIST(String(n.created_at))}</td>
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
              <Card className="p-5 space-y-3">
                <h2 className="font-semibold text-sm text-[#0f2942]">Editable Email Templates</h2>
                <div className="space-y-3">
                  {cfg.emailTemplates.slice(0, 4).map((tpl) => (
                    <TemplateEditor key={tpl.key} tpl={tpl} onSave={(sub, body) =>
                      act(async () => {
                        await apiFetch(`/api/admin/email-templates/${tpl.key}`, {
                          method: 'PUT',
                          body: JSON.stringify({ subjectTemplate: sub, bodyTemplate: body }),
                          authMode: 'staff',
                        });
                      }, `Template ${tpl.name} saved.`)
                    } />
                  ))}
                </div>
              </Card>
            )}
          </div>
        )}

        {tab === 'audit' && (
          <Card className="p-5 space-y-3">
            <h2 className="font-semibold text-sm text-[#0f2942] flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" /> Security &amp; Activity Audit Logs
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="p-2.5">Time (IST)</th>
                    <th className="p-2.5">Actor</th>
                    <th className="p-2.5">Action</th>
                    <th className="p-2.5">Entity</th>
                    <th className="p-2.5">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.map((l) => (
                    <tr key={String(l.id)}>
                      <td className="p-2.5 whitespace-nowrap">{formatIST(String(l.created_at))}</td>
                      <td className="p-2.5">{String(l.actor_name || l.actor_type)}</td>
                      <td className="p-2.5 font-mono font-semibold text-[#0f2942]">{String(l.action)}</td>
                      <td className="p-2.5">{String(l.entity_type)} ({String(l.entity_id || '—')})</td>
                      <td className="p-2.5 font-mono">{String(l.ip_address || '—')}</td>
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
    <div className="rounded-lg border border-slate-200 p-3 space-y-2 text-xs">
      <div className="font-semibold text-[#0f2942]">{tpl.name} ({tpl.key})</div>
      <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
      <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} />
      <Button size="sm" variant="outline" onClick={() => onSave(subject, body)}>
        Save Template
      </Button>
    </div>
  );
}
