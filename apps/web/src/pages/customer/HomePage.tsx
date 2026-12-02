import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, FilePlus2, MailCheck, PackageSearch, ShieldCheck } from 'lucide-react';
import { CustomerLayout } from '../../components/Layout';
import { Button, Card } from '../../components/ui';

export function HomePage() {
  return (
    <CustomerLayout>
      <div className="space-y-10">
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b2239] via-[#123354] to-[#1a4369] text-white p-8 md:p-14 shadow-lg">
          <div className="absolute inset-0 bg-hero-grid opacity-50 pointer-events-none" />
          <div className="relative max-w-3xl space-y-5">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3.5 py-1 text-xs font-semibold tracking-wide text-sky-100">
              <span className="w-2 h-2 rounded-full bg-[#c81e2b]" />
              Goa Courier Services™ &bull; Customer Resolution Desk
            </span>
            <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight leading-[1.12]">
              Every Issue Matters.
              <span className="block text-sky-200 mt-1">Every Ticket Tracked.</span>
            </h1>
            <p className="text-sky-100/90 text-base md:text-lg max-w-2xl leading-relaxed">
              Report shipment delays, damage, or delivery concerns in under two minutes with zero account setup — or
              securely track your ticket updates with one-time OTP verification.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <Link to="/raise-complaint">
                <Button variant="secondary" size="lg" className="px-6 py-3 text-sm">
                  <FilePlus2 className="w-4 h-4" />
                  Raise a Complaint
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
              <Link to="/track">
                <Button
                  variant="outline"
                  size="lg"
                  className="bg-white/95 text-[#0b2239] border-white hover:bg-white px-6 py-3 text-sm"
                >
                  <PackageSearch className="w-4 h-4" />
                  Track Existing Ticket
                </Button>
              </Link>
            </div>
          </div>
        </section>

        <section className="grid md:grid-cols-3 gap-5">
          <Card className="p-6 space-y-3 hover:shadow-md transition">
            <div className="w-11 h-11 rounded-2xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#0b2239]">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h2 className="font-bold text-slate-900">Instant Ticket Number</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Every submitted complaint receives a permanent reference (`GCS-YYYY-000001`) and immediate email
              acknowledgement.
            </p>
          </Card>

          <Card className="p-6 space-y-3 hover:shadow-md transition">
            <div className="w-11 h-11 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center text-[#c81e2b]">
              <Clock className="w-5 h-5" />
            </div>
            <h2 className="font-bold text-slate-900">SLA-Backed Investigation</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Assigned branch teams and courier partner coordinators investigate every case against strict business-hour
              SLA targets.
            </p>
          </Card>

          <Card className="p-6 space-y-3 hover:shadow-md transition">
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h2 className="font-bold text-slate-900">OTP-Protected Privacy</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Verify your registered email or mobile with a 6-digit OTP to view updates, upload evidence, reopen, or
              rate support.
            </p>
          </Card>
        </section>

        <Card className="p-6 md:p-8 bg-white flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0b2239]/5 flex items-center justify-center text-[#0b2239] shrink-0">
              <MailCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">How Complaint Resolution Works</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                1. Submit form &amp; evidence &rarr; 2. Receive ticket # &amp; email &rarr; 3. Track investigation via
                OTP &rarr; 4. Confirm resolution &amp; rate support
              </p>
            </div>
          </div>
          <Link to="/raise-complaint">
            <Button size="sm">Start Now</Button>
          </Link>
        </Card>
      </div>
    </CustomerLayout>
  );
}
