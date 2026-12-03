import React, { useEffect, useRef, useState } from 'react';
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
  Phone,
  Search,
  Settings,
  Ticket,
  User,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../lib/auth';
import { GcsBrandLogo } from './GcsBrandMark';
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
    { to: '/', label: 'Ticket Portal', icon: Ticket, pillCta: true },
    { to: '/raise-complaint', label: 'Raise a Ticket', icon: Headset, pillCta: false },
    { to: '/track', label: 'Track a Ticket', icon: Search, pillCta: false },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#EDF4FC] via-[#F4F8FD] to-[#EBF2FB] text-[#142A43]">
      {/* Top Utility Bar + Clean White Main Navbar */}
      <header className="sticky top-0 z-30 shadow-[0_4px_18px_rgba(11,31,53,0.06)]">
        <div className="bg-[#09244D] text-slate-200 border-b border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-9 flex items-center justify-between gap-4 text-[11px]">
            <div className="flex items-center gap-3 sm:gap-5 overflow-x-auto whitespace-nowrap">
              <span className="inline-flex items-center gap-1.5 text-slate-200">
                <Clock className="w-3.5 h-3.5 text-[#9EC5ED] shrink-0" />
                <span>Mon &ndash; Sat: 9:30 AM &ndash; 6:00 PM</span>
              </span>
              <span className="hidden sm:inline text-white/25" aria-hidden="true">|</span>
              <span className="hidden sm:inline-flex items-center gap-1.5 text-slate-200">
                <Phone className="w-3.5 h-3.5 text-[#9EC5ED] shrink-0" />
                <span className="tabular-nums">+91 98220 33760 &nbsp;|&nbsp; +91 70661 74408</span>
              </span>
              <span className="hidden md:inline text-white/25" aria-hidden="true">|</span>
              <a
                href="mailto:info@goacourierservices.com"
                className="hidden md:inline-flex items-center gap-1.5 text-slate-100 hover:text-white transition-colors"
              >
                <Mail className="w-3.5 h-3.5 text-[#9EC5ED] shrink-0" />
                <span>info@goacourierservices.com</span>
              </a>
            </div>

            <Link
              to="/staff/login"
              className="hidden sm:inline-flex items-center gap-1.5 text-slate-200 hover:text-white font-medium whitespace-nowrap shrink-0 transition-colors"
            >
              <Briefcase className="w-3 h-3 text-[#9EC5ED]" />
              <span>Staff Portal</span>
            </Link>
          </div>
        </div>

        <div className="bg-white border-b border-[#DCE8F6]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            <Link
              to="/"
              onClick={() => setMobileMenuOpen(false)}
              className="shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B66E4] rounded-lg"
            >
              <GcsBrandLogo variant="light" />
            </Link>

            {/* Desktop Navigation */}
            <nav className="hidden md:flex items-center gap-2 lg:gap-4" aria-label="Main navigation">
              {nav.map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={cn(
                      'inline-flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-semibold whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B66E4]',
                      active
                        ? 'bg-gradient-to-r from-[#C8202F] to-[#DE2B3A] text-white shadow-[0_6px_16px_rgba(200,32,47,0.28)]'
                        : 'text-[#142A43] hover:text-[#0B66E4] hover:bg-[#F2F7FD]'
                    )}
                  >
                    <Icon
                      className={cn(
                        'w-3.5 h-3.5 shrink-0',
                        active ? 'text-white' : 'text-[#65758A]'
                      )}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              <Link
                to="/staff/login"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D4E2F2] bg-[#F6F9FD] text-[13px] font-semibold text-[#102C49] hover:border-[#0B66E4] hover:text-[#0B66E4] whitespace-nowrap shrink-0 transition-colors"
              >
                <Briefcase className="w-3.5 h-3.5 text-[#0B66E4]" />
                <span>Support Login</span>
              </Link>
            </nav>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-[#D4E2F2] text-[#102C49] hover:bg-[#F2F7FD] transition-colors cursor-pointer"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Responsive Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden border-b border-[#DCE8F6] bg-white px-4 py-3 space-y-1.5 shadow-md">
            {nav.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    'flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors',
                    active
                      ? 'bg-gradient-to-r from-[#C8202F] to-[#DE2B3A] text-white'
                      : 'text-[#142A43] hover:bg-[#F2F7FD]'
                  )}
                >
                  <Icon className={cn('w-4 h-4', active ? 'text-white' : 'text-[#0B66E4]')} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <div className="pt-2 border-t border-[#E3EAF2]">
              <Link
                to="/staff/login"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl border border-[#D4E2F2] bg-[#F6F9FD] text-sm font-semibold text-[#102C49] hover:border-[#0B66E4]"
              >
                <Briefcase className="w-4 h-4 text-[#0B66E4]" />
                Staff Portal
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className={cn('flex-1 w-full', fullBleed ? '' : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10')}>
        {children}
      </main>

      <footer className="relative bg-[#072146] text-white mt-auto">
        {/* Sweeping red + navy curve separator */}
        <div className="w-full overflow-hidden leading-none bg-transparent -mt-6 sm:-mt-8 pointer-events-none select-none" aria-hidden="true">
          <svg viewBox="0 0 1440 48" preserveAspectRatio="none" className="w-full h-7 sm:h-10 block">
            <path d="M0,10 C380,46 1060,46 1440,10 L1440,48 L0,48 Z" fill="#C8202F" />
            <path d="M0,18 C380,50 1060,50 1440,18 L1440,48 L0,48 Z" fill="#072146" />
          </svg>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-7 items-start">
          <div className="lg:col-span-3 space-y-2.5">
            <Link to="/" className="inline-block">
              <GcsBrandLogo variant="header" />
            </Link>
            <p className="text-xs text-slate-300 leading-relaxed">
              Every Issue Matters. Every Ticket Tracked.
            </p>
          </div>

          <div className="lg:col-span-3 flex items-start gap-3 text-xs">
            <Ticket className="w-4 h-4 text-[#9EC5ED] shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-white">GCS Ticket Portal</div>
              <p className="text-slate-300 mt-1 leading-relaxed">
                A dedicated platform to raise, track, and resolve your service tickets.
              </p>
            </div>
          </div>

          <div className="lg:col-span-2 flex items-start gap-2.5 text-xs">
            <Phone className="w-4 h-4 text-[#9EC5ED] shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-white">Call Us</div>
              <div className="text-slate-300 mt-1 tabular-nums">+91 98220 33760</div>
              <div className="text-slate-300 tabular-nums">+91 70661 74408</div>
            </div>
          </div>

          <div className="lg:col-span-2 flex items-start gap-2.5 text-xs">
            <Mail className="w-4 h-4 text-[#9EC5ED] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="font-bold text-white">Email Us</div>
              <a
                href="mailto:info@goacourierservices.com"
                className="text-slate-300 hover:text-white mt-1 block break-all transition-colors"
              >
                info@goacourierservices.com
              </a>
            </div>
          </div>

          <div className="lg:col-span-2 flex items-start gap-2.5 text-xs">
            <Clock className="w-4 h-4 text-[#9EC5ED] shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-white">Support Hours</div>
              <div className="text-slate-300 mt-1">Mon &ndash; Sat: 9:30 AM &ndash; 6:00 PM IST</div>
            </div>
          </div>
        </div>

        <div className="border-t border-white/10 bg-[#051836]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-300">
            <span>&copy; 2026 Goa Courier Services&trade;. All Rights Reserved.</span>
            <nav className="flex items-center gap-4 font-medium text-slate-200" aria-label="Footer navigation">
              <Link to="/raise-complaint" className="hover:text-white transition-colors">
                Raise a Ticket
              </Link>
              <Link to="/track" className="hover:text-white transition-colors">
                Track a Ticket
              </Link>
              <Link to="/staff/login" className="hover:text-white transition-colors">
                Staff Portal
              </Link>
            </nav>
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
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [counts, setCounts] = useState<SidebarCounts | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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
    <div className="relative flex flex-col h-full bg-gradient-to-b from-[#061935] via-[#092144] to-[#061832] text-white overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute -bottom-12 -left-10 w-64 h-44 rounded-full bg-[#15427E]/25 blur-xl"
      />

      <div className="relative h-16 px-4 border-b border-white/10 flex items-center justify-between">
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

      <div className="relative flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div>
          <div className="px-3 mb-2 flex items-center gap-2 text-[11px] font-semibold tracking-wider text-slate-300/80">
            <Home className="w-3.5 h-3.5 text-[#9EC5ED]" />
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
                    'flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-[13px] font-medium whitespace-nowrap transition-all duration-150',
                    active
                      ? 'bg-gradient-to-r from-[#0A62DF] to-[#1D82F5] text-white font-semibold shadow-[0_6px_16px_rgba(11,98,223,0.35)]'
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
                        'min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-bold font-mono tabular-nums leading-none shrink-0 flex items-center justify-center',
                        active ? 'bg-white text-[#0B5AD9]' : item.badgeTone || 'bg-white/15 text-white'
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
                    'flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-medium whitespace-nowrap transition-all duration-150',
                    active
                      ? 'bg-gradient-to-r from-[#0A62DF] to-[#1D82F5] text-white font-semibold shadow-[0_6px_16px_rgba(11,98,223,0.35)]'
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

      <div className="relative p-3.5 border-t border-white/10 bg-[#05142B]/80">
        <button
          type="button"
          onClick={() => {
            logout();
            navigate('/staff/login');
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-white/25 bg-white/5 hover:bg-[#C8202F] hover:border-[#C8202F] text-xs font-semibold text-white transition-colors duration-150 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-gradient-to-b from-[#EDF4FC] via-[#F3F8FD] to-[#EBF2FB] text-[#142A43]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen border-r border-[#DCE8F6]">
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
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-xs border-b border-[#DCE8F6] px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-lg">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-[#DCE8F6] text-[#142A43] hover:bg-[#F5F8FC] cursor-pointer"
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
              <Search className="w-4 h-4 text-[#65758A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search ticket #, tracking #, or customer..."
                className="w-full h-10 rounded-xl border border-[#D4E2F2] bg-[#F6F9FD] pl-10 pr-16 text-xs text-[#142A43] placeholder:text-[#65758A]/75 focus:bg-white focus:border-[#0B66E4] focus:outline-none focus:ring-2 focus:ring-[#0B66E4]/15"
              />
              <kbd className="hidden sm:inline-flex items-center rounded-md border border-[#D4E2F2] bg-white px-1.5 py-0.5 text-[10px] font-mono font-semibold text-[#65758A] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                Ctrl + K
              </kbd>
            </form>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 text-xs shrink-0">
            <Link
              to="/staff/tickets?overdue=true"
              title="SLA & Follow-up Alerts"
              className="relative inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#DCE8F6] bg-white text-[#102C49] hover:bg-[#F2F7FD] transition-colors"
            >
              <Bell className="w-4 h-4" />
              {counts && counts.followups > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D92D3B] text-white text-[10px] font-bold font-mono tabular-nums flex items-center justify-center">
                  {counts.followups}
                </span>
              )}
            </Link>

            <Link
              to="/staff/profile"
              className="hidden sm:flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-xl hover:bg-[#F2F7FD] transition-colors"
            >
              <div className="w-9 h-9 rounded-full bg-[#0B244B] text-white text-xs font-bold flex items-center justify-center shrink-0 shadow-xs">
                {initials}
              </div>
              <div className="text-left leading-tight">
                <div className="text-xs font-bold text-[#0B1F35] whitespace-nowrap">{user?.fullName}</div>
                <div className="text-[11px] text-[#65758A] whitespace-nowrap">
                  {user?.designation || user?.departmentName || 'Staff Operations'}
                </div>
              </div>
            </Link>

            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-[#0B1F35] hover:text-[#0B66E4] font-semibold px-3 sm:px-3.5 py-2 rounded-xl border border-[#D4E2F2] bg-white hover:border-[#0B66E4] whitespace-nowrap transition-colors shadow-2xs"
            >
              <span className="hidden lg:inline">Customer Portal</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </header>

        <main className="flex-1 p-3.5 sm:p-5 lg:p-7 max-w-[1440px] w-full mx-auto min-w-0">{children}</main>
      </div>
    </div>
  );
}
