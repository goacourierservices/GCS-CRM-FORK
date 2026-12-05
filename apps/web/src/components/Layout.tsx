import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  FolderClosed,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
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
  showUtilityBar = false,
  hideChrome = false,
}: {
  children: React.ReactNode;
  fullBleed?: boolean;
  showUtilityBar?: boolean;
  hideChrome?: boolean;
}) {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [branding, setBranding] = useState<{ supportEmail?: string; supportPhone?: string }>({});

  useEffect(() => {
    let cancelled = false;
    apiFetch<{ branding?: { supportEmail?: string; supportPhone?: string } }>('/api/public/config')
      .then((cfg) => {
        if (!cancelled && cfg.branding) setBranding(cfg.branding);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  if (hideChrome) {
    return <div className="min-h-screen bg-[#ECF3FA] text-[#142A43]">{children}</div>;
  }

  const supportEmail = branding.supportEmail || 'support@goacourierservices.com';
  const supportPhone = branding.supportPhone || '+91 832 270 0000';

  const navLinks = [
    { to: '/raise-complaint', label: 'Raise a ticket', active: location.pathname === '/raise-complaint', hashId: null },
    { to: '/track', label: 'Track a ticket', active: location.pathname === '/track', hashId: null },
    { to: '/#how-it-works', label: 'How it works', active: location.hash === '#how-it-works', hashId: 'how-it-works' },
  ];

  const handleNavClick = (hashId: string | null) => {
    setMobileMenuOpen(false);
    if (hashId && location.pathname === '/') {
      window.setTimeout(() => {
        document.getElementById(hashId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 0);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#ECF3FA] text-[#142A43] overflow-x-clip">
      <header className="sticky top-0 z-30">
        {showUtilityBar && (
          <div className="bg-[#0B4A99] text-white text-[11px]">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 h-7 flex items-center justify-between gap-4">
              <span className="truncate font-medium text-white/95">
                Support desk open Mon to Sat, 9:30 AM to 6:30 PM IST
              </span>
              <span className="hidden sm:inline-flex items-center gap-2 text-white/95 whitespace-nowrap shrink-0 tabular-nums">
                <a href={`mailto:${supportEmail}`} className="hover:underline">
                  {supportEmail}
                </a>
                <span aria-hidden="true">&middot;</span>
                <a href={`tel:${supportPhone.replace(/\s+/g, '')}`} className="hover:underline">
                  {supportPhone}
                </a>
              </span>
            </div>
          </div>
        )}

        <div className="bg-white border-b border-[#D6E3F2]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
            <Link
              to="/"
              onClick={() => setMobileMenuOpen(false)}
              className="shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7] rounded-lg"
            >
              <GcsBrandLogo variant={showUtilityBar ? 'helpdesk' : 'compact'} />
            </Link>

            <nav className="hidden md:flex items-center gap-5" aria-label="Main navigation">
              {navLinks.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => handleNavClick(item.hashId)}
                  className={cn(
                    'text-[12.5px] font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7] rounded',
                    item.active ? 'text-[#D83A12]' : 'text-[#142A43] hover:text-[#0B4A99]'
                  )}
                >
                  {item.label}
                </Link>
              ))}

              <Link
                to="/staff/login"
                className="inline-flex items-center justify-center rounded-lg border border-[#C8DAEE] bg-white px-3.5 py-1 text-[12.5px] font-semibold text-[#0B4A99] hover:border-[#0B5ED7] hover:bg-[#F4F8FD] whitespace-nowrap shrink-0 transition-colors"
              >
                Staff login
              </Link>
            </nav>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#C8DAEE] text-[#0B4A99] hover:bg-[#F4F8FD] transition-colors cursor-pointer"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-b border-[#D6E3F2] bg-white px-4 py-2.5 space-y-1 shadow-md">
            {navLinks.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => handleNavClick(item.hashId)}
                className={cn(
                  'block px-3 py-2 rounded-lg text-[13px] font-semibold transition-colors',
                  item.active ? 'bg-[#FEF1EC] text-[#D83A12]' : 'text-[#142A43] hover:bg-[#F4F8FD]'
                )}
              >
                {item.label}
              </Link>
            ))}
            <div className="pt-2 border-t border-[#E3EAF2]">
              <Link
                to="/staff/login"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-center w-full px-3.5 py-2 rounded-lg border border-[#C8DAEE] bg-[#F4F8FD] text-[13px] font-semibold text-[#0B4A99] hover:border-[#0B5ED7]"
              >
                Staff login
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className={cn('flex-1 w-full', fullBleed ? '' : 'max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8')}>
        {children}
      </main>

      <footer className="bg-[#0B4A99] text-white mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <Link to="/" className="font-display font-bold text-sm tracking-tight text-white hover:opacity-90">
            Goa Courier Services&trade;
          </Link>

          <nav className="flex flex-wrap items-center justify-center gap-5 text-white/90 font-medium" aria-label="Footer navigation">
            <Link to="/raise-complaint" className="hover:text-white transition-colors">
              Raise a ticket
            </Link>
            <Link to="/track" className="hover:text-white transition-colors">
              Track a ticket
            </Link>
            <Link to="/staff/login" className="hover:text-white transition-colors">
              Staff login
            </Link>
          </nav>

          <div className="text-white/90 tabular-nums text-center sm:text-right">
            <a href={`mailto:${supportEmail}`} className="hover:underline">
              {supportEmail}
            </a>{' '}
            <span aria-hidden="true">&middot;</span>{' '}
            <a href={`tel:${supportPhone.replace(/\s+/g, '')}`} className="hover:underline">
              {supportPhone}
            </a>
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

export function StaffLayout({
  children,
  compactSidebar = false,
  hideTopBar = false,
}: {
  children: React.ReactNode;
  compactSidebar?: boolean;
  hideTopBar?: boolean;
}) {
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
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  const workspaceNav = [
    { to: '/staff', label: 'Dashboard', icon: LayoutDashboard, exact: true, badge: null as number | null },
    { to: '/staff/tickets', label: 'All tickets', icon: ClipboardList, exact: true, badge: null },
    {
      to: '/staff/tickets?mine=true',
      label: 'My tickets',
      icon: Inbox,
      badge: counts?.myTickets ?? null,
      badgeTone: 'bg-white/20 text-white',
    },
    {
      to: '/staff/tickets?pending=true',
      label: 'Pending',
      icon: Clock,
      badge: counts?.pending ?? null,
      badgeTone: 'bg-white/20 text-white',
    },
    {
      to: '/staff/tickets?status=ESCALATED',
      label: 'Escalated',
      icon: AlertTriangle,
      badge: counts?.escalated ?? null,
      badgeTone: 'bg-[#D83A12] text-white',
    },
    { to: '/staff/tickets?status=RESOLVED', label: 'Resolved', icon: CheckCircle2, badge: null },
    { to: '/staff/tickets?status=CLOSED', label: 'Closed', icon: FolderClosed, badge: null },
  ];

  const insightsNav = [
    ...(hasPerm('report:view') ? [{ to: '/management', label: 'Reports', icon: BarChart3 }] : []),
    ...(hasPerm('admin:users') || hasPerm('admin:config') || hasPerm('admin:audit_logs')
      ? [{ to: '/admin', label: 'Settings', icon: Settings }]
      : []),
    { to: '/staff/profile', label: 'My profile', icon: User },
  ];

  const compactNav = [
    { to: '/staff', label: 'Dashboard', icon: LayoutDashboard, active: location.pathname === '/staff' },
    {
      to: '/staff/tickets',
      label: 'Tickets',
      icon: ClipboardList,
      active: location.pathname.startsWith('/staff/tickets'),
    },
    ...(hasPerm('report:view')
      ? [{ to: '/management', label: 'Reports', icon: BarChart3, active: location.pathname.startsWith('/management') }]
      : []),
    ...(hasPerm('admin:users') || hasPerm('admin:config') || hasPerm('admin:audit_logs')
      ? [{ to: '/admin', label: 'Settings', icon: Settings, active: location.pathname.startsWith('/admin') }]
      : []),
    { to: '/staff/profile', label: 'My profile', icon: User, active: location.pathname === '/staff/profile' },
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

  const renderExpandedSidebar = () => (
    <div className="relative flex flex-col h-full bg-gradient-to-b from-[#0B4C9E] via-[#093F87] to-[#07316B] text-white overflow-hidden">
      <div className="px-3.5 py-3 flex items-center justify-between">
        <Link to="/staff" onClick={() => setSidebarOpen(false)}>
          <GcsBrandLogo variant="sidebar" />
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-white/80 hover:bg-white/10 cursor-pointer"
          aria-label="Close sidebar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2.5 py-1.5 space-y-3.5">
        <nav className="space-y-0.5" aria-label="Ticket queues">
          {workspaceNav.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.to, item.exact);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  'flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[12.5px] font-medium whitespace-nowrap transition-all duration-150',
                  active
                    ? 'bg-white text-[#0B4A99] font-semibold shadow-sm'
                    : 'text-white/85 hover:bg-white/10 hover:text-white'
                )}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Icon className={cn('w-3.5 h-3.5 shrink-0', active ? 'text-[#0B4A99]' : 'text-white/75')} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== null && item.badge > 0 && (
                  <span
                    className={cn(
                      'min-w-[20px] h-4.5 px-1.5 rounded-full text-[10px] font-bold font-mono tabular-nums leading-none shrink-0 flex items-center justify-center',
                      active ? 'bg-[#0B4A99] text-white' : item.badgeTone || 'bg-white/20 text-white'
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="pt-2.5 border-t border-white/15">
          <nav className="space-y-0.5" aria-label="Operations">
            {insightsNav.map((item) => {
              const Icon = item.icon;
              const active = isNavActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setSidebarOpen(false)}
                  className={cn(
                    'flex items-center gap-2 px-3 py-2 rounded-lg text-[12.5px] font-medium whitespace-nowrap transition-all duration-150',
                    active
                      ? 'bg-white text-[#0B4A99] font-semibold shadow-sm'
                      : 'text-white/85 hover:bg-white/10 hover:text-white'
                  )}
                >
                  <Icon className={cn('w-3.5 h-3.5 shrink-0', active ? 'text-[#0B4A99]' : 'text-white/75')} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Bottom Staff Profile Card + Sign Out */}
      <div className="p-2.5 border-t border-white/15">
        <div className="rounded-lg bg-white/10 border border-white/15 px-2.5 py-2 flex items-center justify-between gap-2">
          <Link to="/staff/profile" onClick={() => setSidebarOpen(false)} className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-full bg-[#D83A12] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="min-w-0 leading-tight">
              <div className="text-[11.5px] font-bold text-white truncate">{user?.fullName || 'Staff User'}</div>
              <div className="text-[10px] text-white/75 truncate">
                {user?.designation || user?.roleName || 'Support executive'}
              </div>
            </div>
          </Link>
          <button
            type="button"
            title="Sign Out"
            aria-label="Sign Out"
            onClick={() => {
              logout();
              navigate('/staff/login');
            }}
            className="p-1 rounded-md text-white/80 hover:text-white hover:bg-[#D83A12] transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  const renderCompactSidebar = () => (
    <div className="flex flex-col items-center justify-between h-full overflow-y-auto py-3 px-1.5 bg-gradient-to-b from-[#0B4C9E] via-[#093F87] to-[#07316B] text-white">
      <div className="flex flex-col items-center gap-4 w-full">
        <Link to="/staff" title="Goa Courier Services™ Helpdesk">
          <GcsBrandLogo variant="iconOnly" />
        </Link>

        <nav className="flex flex-col items-center gap-1.5 w-full" aria-label="Compact navigation">
          {compactNav.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                title={item.label}
                aria-label={item.label}
                className={cn(
                  'w-9 h-9 rounded-lg flex items-center justify-center transition-all duration-150',
                  item.active
                    ? 'bg-white text-[#0B4A99] shadow-sm'
                    : 'text-white/80 hover:bg-white/15 hover:text-white'
                )}
              >
                <Icon className="w-4 h-4" />
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="flex flex-col items-center gap-2">
        <Link
          to="/staff/profile"
          title={`${user?.fullName || 'Profile'} (${user?.designation || user?.roleName || 'Staff'})`}
          className="w-8 h-8 rounded-full bg-[#D83A12] text-white text-[11px] font-bold flex items-center justify-center shadow-xs"
        >
          {initials}
        </Link>
        <button
          type="button"
          title="Sign Out"
          aria-label="Sign Out"
          onClick={() => {
            logout();
            navigate('/staff/login');
          }}
          className="w-9 h-9 rounded-lg flex items-center justify-center text-white/80 hover:text-white hover:bg-[#D83A12] transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#ECF3FA] text-[#142A43] overflow-x-clip">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:block shrink-0 lg:sticky lg:top-0 lg:h-screen lg:self-start',
          compactSidebar ? 'w-[58px]' : 'w-52'
        )}
      >
        {compactSidebar ? renderCompactSidebar() : renderExpandedSidebar()}
      </aside>

      {/* Mobile Drawer (always full expanded menu) */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#072E66]/60 backdrop-blur-xs" onClick={() => setSidebarOpen(false)} />
          <div className="relative w-56 max-w-[82vw] h-full z-10 overscroll-contain">{renderExpandedSidebar()}</div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {hideTopBar ? (
          <header className="lg:hidden sticky top-0 z-20 h-12 bg-white border-b border-[#D6E3F2] px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#C8DAEE] text-[#0B4A99] hover:bg-[#F4F8FD] cursor-pointer"
                aria-label="Open navigation"
              >
                <Menu className="w-4 h-4" />
              </button>
              <GcsBrandLogo variant="compact" />
            </div>
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B4A99] hover:text-[#0B5ED7]"
            >
              <span>Portal</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </header>
        ) : (
          <header className="sticky top-0 z-20 h-13 bg-white/95 backdrop-blur-xs border-b border-[#D6E3F2] px-4 lg:px-5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-1 max-w-md min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden inline-flex items-center justify-center w-8.5 h-8.5 rounded-lg border border-[#C8DAEE] text-[#0B4A99] hover:bg-[#F4F8FD] cursor-pointer shrink-0"
                aria-label="Open navigation"
              >
                <Menu className="w-4 h-4" />
              </button>

              <form
                className="relative flex-1 min-w-0"
                onSubmit={(e) => {
                  e.preventDefault();
                  navigate(`/staff/tickets${quickSearch.trim() ? `?q=${encodeURIComponent(quickSearch.trim())}` : ''}`);
                }}
              >
                <Search className="w-3.5 h-3.5 text-[#5C7089] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder="Search ticket #, tracking #, or customer..."
                  className="w-full h-8.5 rounded-lg border border-[#C8DAEE] bg-[#F4F8FD] pl-8.5 pr-14 text-xs text-[#142A43] placeholder:text-[#5C7089]/75 focus:bg-white focus:border-[#0B5ED7] focus:outline-none focus:ring-2 focus:ring-[#0B5ED7]/15"
                />
                <kbd className="hidden sm:inline-flex items-center rounded border border-[#C8DAEE] bg-white px-1.5 py-0.5 text-[10px] font-mono font-semibold text-[#5C7089] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none">
                  Ctrl + K
                </kbd>
              </form>
            </div>

            <div className="flex items-center gap-2.5 text-xs shrink-0">
              <Link
                to="/staff/tickets?overdue=true"
                title="SLA & Follow-up Alerts"
                className="relative inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#C8DAEE] bg-white text-[#0B4A99] hover:bg-[#F4F8FD] transition-colors"
              >
                <Bell className="w-3.5 h-3.5" />
                {counts && counts.followups > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#D83A12] text-white text-[9.5px] font-bold font-mono tabular-nums flex items-center justify-center">
                    {counts.followups}
                  </span>
                )}
              </Link>

              <Link
                to="/staff/profile"
                className="hidden sm:flex items-center gap-2 pl-1 pr-2 py-0.5 rounded-lg hover:bg-[#F4F8FD] transition-colors"
              >
                <div className="w-7.5 h-7.5 rounded-full bg-[#0B4A99] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                  {initials}
                </div>
                <div className="text-left leading-tight">
                  <div className="text-[11.5px] font-bold text-[#072E66] whitespace-nowrap">{user?.fullName}</div>
                  <div className="text-[10.5px] text-[#5C7089] whitespace-nowrap">
                    {user?.designation || user?.departmentName || 'Staff Operations'}
                  </div>
                </div>
              </Link>

              <Link
                to="/"
                className="inline-flex items-center gap-1.5 text-[#0B4A99] hover:text-[#0B5ED7] font-semibold px-2.5 py-1.5 rounded-lg border border-[#C8DAEE] bg-white hover:border-[#0B5ED7] whitespace-nowrap transition-colors text-[11.5px]"
              >
                <span className="hidden lg:inline">Customer Portal</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>
          </header>
        )}

        <main className="flex-1 p-3.5 sm:p-4 lg:p-5 max-w-[1360px] w-full mx-auto min-w-0">{children}</main>
      </div>
    </div>
  );
}
