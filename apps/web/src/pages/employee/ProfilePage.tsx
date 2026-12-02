import React, { useState } from 'react';
import { StaffLayout } from '../../components/Layout';
import { Button, Card, Input } from '../../components/ui';
import { apiFetch, formatIST } from '../../lib/api';
import { useAuth } from '../../lib/auth';

export function ProfilePage() {
  const { user } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
        authMode: 'staff',
      });
      setMsg('Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Unable to update password.');
    }
  };

  return (
    <StaffLayout>
      <div className="max-w-2xl space-y-6">
        <h1 className="text-2xl font-bold text-[#0f2942]">My Profile</h1>
        <Card className="p-6 grid sm:grid-cols-2 gap-4 text-sm">
          <div>
            <div className="text-xs text-slate-500">Full Name</div>
            <div className="font-semibold">{user?.fullName}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Employee ID</div>
            <div className="font-mono font-semibold">{user?.employeeId}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Email</div>
            <div>{user?.email}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Role</div>
            <div>{user?.roleName}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Branch</div>
            <div>{user?.branchName || 'All / HQ'}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Department</div>
            <div>{user?.departmentName || '—'}</div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Last Login</div>
            <div>{formatIST(user?.lastLoginAt)}</div>
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <h2 className="font-semibold text-[#0f2942]">Change Password</h2>
          {msg && <div className="rounded bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-700">{msg}</div>}
          {err && <div className="rounded bg-red-50 border border-red-200 p-3 text-sm text-red-700">{err}</div>}
          <form onSubmit={handlePasswordChange} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Current Password</label>
              <Input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">New Password (min 8 chars)</label>
              <Input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </div>
            <Button type="submit">Update Password</Button>
          </form>
        </Card>
      </div>
    </StaffLayout>
  );
}
