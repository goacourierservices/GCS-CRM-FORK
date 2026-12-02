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
          <h1 className="text-2xl font-bold text-[#102C49] font-display tracking-tight">My Profile</h1>
          <p className="text-sm text-[#65758A] mt-0.5">View your account details and update your password.</p>
        </div>

        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#102C49] font-display border-b border-[#E3EAF2] pb-3">
            <UserCheck className="w-4 h-4 text-[#1675D1]" />
            <span>Employee Account Details</span>
          </div>
          <div className="grid sm:grid-cols-2 gap-4 text-sm">
            <div>
              <div className="text-xs text-[#65758A]">Full Name</div>
              <div className="font-semibold text-[#102C49] mt-0.5">{user?.fullName}</div>
            </div>
            <div>
              <div className="text-xs text-[#65758A]">Employee ID</div>
              <div className="font-mono font-semibold text-[#102C49] mt-0.5 tabular-nums">{user?.employeeId}</div>
            </div>
            <div>
              <div className="text-xs text-[#65758A]">Email</div>
              <div className="text-[#142A43] mt-0.5">{user?.email}</div>
            </div>
            <div>
              <div className="text-xs text-[#65758A]">Designation</div>
              <div className="font-medium text-[#142A43] mt-0.5">{user?.designation || '\u2014'}</div>
            </div>
            <div>
              <div className="text-xs text-[#65758A]">Branch</div>
              <div className="text-[#142A43] mt-0.5">{user?.branchName || 'All / HQ'}</div>
            </div>
            <div>
              <div className="text-xs text-[#65758A]">Department</div>
              <div className="text-[#142A43] mt-0.5">{user?.departmentName || '\u2014'}</div>
            </div>
            <div>
              <div className="text-xs text-[#65758A]">Last Login</div>
              <div className="font-mono text-xs text-[#142A43] mt-0.5 tabular-nums">
                {formatIST(user?.lastLoginAt)}
              </div>
            </div>
          </div>
        </Card>

        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[#102C49] font-display border-b border-[#E3EAF2] pb-3">
            <KeyRound className="w-4 h-4 text-[#1675D1]" />
            <span>Change Password</span>
          </div>
          {msg && (
            <div className="rounded-lg bg-[#E9F8F1] border border-[#BCE6D3] p-3 text-sm text-[#0E6E4A]">{msg}</div>
          )}
          {err && (
            <div className="rounded-lg bg-[#FDECEF] border border-[#F6C4CC] p-3 text-sm text-[#9E1724]">{err}</div>
          )}
          <form onSubmit={handlePasswordChange} className="space-y-3 max-w-md">
            <div>
              <label className="block text-xs font-semibold text-[#102C49] mb-1">Current Password</label>
              <Input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102C49] mb-1">New Password (min 8 chars)</label>
              <Input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <Button type="submit">Update Password</Button>
          </form>
        </Card>
      </div>
    </StaffLayout>
  );
}
