import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch, getStaffToken, setStaffToken } from './api';

export interface StaffUser {
  id: string;
  employeeId: string;
  fullName: string;
  email: string;
  roleCode: string;
  roleName: string;
  branchId: string | null;
  branchName?: string | null;
  departmentId: string | null;
  departmentName?: string | null;
  designation?: string | null;
  phone?: string | null;
  lastLoginAt?: string | null;
  permissions: string[];
}

interface AuthContextValue {
  user: StaffUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
  hasPerm: (perm: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    const token = getStaffToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await apiFetch<{ user: StaffUser }>('/api/auth/me', { authMode: 'staff' });
      setUser(res.user);
    } catch {
      setStaffToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const login = async (email: string, password: string) => {
    const res = await apiFetch<{ token: string; user: StaffUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setStaffToken(res.token);
    setUser(res.user);
  };

  const logout = () => {
    setStaffToken(null);
    setUser(null);
  };

  const hasPerm = (perm: string) => Boolean(user?.permissions.includes(perm));

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refresh, hasPerm }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
