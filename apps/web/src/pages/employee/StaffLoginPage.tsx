import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { Button, Card, Input } from '../../components/ui';
import { useAuth } from '../../lib/auth';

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
    <div className="min-h-screen grid lg:grid-cols-2 bg-[#f4f7fb]">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-gradient-to-br from-[#0b2239] via-[#102d4a] to-[#08192b] text-white p-12 relative overflow-hidden">
        <div className="absolute inset-0 bg-hero-grid opacity-40 pointer-events-none" />
        <div className="relative flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#c81e2b] to-[#991b1b] flex items-center justify-center font-extrabold text-sm shadow-sm ring-1 ring-white/20">
            GCS
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-[0.16em] text-sky-300 font-semibold">
              Goa Courier Services™
            </div>
            <div className="text-xl font-bold font-display">GCS HELPDESK</div>
          </div>
        </div>

        <div className="relative space-y-6 max-w-md">
          <h2 className="text-3xl font-extrabold leading-tight font-display">
            Centralized Complaint Operations &amp; SLA Governance
          </h2>
          <p className="text-sky-100/85 text-sm leading-relaxed">
            Every ticket is tracked from submission to closure across Goa, Mumbai, and Aurangabad branches with
            accountable follow-ups and complete audit trails.
          </p>
          <ul className="space-y-3 text-sm text-sky-100">
            {[
              'Role-scoped queues for Executives, Branch Managers & Support Managers',
              'Private internal notes & courier partner investigation logs',
              'Business-hours SLA monitoring & management exports',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative text-xs text-sky-300/70">
          Every Issue Matters. Every Ticket Tracked. &bull; Asia/Kolkata (IST)
        </div>
      </div>

      {/* Right Sign-in Form */}
      <div className="flex flex-col justify-center items-center px-6 py-12">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden text-center space-y-2">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#0b2239] text-white font-extrabold text-base border-b-4 border-[#c81e2b]">
              GCS
            </div>
            <h1 className="text-2xl font-bold text-[#0b2239]">GCS Helpdesk Staff Portal</h1>
          </div>

          <div className="hidden lg:block">
            <h1 className="text-2xl font-bold text-[#0b2239]">Staff Sign In</h1>
            <p className="text-sm text-slate-500 mt-1">
              Authorized Goa Courier Services™ employees only. Public registration is disabled.
            </p>
          </div>

          <Card className="p-6 md:p-7 space-y-5">
            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">{error}</div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Employee Email
                </label>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@goacourierservices.com"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Password
                </label>
                <Input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
              <Button type="submit" className="w-full py-2.5" disabled={loading}>
                <Lock className="w-4 h-4" />
                {loading ? 'Signing in...' : 'Sign In'}
              </Button>
            </form>

            {import.meta.env.DEV && (
              <div className="pt-4 border-t border-slate-100 space-y-2.5">
                <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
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
                      className="text-left rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2 text-[11px] hover:border-[#0b2239]/40 hover:bg-white transition cursor-pointer"
                    >
                      <div className="font-bold text-[#0b2239]">{acc.label}</div>
                      <div className="text-slate-500 truncate">{acc.email}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </Card>

          <div className="text-center">
            <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0b2239]">
              <ArrowLeft className="w-3.5 h-3.5" /> Return to Customer Portal
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
