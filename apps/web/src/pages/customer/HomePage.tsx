import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Anchor,
  ArrowRight,
  Bell,
  Clock,
  Plane,
  Search,
  ShieldCheck,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { CustomerLayout } from '../../components/Layout';
import supportCoastlineImg from '../../assets/images/gcs_support_coastline.jpg';

const TRUST_BENEFITS = [
  {
    icon: ShieldCheck,
    title: 'OTP-protected',
    description: 'Only you can open your ticket.',
  },
  {
    icon: Clock,
    title: 'SLA-backed',
    description: 'Response targets from 1 hour.',
  },
  {
    icon: Bell,
    title: 'Email at every stage',
    description: 'Updates land in your inbox.',
  },
  {
    icon: TrendingUp,
    title: 'Auto-escalation',
    description: 'Late tickets move up on their own.',
  },
];

const FREIGHT_MODES = [
  {
    icon: Plane,
    title: 'Airways',
    description: 'Express and international air freight.',
  },
  {
    icon: Anchor,
    title: 'Seaways',
    description: 'Container and sea cargo, port to port.',
  },
  {
    icon: Truck,
    title: 'Roadways',
    description: 'Door-to-door across Goa and India.',
  },
];

const FOUR_STEPS = [
  {
    num: '01',
    title: 'Raise it',
    description: 'Tell us what happened, add your tracking number and photos. Takes about two minutes.',
    featured: false,
  },
  {
    num: '02',
    title: 'Get your number',
    description: 'A unique ticket such as GCS-2026-00001 arrives on screen and by email.',
    featured: false,
  },
  {
    num: '03',
    title: 'Follow along',
    description: 'Verify with a one-time code and see every update and reply from our team.',
    featured: false,
  },
  {
    num: '04',
    title: 'Resolved',
    description: 'Confirm the fix and rate your experience.',
    featured: true,
  },
];

const SLA_PROMISES = [
  { target: '1 hr', priority: 'Urgent' },
  { target: '2 hrs', priority: 'High' },
  { target: '4 hrs', priority: 'Normal' },
  { target: '1 day', priority: 'Low' },
];

