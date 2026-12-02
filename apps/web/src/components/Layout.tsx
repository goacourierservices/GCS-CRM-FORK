import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  FolderClosed,
  Headset,
  Home,
  Inbox,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Package,
  Search,
  Settings,
  User,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../lib/auth';
import { GcsBrandLogo, GoaSkylineSilhouette } from './GcsBrandMark';
import { cn } from './ui';

export function CustomerLayout({
  children,
  fullBleed = false,
}: {
  children: React.ReactNode;
  fullBleed?: boolean;
}) {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const nav = [
    { to: '/', label: 'Home', icon: Home },
    { to: '/raise-complaint', label: 'Raise a Complaint', icon: Headset },
    { to: '/track', label: 'Track Complaint', icon: Package },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F8FC] text-[#142A43]">
      <header className="sticky top-0 z-30 bg-[#0B1F35] text-white border-b border-white/10 overflow-hidden">
        <GoaSkylineSilhouette className="hidden xl:block pointer-events-none select-none absolute right-4 bottom-0 h-14 w-auto text-[#4C89C8]/25" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-8">
          <div className="flex items-center gap-5 shrink-0">
            <Link
              to="/"
              onClick={() => setMobileMenuOpen(false)}
              className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1675D1] rounded-lg"
            >
              <GcsBrandLogo variant="header" />
            </Link>
            <span className="hidden md:block h-7 w-px bg-white/15" aria-hidden="true" />
          </div>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-2 lg:gap-3">
            <nav className="flex items-center gap-1 lg:gap-2" aria-label="Main navigation">
              {nav.map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={cn(
                      'inline-flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-semibold whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1675D1]',
                      active
                        ? 'bg-white text-[#0B1F35] shadow-xs'
                        : 'text-slate-200 hover:text-white hover:bg-white/10'
                    )}
                  >
                    <Icon
                      className={cn(
                        'w-3.5 h-3.5 shrink-0',
                        active ? 'text-[#C8202F]' : 'text-slate-300'
                      )}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <Link
              to="/staff/login"
              className="ml-1 inline-flex items-center gap-2 px-4 py-2 rounded-full border border-white/30 bg-[#102C49]/80 text-[13px] font-semibold text-white hover:bg-white hover:text-[#0B1F35] whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1675D1]"
            >
              <Briefcase className="w-3.5 h-3.5 shrink-0" />
              <span>Staff Portal</span>
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-white/15 text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Responsive Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/10 bg-[#0B1F35] px-4 py-3 space-y-1">
            {nav.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    'flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors',
                    active ? 'bg-white text-[#0B1F35] font-semibold' : 'text-slate-200 hover:bg-white/10'
                  )}
                >
                  <Icon className={cn('w-4 h-4', active ? 'text-[#C8202F]' : 'text-slate-300')} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <div className="pt-2 border-t border-white/10">
              <Link
                to="/staff/login"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-lg border border-white/25 bg-white/10 text-sm font-semibold text-white hover:bg-white/20"
              >
                <Briefcase className="w-4 h-4" />
                Staff Portal
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className={cn('flex-1 w-full', fullBleed ? '' : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10')}>
        {children}
      </main>

      <footer className="bg-white border-t border-[#E3EAF2] text-[#65758A]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <Link to="/" className="shrink-0">
                <GcsBrandLogo variant="footer" />
              </Link>
              <span className="hidden sm:inline text-[#C7D5E4]" aria-hidden="true">
                &bull;
              </span>
              <p className="text-xs font-medium text-[#142A43]">Every Issue Matters. Every Ticket Tracked.</p>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
              <div className="flex items-center gap-1.5 text-[#65758A]">
                <Clock className="w-3.5 h-3.5 text-[#1675D1]" />
                <span>Mon&ndash;Sat, 9:30 AM &ndash; 6:00 PM IST</span>
              </div>
              <span className="hidden sm:inline text-[#E3EAF2]" aria-hidden="true">
                |
              </span>
              <a
                href="mailto:support@goacourierservices.com"
                className="inline-flex items-center gap-1.5 text-[#142A43] font-medium hover:text-[#1675D1] transition-colors"
              >
                <Mail className="w-3.5 h-3.5 text-[#1675D1]" />
                support@goacourierservices.com
              </a>
              <span className="hidden sm:inline text-[#E3EAF2]" aria-hidden="true">
                |
              </span>
              <nav className="flex items-center gap-4 font-medium text-[#102C49]" aria-label="Footer navigation">
                <Link to="/raise-complaint" className="hover:text-[#1675D1] transition-colors whitespace-nowrap">
                  Raise a Complaint
                </Link>
                <Link to="/track" className="hover:text-[#1675D1] transition-colors whitespace-nowrap">
                  Track Complaint
                </Link>
                <Link to="/staff/login" className="hover:text-[#1675D1] transition-colors whitespace-nowrap">
                  Staff Portal
                </Link>
              </nav>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

interface SidebarCounts {
  myTickets: number;
  pending: number;
  escalated: number;
  followups: number;
}

export function StaffLayout({ children }: { children: React.ReactNode }) {
  const { user, logout, hasPerm } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const [counts, setCounts] = useState<SidebarCounts | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiFetch<{
        counts: { inProgress: number; assigned: number; awaitingResponse: number; escalated: number };
        followups: Array<unknown>;
      }>('/api/staff/dashboard', { authMode: 'staff' }),
      apiFetch<{ tickets: Array<unknown> }>('/api/staff/tickets?mine=true', { authMode: 'staff' }),
    ])
      .then(([dash, mine]) => {
        if (cancelled) return;
        setCounts({
          myTickets: mine.tickets.length,
          pending: dash.counts.inProgress + dash.counts.assigned + dash.counts.awaitingResponse,
          escalated: dash.counts.escalated,
          followups: dash.followups.length,
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [location.pathname]);

  const initials = (user?.fullName || 'GCS')
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  const workspaceNav = [
    { to: '/staff', label: 'Dashboard', icon: LayoutDashboard, exact: true, badge: null as number | null },
    { to: '/staff/tickets', label: 'All Tickets', icon: ClipboardList, exact: true, badge: null },
    {
      to: '/staff/tickets?mine=true',
      label: 'My Tickets',
      icon: Inbox,
      badge: counts?.myTickets ?? null,
      badgeTone: 'bg-[#C8202F] text-white',
    },
    {
      to: '/staff/tickets?pending=true',
      label: 'Pending Tickets',
      icon: Clock,
      badge: counts?.pending ?? null,
      badgeTone: 'bg-[#C8202F] text-white',
    },
    {
      to: '/staff/tickets?status=ESCALATED',
      label: 'Escalated Tickets',
      icon: AlertTriangle,
      badge: counts?.escalated ?? null,
      badgeTone: 'bg-[#C8202F] text-white',
    },
    { to: '/staff/tickets?status=RESOLVED', label: 'Resolved Tickets', icon: CheckCircle2, badge: null },
    { to: '/staff/tickets?status=CLOSED', label: 'Closed Tickets', icon: FolderClosed, badge: null },
  ];

  const insightsNav = [
    ...(hasPerm('report:view') ? [{ to: '/management', label: 'Reports', icon: BarChart3 }] : []),
    ...(hasPerm('admin:users') || hasPerm('admin:config') || hasPerm('admin:audit_logs')
      ? [{ to: '/admin', label: 'Settings', icon: Settings }]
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
    <div className="flex flex-col h-full bg-[#0B1F35] text-white">
      <div className="h-16 px-4 border-b border-white/10 flex items-center justify-between">
        <Link to="/staff" onClick={() => setSidebarOpen(false)}>
          <GcsBrandLogo variant="sidebar" />
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-2 rounded-lg text-slate-300 hover:bg-white/10 cursor-pointer"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div>
          <div className="px-3 mb-2 flex items-center gap-2 text-[11px] font-semibold tracking-wider text-slate-400">
            <Briefcase className="w-3.5 h-3.5 text-[#9EC5ED]" />
            <span>Staff Portal</span>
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
                    'flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-[13px] font-medium whitespace-nowrap transition-colors duration-150',
                    active
                      ? 'bg-[#1675D1] text-white font-semibold'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  )}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className={cn('w-4 h-4 shrink-0', active ? 'text-white' : 'text-slate-400')} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== null && item.badge > 0 && (
                    <span
                      className={cn(
                        'px-1.5 py-0.5 rounded-full text-[10px] font-bold font-mono tabular-nums leading-none shrink-0',
                        active ? 'bg-white text-[#102C49]' : item.badgeTone || 'bg-white/15 text-white'
                      )}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="pt-3 border-t border-white/10">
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
                    'flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] font-medium whitespace-nowrap transition-colors duration-150',
                    active
                      ? 'bg-[#1675D1] text-white font-semibold'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  )}
                >
                  <Icon className={cn('w-4 h-4 shrink-0', active ? 'text-white' : 'text-slate-400')} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      <div className="p-3.5 border-t border-white/10 bg-[#081728] space-y-2.5">
        <button
          type="button"
          onClick={() => {
            logout();
            navigate('/staff/login');
          }}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-[#C8202F] text-xs font-semibold text-white transition-colors duration-150 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F5F8FC] text-[#142A43]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen border-r border-[#E3EAF2]">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#0B1F35]/60 backdrop-blur-xs" onClick={() => setSidebarOpen(false)} />
          <div className="relative w-64 max-w-[82vw] h-full z-10">{renderSidebarContent()}</div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-[#E3EAF2] px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#E3EAF2] text-[#142A43] hover:bg-[#F5F8FC] cursor-pointer"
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
              <Search className="w-4 h-4 text-[#65758A] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search ticket #, tracking #, or customer..."
                className="w-full h-9 rounded-lg border border-[#E3EAF2] bg-[#F5F8FC] pl-9 pr-3 text-xs text-[#142A43] placeholder:text-[#65758A]/75 focus:bg-white focus:border-[#1675D1] focus:outline-none focus:ring-2 focus:ring-[#1675D1]/15"
              />
            </form>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 text-xs shrink-0">
            <Link
              to="/staff/tickets?overdue=true"
              title="SLA & Follow-up Alerts"
              className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#E3EAF2] bg-white text-[#102C49] hover:bg-[#F5F8FC] transition-colors"
            >
              <Bell className="w-4 h-4" />
              {counts && counts.followups > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C8202F] text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center">
                  {counts.followups}
                </span>
              )}
            </Link>

            <Link
              to="/staff/profile"
              className="hidden sm:flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-lg hover:bg-[#F5F8FC] transition-colors"
            >
              <div className="w-8 h-8 rounded-full bg-[#102C49] text-white text-xs font-bold flex items-center justify-center shrink-0">
                {initials}
              </div>
              <div className="text-left leading-tight">
                <div className="text-xs font-bold text-[#102C49] whitespace-nowrap">{user?.fullName}</div>
                <div className="text-[11px] text-[#65758A] whitespace-nowrap">{user?.roleName}</div>
              </div>
            </Link>

            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-[#102C49] hover:text-[#1675D1] font-semibold px-3 py-1.5 rounded-lg border border-[#E3EAF2] bg-white hover:bg-[#F5F8FC] whitespace-nowrap transition-colors"
            >
              <span className="hidden md:inline">Customer Portal</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
