import React, { useEffect, useState } from 'react';
import { KeyRound, Save, UserCheck } from 'lucide-react';
import { StaffLayout } from '../../components/Layout';
import { Button, Card, Input, Select } from '../../components/ui';
import { apiFetch, formatIST } from '../../lib/api';
import { useAuth } from '../../lib/auth';

export function ProfilePage() {
  const { user, refresh } = useAuth();
  const [departments, setDepartments] = useState<Array<{ id: string; name: string }>>([]);

  // Editable personal information
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [designation, setDesignation] = useState(user?.designation || '');
  const [departmentId, setDepartmentId] = useState(user?.departmentId || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  // Password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ departments: Array<{ id: string; name: string }> }>('/api/staff/directory', { authMode: 'staff' })
      .then((res) => setDepartments(res.departments || []))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName || '');
    setEmail(user.email || '');
    setPhone(user.phone || '');
    setDesignation(user.designation || '');
    setDepartmentId(user.departmentId || '');
  }, [user]);

  const handleProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setProfileErr(null);
    setSavingProfile(true);
    try {
      await apiFetch('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName,
          email,
          phone: phone.trim() ? phone.trim() : null,
          designation: designation.trim() ? designation.trim() : null,
          departmentId: departmentId || null,
        }),
        authMode: 'staff',
      });
      await refresh();
      setProfileMsg('Profile information updated successfully.');
    } catch (e2) {
      setProfileErr(e2 instanceof Error ? e2.message : 'Unable to update profile information.');
    } finally {
      setSavingProfile(false);
    }
  };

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
      <div className="max-w-2xl space-y-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#0B4A99] font-display tracking-tight">My profile</h1>
          <p className="text-xs text-[#5C7089] mt-0.5">
            Update your staff details, contact information, and password.
          </p>
        </div>

        <Card className="p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3EAF2] pb-2.5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0B4A99] font-display">
              <UserCheck className="w-4 h-4 text-[#0B5ED7]" />
              <span>Employee account details</span>
            </div>
            <span className="font-mono text-xs font-semibold text-[#0B4A99] bg-[#F4F8FD] border border-[#D6E3F2] rounded-md px-2 py-0.5 tabular-nums">
              {user?.employeeId}
            </span>
          </div>

          {profileMsg && (
            <div className="rounded-lg bg-[#E9F8F1] border border-[#BCE6D3] p-2.5 text-xs sm:text-[13px] text-[#0E6E4A]">
              {profileMsg}
            </div>
          )}
          {profileErr && (
            <div className="rounded-lg bg-[#FEF1EC] border border-[#F4C4B2] p-2.5 text-xs sm:text-[13px] text-[#9E1724]">
              {profileErr}
            </div>
          )}

          <form onSubmit={handleProfileUpdate} className="space-y-3.5">
            <div className="grid sm:grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-[11.5px] font-bold text-[#0B4A99] mb-1">Full name *</label>
                <Input
                  required
                  minLength={2}
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter full name"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-bold text-[#0B4A99] mb-1">Login email *</label>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@goacourierservices.com"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-bold text-[#0B4A99] mb-1">Phone number</label>
                <Input
                  value={phone}
                  maxLength={30}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g., +91 98220 00000"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-bold text-[#0B4A99] mb-1">Designation</label>
                <Input
                  value={designation}
                  maxLength={100}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="Type designation (e.g. Packing Executive)"
                />
              </div>
              <div>
                <label className="block text-[11.5px] font-bold text-[#0B4A99] mb-1">Department</label>
                <Select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                  <option value="">No specific department</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="rounded-lg bg-[#F4F8FD] border border-[#E3EAF2] px-3 py-2 flex flex-col justify-center">
                <div className="text-[10.5px] font-semibold text-[#5C7089]">
                  Assigned branch &amp; role (managed by Admin)
                </div>
                <div className="text-xs font-semibold text-[#0B4A99] mt-0.5">
                  {user?.branchName || 'All / HQ'} &middot; {user?.roleName || 'Staff'}
                </div>
                <div className="font-mono text-[10.5px] text-[#5C7089] mt-0.5 tabular-nums">
                  Last login: {formatIST(user?.lastLoginAt)}
                </div>
              </div>
            </div>

            <div>
              <Button type="submit" variant="secondary" className="rounded-full" disabled={savingProfile}>
                <Save className="w-3.5 h-3.5" />
                {savingProfile ? 'Saving changes...' : 'Save profile changes'}
              </Button>
            </div>
          </form>
        </Card>

        <Card className="p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center gap-2 text-sm font-bold text-[#0B4A99] font-display border-b border-[#E3EAF2] pb-2.5">
            <KeyRound className="w-4 h-4 text-[#0B5ED7]" />
            <span>Change password</span>
          </div>
          {msg && (
            <div className="rounded-lg bg-[#E9F8F1] border border-[#BCE6D3] p-2.5 text-xs sm:text-[13px] text-[#0E6E4A]">
              {msg}
            </div>
          )}
          {err && (
            <div className="rounded-lg bg-[#FEF1EC] border border-[#F4C4B2] p-2.5 text-xs sm:text-[13px] text-[#9E1724]">
              {err}
            </div>
          )}
          <form onSubmit={handlePasswordChange} className="space-y-2.5 max-w-md">
            <div>
              <label className="block text-[11.5px] font-bold text-[#0B4A99] mb-1">Current password</label>
              <Input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-[11.5px] font-bold text-[#0B4A99] mb-1">New password (min 8 chars)</label>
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