export function HomePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [quickTicket, setQuickTicket] = useState('');

  useEffect(() => {
    if (location.hash === '#how-it-works') {
      window.setTimeout(() => {
        document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  }, [location.hash]);

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickTicket.trim().toUpperCase();
    navigate(cleaned ? `/track?ticket=${encodeURIComponent(cleaned)}` : '/track');
  };

  return (
    <CustomerLayout fullBleed showUtilityBar>
      {/* SECTION A: Coastal Hero Banner */}
      <section className="relative overflow-hidden bg-[#06305F] text-white">
        <div className="absolute inset-0 pointer-events-none select-none">
          <img
            src="/assets/aistudio/image_c71ff842.png"
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-[72%_center] md:object-center"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#0A3F80]/80 via-[#0A3F80]/20 to-transparent md:from-[#0A3F80]/40 md:via-transparent md:to-transparent"
            aria-hidden="true"
          />
        </div>

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-9 sm:py-12 lg:py-14">
          <div className="max-w-lg space-y-4 animate-gcs-enter">
            <div className="inline-flex items-center gap-2 text-[10.5px] font-bold tracking-[0.16em] uppercase text-sky-100">
              <span className="w-5 h-[2px] rounded-full bg-[#D83A12]" aria-hidden="true" />
              <span>CUSTOMER HELP DESK</span>
            </div>

            <h1
              className="font-display font-extrabold tracking-tight leading-[1.08] text-white text-balance"
              style={{ fontSize: 'clamp(1.75rem, 3vw, 2.5rem)' }}
            >
              A parcel problem, solved in plain sight.
            </h1>

            <p className="text-sky-100/95 text-xs sm:text-sm leading-relaxed max-w-md">
              Report a delayed, damaged or missing shipment, get a ticket number in seconds, and watch every step
              until it is resolved. No calls, no chasing.
            </p>

            {/* Inline Track Search */}
            <form
              onSubmit={handleTrackSubmit}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 rounded-xl bg-white p-1.5 shadow-[0_10px_24px_rgba(7,46,102,0.3)] max-w-md"
            >
              <div className="relative flex-1 flex items-center min-w-0">
                <Search className="w-3.5 h-3.5 text-[#5C7089] ml-2.5 shrink-0 pointer-events-none" />
                <input
                  value={quickTicket}
                  onChange={(e) => setQuickTicket(e.target.value)}
                  placeholder="GCS-2026-00001"
                  aria-label="Ticket number"
                  className="w-full h-9 bg-transparent px-2.5 text-xs sm:text-[13px] font-mono text-[#142A43] placeholder:text-[#5C7089]/70 focus:outline-none min-w-0"
                />
              </div>
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-[#0B4A99] hover:bg-[#083A7A] text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                Track ticket
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
              <span className="text-xs text-sky-100/90">New issue?</span>
              <Link
                to="/raise-complaint"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#D83A12] hover:bg-[#BC300D] px-4 py-2 text-xs font-semibold text-white shadow-[0_4px_12px_rgba(216,58,18,0.35)] transition-colors"
              >
                <span>Raise a ticket</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Signature Courier Diagonal Stripe */}
        <div className="relative z-10 h-2.5 w-full gcs-courier-stripe" aria-hidden="true" />
      </section>

      {/* SECTION B: 4-Column Trust Strip */}
      <section className="bg-white border-b border-[#D6E3F2]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E3EAF2]">
            {TRUST_BENEFITS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="py-3.5 sm:px-4 first:sm:pl-0 last:sm:pr-0 flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-[#EAF3FC] text-[#0B4A99] flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <div className="text-[13px] font-bold text-[#0B4A99] font-display">{item.title}</div>
                    <p className="text-[11.5px] text-[#5C7089] mt-0.5">{item.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-10">
        {/* SECTION C: International Movers Freight Band */}
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0A4BA8] via-[#0C58BE] to-[#0F66D8] text-white p-5 sm:p-7 lg:p-8 shadow-[0_10px_28px_rgba(11,74,153,0.16)]">
          {/* Bottom-left Vermilion Quarter-Circle Motif */}
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute -bottom-24 -left-24 w-56 h-56 rounded-full bg-[#D83A12]"
          />

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-5 space-y-2.5">
              <div className="text-[10.5px] font-bold tracking-[0.16em] uppercase text-sky-200">
                INTERNATIONAL MOVERS
              </div>
              <h2 className="font-display font-extrabold text-xl sm:text-2xl leading-tight tracking-tight">
                By air, by sea, by road. One help desk for all of it.
              </h2>
              <p className="text-xs text-sky-100/95 leading-relaxed">
                Whichever way your shipment travels, the ticket works the same: one number, one thread, one team
                accountable.
              </p>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {FREIGHT_MODES.map((mode) => {
                const Icon = mode.icon;
                return (
                  <div
                    key={mode.title}
                    className="rounded-xl bg-white text-[#142A43] p-4 shadow-[3px_3px_0_#D83A12] space-y-2"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[#FEF1EC] text-[#D83A12] flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="font-display font-extrabold text-sm text-[#0B4A99]">{mode.title}</h3>
                    <p className="text-[11.5px] text-[#5C7089] leading-relaxed">{mode.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* SECTION D: How It Works (4-Step Process) */}
        <section id="how-it-works" className="scroll-mt-24 space-y-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
            <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[#072E66] tracking-tight max-w-md leading-tight">
              Four steps from problem to closed.
            </h2>
            <p className="text-xs text-[#5C7089] max-w-sm">
              The same journey every time, so you always know what happens next.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {FOUR_STEPS.map((step) => (
              <div
                key={step.num}
                className={
                  step.featured
                    ? 'rounded-xl bg-[#0A4BA8] text-white p-5 flex flex-col justify-between gap-3 shadow-[0_10px_22px_rgba(10,75,168,0.18)]'
                    : 'rounded-xl bg-white border border-[#C8DAEE] text-[#142A43] p-5 flex flex-col justify-between gap-3'
                }
              >
                <div className="space-y-2.5">
                  {step.featured ? (
                    <span className="inline-block font-mono text-[11px] font-bold text-sky-200">{step.num}</span>
                  ) : (
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#D83A12] text-white font-mono text-[11px] font-bold tabular-nums">
                      {step.num}
                    </span>
                  )}
                  <h3
                    className={`font-display font-bold text-sm ${step.featured ? 'text-white' : 'text-[#0B4A99]'}`}
                  >
                    {step.title}
                  </h3>
                  <p className={`text-[11.5px] leading-relaxed ${step.featured ? 'text-sky-100' : 'text-[#5C7089]'}`}>
                    {step.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* SECTION E: Our Promise SLA Coastal Band */}
        <section
          id="our-promise"
          className="scroll-mt-24 relative overflow-hidden rounded-2xl bg-[#072E66] text-white p-5 sm:p-7 lg:p-8 shadow-[0_10px_28px_rgba(7,46,102,0.18)]"
        >
          <div className="absolute inset-0 pointer-events-none select-none">
            <img
              src={supportCoastlineImg}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center opacity-55"
            />
            <div
              className="absolute inset-0 bg-gradient-to-r from-[#072E66] via-[#072E66]/90 via-55% to-[#072E66]/30"
              aria-hidden="true"
            />
          </div>

          <div className="relative z-10 max-w-lg space-y-4">
            <div className="space-y-2">
              <h2 className="font-display font-extrabold text-xl sm:text-2xl leading-tight tracking-tight">
                We answer on the clock, not when we get to it.
              </h2>
              <p className="text-xs text-sky-100/90 leading-relaxed">
                We assign priority to every ticket based on the type of content, with a first-response target counted in working hours.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {SLA_PROMISES.map((sla) => (
                <div
                  key={sla.priority}
                  className="rounded-lg border border-white/20 bg-white/10 backdrop-blur-xs px-3 py-2.5"
                >
                  <div className="font-display font-extrabold text-base sm:text-lg text-white tabular-nums">
                    {sla.target}
                  </div>
                  <div className="text-[11px] text-sky-200 mt-0.5">{sla.priority}</div>
                </div>
              ))}
            </div>

            <div className="text-[11px] text-sky-200/90 font-medium">
              Working hours: Mon to Sat, 9:30 AM to 6:30 PM IST.
            </div>
          </div>
        </section>

        {/* SECTION F: Bottom Action Banner */}
        <section className="rounded-xl bg-white border border-[#C8DAEE] shadow-[0_3px_0_#D83A12] px-5 py-4 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h2 className="font-display font-extrabold text-base sm:text-lg text-[#072E66]">
              Something not right with a shipment?
            </h2>
            <p className="text-xs text-[#5C7089]">
              Start a ticket now. You will have a number before you finish your tea.
            </p>
          </div>
          <Link
            to="/raise-complaint"
            className="inline-flex items-center justify-center rounded-full bg-[#D83A12] hover:bg-[#BC300D] px-5 py-2.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 shadow-[0_4px_12px_rgba(216,58,18,0.25)] transition-colors"
          >
            Raise a ticket
          </Link>
        </section>
      </div>
    </CustomerLayout>
  );
}
