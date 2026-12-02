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
    <div className="min-h-screen grid lg:grid-cols-2 bg-[#F5F8FC] text-[#142A43]">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-[#0B1F35] text-white p-12 relative overflow-hidden">
        <img
          src={supportCoastlineImg}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-20"
        />
        <div
          className="absolute inset-0 bg-gradient-to-br from-[#0B1F35]/95 via-[#102C49]/90 to-[#0B1F35]/95"
          aria-hidden="true"
        />

        <div className="relative">
          <Link to="/" className="inline-block">
            <GcsBrandLogo variant="header" />
          </Link>
        </div>

        <div className="relative space-y-6 max-w-md">
          <div className="text-xs font-semibold tracking-wide text-[#9EC5ED]">
            Internal Helpdesk Workspace
          </div>
          <h2 className="text-3xl font-extrabold leading-tight font-display text-balance">
            Centralized Complaint Operations &amp; SLA Governance
          </h2>
          <p className="text-slate-200/90 text-sm leading-relaxed">
            Every ticket is tracked from submission to closure across Goa, Mumbai, and Aurangabad branches with
            accountable follow-ups and complete audit trails.
          </p>
          <ul className="space-y-3 text-sm text-slate-100">
            {[
              'Role-scoped queues for Executives, Branch Managers & Support Managers',
              'Private internal notes & courier partner investigation logs',
              'Business-hours SLA monitoring & management exports',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#159B69] shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative text-xs text-slate-300/80">
          Every Issue Matters. Every Ticket Tracked. &middot; Asia/Kolkata (IST)
        </div>
      </div>

      {/* Right Sign-in Form */}
      <div className="flex flex-col justify-center items-center px-4 sm:px-6 py-12">
        <div className="w-full max-w-md space-y-6 animate-gcs-enter">
          <div className="lg:hidden flex flex-col items-center text-center space-y-3">
            <Link to="/">
              <GcsBrandLogo variant="footer" />
            </Link>
            <h1 className="text-xl font-bold text-[#102C49] font-display">Staff Portal Sign In</h1>
          </div>

          <div className="hidden lg:block">
            <h1 className="text-2xl font-bold text-[#102C49] font-display tracking-tight">Staff Sign In</h1>
            <p className="text-sm text-[#65758A] mt-1">
              Authorized Goa Courier Services&trade; employees only. Public registration is disabled.
            </p>
          </div>

          <Card className="p-6 md:p-7 space-y-5 shadow-[0_8px_24px_rgba(16,44,73,0.06)]">
            {error && (
              <div className="rounded-lg bg-[#FDECEF] border border-[#F6C4CC] p-3 text-sm text-[#9E1724]">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="staff-email"
                  className="block text-xs font-semibold text-[#102C49] mb-1.5"
                >
                  Employee Email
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
                <label
                  htmlFor="staff-password"
                  className="block text-xs font-semibold text-[#102C49] mb-1.5"
                >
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
              <Button type="submit" size="lg" className="w-full" disabled={loading}>
                <Lock className="w-4 h-4" />
                {loading ? 'Signing in...' : 'Sign In'}
              </Button>
            </form>

            {import.meta.env.DEV && (
              <div className="pt-4 border-t border-[#E3EAF2] space-y-2.5">
                <div className="text-xs font-semibold text-[#65758A] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#159B69]" />
                  Quick-Fill Dev Accounts (Password: GcsHelpdesk@2026)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setEmail(acc.email);
                        setPassword('GcsHelpdesk@2026');
                      }}
                      className="text-left rounded-lg border border-[#E3EAF2] bg-[#F5F8FC] px-2.5 py-2 text-[11px] hover:border-[#1675D1] hover:bg-white transition cursor-pointer"
                    >
                      <div className="font-bold text-[#102C49]">{acc.label}</div>
                      <div className="text-[#65758A] truncate">{acc.email}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </Card>

          <div className="text-center">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#65758A] hover:text-[#102C49] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Return to Customer Portal
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
