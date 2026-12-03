import React, { useState } from 'react';
import { KeyRound, UserCheck } from 'lucide-react';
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
      <div className="max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0B4A99] font-display tracking-tight">My profile</h1>
          <p className="text-sm text-[#5C7089] mt-0.5">View your account details and update your password.</p>
        </div>

        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0B4A99] font-display border-b border-[#E3EAF2] pb-3">
            <UserCheck className="w-4 h-4 text-[#0B5ED7]" />
            <span>Employee account details</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-4 text-sm">
            <div>
              <div className="text-xs text-[#5C7089]">Full name</div>
              <div className="font-semibold text-[#0B4A99] mt-0.5">{user?.fullName}</div>
            </div>
            <div>
              <div className="text-xs text-[#5C7089]">Employee ID</div>
              <div className="font-mono font-semibold text-[#0B4A99] mt-0.5 tabular-nums">{user?.employeeId}</div>
            </div>
            <div>
              <div className="text-xs text-[#5C7089]">Email</div>
              <div className="text-[#142A43] mt-0.5">{user?.email}</div>
            </div>
            <div>
              <div className="text-xs text-[#5C7089]">Designation</div>
              <div className="font-medium text-[#142A43] mt-0.5">{user?.designation || '\u2014'}</div>
            </div>
            <div>
              <div className="text-xs text-[#5C7089]">Branch</div>
              <div className="text-[#142A43] mt-0.5">{user?.branchName || 'All / HQ'}</div>
            </div>
            <div>
              <div className="text-xs text-[#5C7089]">Department</div>
              <div className="text-[#142A43] mt-0.5">{user?.departmentName || '\u2014'}</div>
            </div>
            <div>
              <div className="text-xs text-[#5C7089]">Last login</div>
              <div className="font-mono text-xs text-[#142A43] mt-0.5 tabular-nums">
                {formatIST(user?.lastLoginAt)}
              </div>
            </div>
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0B4A99] font-display border-b border-[#E3EAF2] pb-3">
            <KeyRound className="w-4 h-4 text-[#0B5ED7]" />
            <span>Change password</span>
          </div>
          {msg && (
            <div className="rounded-xl bg-[#E9F8F1] border border-[#BCE6D3] p-3 text-sm text-[#0E6E4A]">{msg}</div>
          )}
          {err && (
            <div className="rounded-xl bg-[#FEF1EC] border border-[#F4C4B2] p-3 text-sm text-[#9E1724]">{err}</div>
          )}
          <form onSubmit={handlePasswordChange} className="space-y-3 max-w-md">
            <div>
              <label className="block text-xs font-bold text-[#0B4A99] mb-1">Current password</label>
              <Input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#0B4A99] mb-1">New password (min 8 chars)</label>
              <Input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <Button type="submit" variant="secondary" className="rounded-full">
              Update password
            </Button>
          </form>
        </Card>
      </div>
    </StaffLayout>
  );
}
