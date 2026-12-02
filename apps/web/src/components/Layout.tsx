import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  ClipboardList,
  Clock,
  ExternalLink,
  FilePlus2,
  Home,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageSearch,
  Search,
  Settings,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { cn } from './ui';

export function CustomerLayout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const nav = [
    { to: '/', label: 'Home', icon: Home },
    { to: '/raise-complaint', label: 'Raise a Complaint', icon: FilePlus2 },
    { to: '/track', label: 'Track Complaint', icon: PackageSearch },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f7fb]">
      <header className="sticky top-0 z-30 bg-[#0b2239]/95 backdrop-blur-md text-white border-b border-white/10 shadow-sm">
        <div className="h-1 bg-gradient-to-r from-[#c81e2b] via-[#e11d48] to-[#c81e2b]" />
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#c81e2b] to-[#991b1b] flex items-center justify-center font-extrabold text-white text-sm tracking-tight shadow-sm ring-1 ring-white/20">
              GCS
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-[0.14em] text-sky-200/90 font-semibold">
                Goa Courier Services™
              </div>
              <div className="text-lg font-bold leading-tight tracking-tight font-display">GCS HELPDESK</div>
            </div>
          </Link>

          <nav className="flex items-center gap-1.5">
            {nav.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    'flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium transition',
                    active
                      ? 'bg-white text-[#0b2239] font-semibold shadow-xs'
                      : 'text-sky-100 hover:bg-white/10 hover:text-white'
                  )}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <Link
              to="/staff/login"
              className="ml-2 px-3.5 py-2 rounded-xl border border-white/20 bg-white/5 text-xs font-semibold text-sky-100 hover:bg-white/15 transition"
            >
              Staff Portal
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-8">{children}</main>

      <footer className="bg-white border-t border-slate-200/80 py-6 text-xs text-slate-500">
        <div className="max-w-6xl mx-auto px-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[#0b2239]">Goa Courier Services™</span>
            <span>&bull;</span>
            <span>Every Issue Matters. Every Ticket Tracked.</span>
          </div>
          <div className="flex items-center gap-4">
            <span>Mon–Sat, 9:30 AM – 6:00 PM IST</span>
            <span className="text-slate-300">|</span>
            <span>support@goacourierservices.com</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function StaffLayout({ children }: { children: React.ReactNode }) {
  const { user, logout, hasPerm } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');

  const initials = (user?.fullName || 'GCS')
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  const workspaceNav = [
    { to: '/staff', label: 'Dashboard', icon: LayoutDashboard, exact: true },
    { to: '/staff/tickets', label: 'All Tickets', icon: ClipboardList, exact: true },
    { to: '/staff/tickets?mine=true', label: 'My Tickets', icon: Inbox },
    { to: '/staff/tickets?pending=true', label: 'Pending Action', icon: Clock },
    { to: '/staff/tickets?overdue=true', label: 'SLA Overdue', icon: AlertTriangle },
  ];

  const insightsNav = [
    ...(hasPerm('report:view') ? [{ to: '/management', label: 'Management & Reports', icon: BarChart3 }] : []),
    ...(hasPerm('admin:users') || hasPerm('admin:config') || hasPerm('admin:audit_logs')
      ? [{ to: '/admin', label: 'Administration', icon: Settings }]
      : []),
    { to: '/staff/profile', label: 'My Profile', icon: User },
  ];

  const isNavActive = (to: string, exact?: boolean) => {
    const [path, search] = to.split('?');
    if (search) {
      return location.pathname === path && location.search === `?${search}`;
    }
    if (exact) {
      return location.pathname === path && !location.search;
    }
    return location.pathname.startsWith(path);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#0b2239] text-white">
      <div className="p-4 border-b border-white/10 flex items-center justify-between">
        <Link to="/staff" className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#c81e2b] to-[#991b1b] flex items-center justify-center font-extrabold text-xs tracking-tight shadow-sm ring-1 ring-white/20">
            GCS
          </div>
          <div>
            <div className="text-sm font-bold leading-none font-display tracking-tight">GCS HELPDESK</div>
            <div className="text-[11px] text-sky-300/80 mt-1">Staff Operations</div>
          </div>
        </Link>
        <button
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1 rounded-lg text-sky-200 hover:bg-white/10 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div>
          <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-sky-300/60">
            Ticket Workspace
          </div>
          <nav className="space-y-1">
            {workspaceNav.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item.to, item.exact);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setSidebarOpen(false)}
                  className={cn(
                    'flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium transition',
                    active
                      ? 'bg-white text-[#0b2239] font-semibold shadow-sm'
                      : 'text-sky-100/85 hover:bg-white/10 hover:text-white'
                  )}
                >
                  <Icon className={cn('w-4 h-4 shrink-0', active ? 'text-[#c81e2b]' : 'text-sky-300/80')} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div>
          <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-sky-300/60">
            Analytics &amp; System
          </div>
          <nav className="space-y-1">
            {insightsNav.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setSidebarOpen(false)}
                  className={cn(
                    'flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium transition',
                    active
                      ? 'bg-white text-[#0b2239] font-semibold shadow-sm'
                      : 'text-sky-100/85 hover:bg-white/10 hover:text-white'
                  )}
                >
                  <Icon className={cn('w-4 h-4 shrink-0', active ? 'text-[#c81e2b]' : 'text-sky-300/80')} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="p-3 border-t border-white/10 bg-[#081a2c] space-y-2.5">
        <div className="flex items-center gap-2.5 px-1">
          <div className="w-9 h-9 rounded-full bg-[#153659] border border-sky-400/30 flex items-center justify-center text-xs font-bold text-sky-100 shrink-0">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-white truncate">{user?.fullName}</div>
            <div className="text-[11px] text-sky-300/80 flex items-center gap-1 truncate">
              <ShieldCheck className="w-3 h-3 text-emerald-400 shrink-0" />
              <span className="truncate">{user?.roleName}</span>
            </div>
          </div>
        </div>
        <button
          onClick={() => {
            logout();
            navigate('/staff/login');
          }}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-[#c81e2b] text-xs font-semibold text-white transition cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f4f7fb]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen border-r border-slate-200/60">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs" onClick={() => setSidebarOpen(false)} />
          <div className="relative w-64 max-w-[80vw] h-full z-10">{renderSidebarContent()}</div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 lg:px-8 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-lg">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>

            <form
              className="relative flex-1"
              onSubmit={(e) => {
                e.preventDefault();
                navigate(`/staff/tickets${quickSearch.trim() ? `?q=${encodeURIComponent(quickSearch.trim())}` : ''}`);
              }}
            >
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Quick search ticket #, tracking #, or customer..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/80 pl-9 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#0b2239] focus:outline-none focus:ring-2 focus:ring-[#0b2239]/10"
              />
            </form>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-slate-600 font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              IST (Asia/Kolkata)
            </span>
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-slate-600 hover:text-[#0b2239] font-medium px-2.5 py-1.5 rounded-lg hover:bg-slate-100 transition"
            >
              <span>Customer Portal</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1400px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
