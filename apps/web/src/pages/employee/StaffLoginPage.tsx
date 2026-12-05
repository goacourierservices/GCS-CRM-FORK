import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { GcsBrandLogo } from '../../components/GcsBrandMark';
import { Button, Card, Input } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import supportCoastlineImg from '../../assets/images/gcs_support_coastline.jpg';

const DEMO_ACCOUNTS = [
  { label: 'Super Admin', email: 'admin@goacourierservices.com' },
  { label: 'Support Manager', email: 'manager@goacourierservices.com' },
  { label: 'Branch Manager (Margao)', email: 'margao.bm@goacourierservices.com' },
  { label: 'Support Executive', email: 'sneha@goacourierservices.com' },
];

export function StaffLoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email, password);
      navigate('/staff');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-[#ECF3FA] text-[#142A43] overflow-x-clip">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex lg:sticky lg:top-0 lg:h-screen lg:self-start flex-col justify-between bg-[#072E66] text-white p-9 relative overflow-hidden">
        <img
          src={supportCoastlineImg}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-25"
        />
        <div
          className="absolute inset-0 bg-gradient-to-br from-[#072E66]/95 via-[#0B4A99]/90 to-[#072E66]/95"
          aria-hidden="true"
        />

        <div className="relative">
          <Link to="/" className="inline-block">
            <GcsBrandLogo variant="pill" />
          </Link>
        </div>

        <div className="relative space-y-4 max-w-md">
          <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-sky-200">
            Internal Helpdesk Workspace
          </div>
          <h2 className="text-2xl font-extrabold leading-tight font-display text-balance">
            Centralized Complaint Operations &amp; SLA Governance
          </h2>
          <p className="text-sky-100/90 text-[13px] leading-relaxed">
            Every ticket is tracked from submission to closure across Goa, Mumbai, and Aurangabad branches with
            accountable follow-ups and complete audit trails.
          </p>
          <ul className="space-y-2 text-[13px] text-white/95">
            {[
              'Role-scoped queues for Executives, Branch Managers & Support Managers',
              'Private internal notes & courier partner investigation logs',
              'Business-hours SLA monitoring & management exports',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative text-xs text-sky-200/80">
          Every Issue Matters. Every Ticket Tracked. &middot; Asia/Kolkata (IST)
        </div>
      </div>

      {/* Right Sign-in Form */}
      <div className="flex flex-col justify-center items-center px-4 sm:px-6 py-8">
        <div className="w-full max-w-sm space-y-4 animate-gcs-enter">
          <div className="lg:hidden flex flex-col items-center text-center space-y-2.5">
            <Link to="/">
              <GcsBrandLogo variant="compact" />
            </Link>
            <h1 className="text-lg font-bold text-[#0B4A99] font-display">Staff portal sign in</h1>
          </div>

          <div className="hidden lg:block">
            <h1 className="text-xl font-extrabold text-[#0B4A99] font-display tracking-tight">Staff sign in</h1>
            <p className="text-xs text-[#5C7089] mt-0.5">
              Authorized Goa Courier Services&trade; employees only. Public registration is disabled.
            </p>
          </div>

          <Card className="p-5 space-y-4 shadow-[0_10px_24px_rgba(11,46,102,0.08)]">
            {error && (
              <div className="rounded-lg bg-[#FEF1EC] border border-[#F4C4B2] p-2.5 text-xs sm:text-[13px] text-[#9E1724]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label htmlFor="staff-email" className="block text-xs font-bold text-[#0B4A99] mb-1">
                  Employee email
                </label>
                <Input
                  id="staff-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@goacourierservices.com"
                />
              </div>
              <div>
                <label htmlFor="staff-password" className="block text-xs font-bold text-[#0B4A99] mb-1">
                  Password
                </label>
                <Input
                  id="staff-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                />
              </div>
              <Button type="submit" variant="secondary" size="md" className="w-full rounded-full" disabled={loading}>
                <Lock className="w-3.5 h-3.5" />
                {loading ? 'Signing in...' : 'Sign in'}
              </Button>
            </form>

            {import.meta.env.DEV && (
              <div className="pt-3 border-t border-[#E3EAF2] space-y-2">
                <div className="text-[11px] font-semibold text-[#5C7089] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#159B69]" />
                  Quick-fill dev accounts (Password: GcsHelpdesk@2026)
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setEmail(acc.email);
                        setPassword('GcsHelpdesk@2026');
                      }}
                      className="text-left rounded-lg border border-[#C8DAEE] bg-[#F4F8FD] px-2 py-1.5 text-[10.5px] hover:border-[#0B5ED7] hover:bg-white transition cursor-pointer"
                    >
                      <div className="font-bold text-[#0B4A99]">{acc.label}</div>
                      <div className="text-[#5C7089] truncate">{acc.email}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </Card>

          <div className="text-center">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5C7089] hover:text-[#0B4A99] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Return to customer portal
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
