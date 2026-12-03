import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Bell,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileEdit,
  Headset,
  Info,
  Rocket,
  Settings,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { CustomerLayout } from '../../components/Layout';

const PROCESS_STEPS = [
  {
    num: '1',
    title: 'Raise a Ticket',
    description: 'Submit your issue with the required details.',
    icon: FileEdit,
    badgeBg: 'bg-[#0B66E4] text-white',
    iconColor: 'text-[#0B66E4]',
  },
  {
    num: '2',
    title: 'Get Ticket Number',
    description: 'Receive a unique ticket number (e.g., GCS-YYYY-00001).',
    icon: Ticket,
    badgeBg: 'bg-[#C8202F] text-white',
    iconColor: 'text-[#C8202F]',
  },
  {
    num: '3',
    title: 'Track Progress',
    description: 'Check real-time updates using your ticket number.',
    icon: Settings,
    badgeBg: 'bg-[#0B66E4] text-white',
    iconColor: 'text-[#0B66E4]',
  },
  {
    num: '4',
    title: 'Resolution',
    description: 'Get the final update and closure of your request.',
    icon: CheckCircle2,
    badgeBg: 'bg-[#159B69] text-white',
    iconColor: 'text-[#159B69]',
  },
];

const FEATURE_HIGHLIGHTS = [
  {
    title: 'Quick & Easy',
    description: 'Raise or track a ticket in minutes.',
    icon: Rocket,
    iconBg: 'bg-[#EAF3FD] text-[#0B66E4]',
  },
  {
    title: 'Secure & Private',
    description: 'OTP-protected ticket access.',
    icon: ShieldCheck,
    iconBg: 'bg-[#E9F8F1] text-[#159B69]',
  },
  {
    title: 'Real-Time Updates',
    description: 'Stay informed at every stage.',
    icon: Bell,
    iconBg: 'bg-[#F3EEFE] text-[#6D28D9]',
  },
  {
    title: 'Dedicated Support',
    description: 'Our team is here to help you.',
    icon: Headset,
    iconBg: 'bg-[#FDECEF] text-[#C8202F]',
  },
];

function ClipboardIllustration() {
  return (
    <svg viewBox="0 0 112 104" fill="none" className="w-24 h-24 shrink-0 select-none" aria-hidden="true">
      <circle cx="52" cy="54" r="44" fill="#FDECEF" />
      <rect x="24" y="18" width="56" height="72" rx="8" fill="#0B3B82" />
      <rect x="29" y="23" width="46" height="62" rx="5" fill="#FFFFFF" />
      <rect x="41" y="13" width="22" height="11" rx="4" fill="#1D7CF2" />
      <circle cx="52" cy="16" r="2" fill="#FFFFFF" />
      {/* Checklist rows */}
      <rect x="35" y="34" width="10" height="10" rx="2.5" fill="#C8202F" />
      <path d="M37.5 39L39.5 41L42.8 37" stroke="#FFFFFF" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="49" y="37" width="20" height="4" rx="2" fill="#CBD5E1" />

      <rect x="35" y="49" width="10" height="10" rx="2.5" fill="#C8202F" />
      <path d="M37.5 54L39.5 56L42.8 52" stroke="#FFFFFF" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="49" y="52" width="20" height="4" rx="2" fill="#CBD5E1" />

      <rect x="35" y="64" width="10" height="10" rx="2.5" fill="#C8202F" />
      <path d="M37.5 69L39.5 71L42.8 67" stroke="#FFFFFF" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="49" y="67" width="17" height="4" rx="2" fill="#CBD5E1" />

      {/* Pen accent */}
      <g transform="rotate(35 84 62)">
        <rect x="81" y="40" width="7" height="36" rx="3" fill="#0B66E4" />
        <path d="M81 74L84.5 83L88 74H81Z" fill="#0B1F35" />
      </g>
    </svg>
  );
}

function TicketSearchIllustration() {
  return (
    <svg viewBox="0 0 116 104" fill="none" className="w-24 h-24 shrink-0 select-none" aria-hidden="true">
      <circle cx="56" cy="54" r="44" fill="#EAF3FD" />
      <g transform="rotate(-14 54 54)">
        <rect x="18" y="34" width="66" height="38" rx="6" fill="#FFFFFF" stroke="#0B66E4" strokeWidth="2" />
        <rect x="26" y="42" width="3" height="22" fill="#0B3B82" />
        <rect x="31" y="42" width="2" height="22" fill="#0B3B82" />
        <rect x="35" y="42" width="4" height="22" fill="#0B3B82" />
        <rect x="41" y="42" width="2" height="22" fill="#0B3B82" />
        <rect x="45" y="42" width="3" height="22" fill="#0B3B82" />
        <rect x="51" y="42" width="2" height="22" fill="#0B3B82" />
        <rect x="55" y="42" width="4" height="22" fill="#0B3B82" />
        <rect x="65" y="44" width="12" height="4" rx="2" fill="#9EC5ED" />
        <rect x="65" y="52" width="10" height="4" rx="2" fill="#CBD5E1" />
      </g>
      {/* Magnifying glass */}
      <circle cx="77" cy="48" r="16" fill="#DBEAFE" fillOpacity="0.82" stroke="#0B3B82" strokeWidth="4" />
      <path d="M88 60L100 74" stroke="#0B3B82" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}

export function HomePage() {
  const navigate = useNavigate();
  const [quickTicket, setQuickTicket] = useState('');

  const handleTrackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickTicket.trim().toUpperCase();
    navigate(cleaned ? `/track?ticket=${encodeURIComponent(cleaned)}` : '/track');
  };

  return (
    <CustomerLayout fullBleed>
      {/* Hero Banner matching reference */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#062863] via-[#0B4EA2] to-[#1D6FD1] text-white">
        {/* Soft diagonal highlight + curved white base edge */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute -top-24 right-1/4 w-[420px] h-[420px] rotate-12 bg-white/5 rounded-full blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute bottom-0 inset-x-0 h-16 sm:h-20 overflow-hidden"
        >
          <svg viewBox="0 0 1440 80" preserveAspectRatio="none" className="w-full h-full block">
            <path d="M0,45 C420,95 1020,0 1440,35 L1440,80 L0,80 Z" fill="#EDF4FC" />
          </svg>
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-20 sm:pt-12 sm:pb-24 lg:pt-14 lg:pb-28">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-6 space-y-4 animate-gcs-enter">
              <div className="inline-flex items-center gap-3 text-xs font-bold tracking-[0.18em] uppercase text-sky-100">
                <span>GCS TICKET PORTAL</span>
                <span className="w-12 h-[3px] rounded-full bg-[#E12D39]" aria-hidden="true" />
              </div>

              <h1
                className="font-display font-extrabold tracking-tight leading-[1.06] text-balance"
                style={{ fontSize: 'clamp(2.2rem, 4.3vw, 3.45rem)' }}
              >
                <span className="block text-white">Raise &amp; Track</span>
                <span className="block text-[#FACC15]">Your Ticket</span>
              </h1>

              <p className="text-sky-100/95 text-sm sm:text-base leading-relaxed max-w-md pt-1">
                Report an issue, get a ticket number, and track the resolution &mdash; all in one place.
              </p>
            </div>

            {/* Right Crisp Vector-Sharp Ticket Dashboard Showcase */}
            <div className="lg:col-span-6 relative flex justify-center lg:justify-end">
              <div className="relative w-full max-w-[500px]">
                {/* Floating Desktop Ticket Support Card (right accent on desktop) */}
                <div className="hidden sm:flex flex-col items-center justify-center w-24 rounded-xl bg-white text-[#0B1F35] border border-[#DCE8F6] shadow-xl p-2.5 absolute -right-3 bottom-6 z-20 rotate-2">
                  <div className="w-8 h-8 rounded-full bg-[#C8202F] text-white flex items-center justify-center mb-1.5">
                    <Check className="w-4 h-4 stroke-[2.5]" />
                  </div>
                  <div className="text-[9px] font-extrabold leading-tight text-center tracking-wide">
                    TICKET
                    <br />
                    SUPPORT
                  </div>
                </div>

                {/* Laptop Frame */}
                <div className="rounded-2xl bg-[#0F172A] p-2.5 sm:p-3 shadow-[0_24px_50px_rgba(6,24,50,0.45)] border border-white/20">
                  <div className="rounded-xl bg-gradient-to-br from-[#0B3C82] via-[#1150A8] to-[#1A6CD4] p-4 sm:p-5 relative overflow-hidden">
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white">
                        <BarChart3 className="w-4 h-4 text-[#93C5FD]" />
                        <span>Ticket Dashboard</span>
                      </div>
                      <span className="text-[10px] font-mono text-sky-200 bg-white/10 px-2 py-0.5 rounded-full">
                        LIVE IST
                      </span>
                    </div>

                    <div className="grid grid-cols-12 gap-3 items-center">
                      {/* Left 4 Stage Rows */}
                      <div className="col-span-7 space-y-2">
                        {[
                          { label: 'Ticket Raised', icon: Check, color: 'bg-[#22B573]' },
                          { label: 'Under Review', icon: Info, color: 'bg-[#0EA5E9]' },
                          { label: 'In Progress', icon: Clock, color: 'bg-[#F59E0B]' },
                          { label: 'Resolved', icon: Check, color: 'bg-[#16A34A]' },
                        ].map((row) => {
                          const RowIcon = row.icon;
                          return (
                            <div
                              key={row.label}
                              className="flex items-center gap-2.5 rounded-lg bg-white/10 border border-white/10 px-2.5 py-1.5 backdrop-blur-xs"
                            >
                              <span
                                className={`w-5 h-5 rounded-full ${row.color} text-white flex items-center justify-center shrink-0`}
                              >
                                <RowIcon className="w-3 h-3 stroke-[2.5]" />
                              </span>
                              <span className="text-[11px] sm:text-xs font-semibold text-white truncate">
                                {row.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {/* Right Floating GCS Ticket Stub */}
                      <div className="col-span-5">
                        <div className="rounded-xl bg-white text-[#0B1F35] p-3 shadow-lg border border-white/80 space-y-2 rotate-1">
                          <div className="text-center font-display font-extrabold text-xs sm:text-sm text-[#0B2C66] leading-tight">
                            GCS
                            <br />
                            Ticket
                          </div>
                          <div className="border-t border-dashed border-[#CBD5E1] pt-2 space-y-1">
                            <div className="h-5 flex items-stretch justify-center gap-[2px]">
                              {[2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 1].map((w, i) => (
                                <span
                                  key={i}
                                  className="bg-[#0B2C66] rounded-2xs"
                                  style={{ width: `${w * 1.5}px` }}
                                />
                              ))}
                            </div>
                            <div className="text-[9px] font-mono text-center text-[#65758A] font-semibold">
                              GCS-2026-00001
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Laptop Base */}
                <div className="mx-auto w-[92%] h-2.5 rounded-b-xl bg-gradient-to-b from-slate-200 to-slate-400 shadow-md" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 space-y-10 sm:space-y-12">
        {/* 2 Overlapping Action Cards matching reference */}
        <section aria-label="Ticket actions" className="-mt-10 sm:-mt-14 relative z-20">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
            {/* Left Card: Raise a Ticket */}
            <div className="rounded-2xl bg-white border border-[#DCE8F6] border-t-4 border-t-[#C8202F] shadow-[0_14px_34px_rgba(11,31,53,0.09)] p-6 sm:p-7 flex flex-col sm:flex-row items-center gap-5">
              <ClipboardIllustration />
              <div className="flex-1 text-center sm:text-left space-y-3">
                <h2 className="text-xl font-extrabold text-[#0B1F35] font-display">Raise a Ticket</h2>
                <p className="text-xs sm:text-[13px] text-[#65758A] leading-relaxed">
                  Report a complaint, service issue, or query and get a ticket number instantly.
                </p>
                <div className="pt-1">
                  <Link
                    to="/raise-complaint"
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#C8202F] to-[#E12D39] hover:from-[#B01B28] hover:to-[#C8202F] px-6 py-2.5 text-xs sm:text-[13px] font-bold text-white shadow-[0_6px_18px_rgba(200,32,47,0.3)] transition-all"
                  >
                    <span>Raise a Ticket</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </div>

            {/* Right Card: Track Your Ticket */}
            <div className="rounded-2xl bg-white border border-[#DCE8F6] border-t-4 border-t-[#0B66E4] shadow-[0_14px_34px_rgba(11,31,53,0.09)] p-6 sm:p-7 flex flex-col sm:flex-row items-center gap-5">
              <TicketSearchIllustration />
              <div className="flex-1 w-full text-center sm:text-left space-y-3">
                <h2 className="text-xl font-extrabold text-[#0B1F35] font-display">Track Your Ticket</h2>
                <p className="text-xs sm:text-[13px] text-[#65758A] leading-relaxed">
                  Enter your ticket number to check the latest status and updates.
                </p>
                <form onSubmit={handleTrackSubmit} className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <div className="relative flex-1">
                    <Ticket className="w-4 h-4 text-[#65758A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      value={quickTicket}
                      onChange={(e) => setQuickTicket(e.target.value)}
                      placeholder="e.g., GCS-YYYY-00001"
                      aria-label="Ticket reference number"
                      className="w-full h-10 rounded-full border border-[#D4E2F2] bg-[#F6F9FD] pl-10 pr-4 text-xs font-mono text-[#102C49] placeholder:text-[#65758A]/75 focus:bg-white focus:border-[#0B66E4] focus:outline-none focus:ring-2 focus:ring-[#0B66E4]/15"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#C8202F] to-[#E12D39] hover:from-[#B01B28] hover:to-[#C8202F] px-5 py-2.5 text-xs sm:text-[13px] font-bold text-white shadow-[0_6px_18px_rgba(200,32,47,0.3)] transition-all whitespace-nowrap cursor-pointer"
                  >
                    <span>Track Ticket</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </div>
          </div>
        </section>

        {/* How the Ticket Process Works */}
        <section aria-labelledby="how-it-works-heading" className="space-y-5">
          <div className="flex items-center justify-center gap-4">
            <div className="hidden sm:block h-px flex-1 max-w-[180px] bg-gradient-to-r from-transparent to-[#B7CCE4]" />
            <h2
              id="how-it-works-heading"
              className="text-xl sm:text-2xl font-extrabold text-[#0B1F35] font-display text-center tracking-tight"
            >
              How the <span className="text-[#C8202F]">Ticket Process</span> Works
            </h2>
            <div className="hidden sm:block h-px flex-1 max-w-[180px] bg-gradient-to-l from-transparent to-[#B7CCE4]" />
          </div>

          {/* 4 Step Cards */}
          <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {PROCESS_STEPS.map((step, idx) => {
              const Icon = step.icon;
              return (
                <li
                  key={step.num}
                  className="relative rounded-2xl bg-white border border-[#DCE8F6] px-4 py-4 shadow-[0_6px_20px_rgba(16,44,73,0.05)] flex items-start gap-3"
                >
                  <span
                    className={`w-6 h-6 rounded-full text-xs font-bold font-mono tabular-nums flex items-center justify-center shrink-0 mt-0.5 ${step.badgeBg}`}
                  >
                    {step.num}
                  </span>
                  <Icon className={`w-6 h-6 shrink-0 mt-0.5 stroke-[1.75] ${step.iconColor}`} />
                  <div className="min-w-0 flex-1 pr-2">
                    <h3 className="text-sm font-bold text-[#0B1F35] font-display leading-snug">{step.title}</h3>
                    <p className="text-xs text-[#65758A] mt-1 leading-relaxed">{step.description}</p>
                  </div>
                  {idx < PROCESS_STEPS.length - 1 && (
                    <ChevronRight
                      className="hidden lg:block w-4 h-4 text-[#9EC5ED] absolute right-2 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                  )}
                </li>
              );
            })}
          </ol>

          {/* 4 Benefit Cards Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {FEATURE_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl bg-white/95 border border-[#DCE8F6] px-4 py-3.5 shadow-[0_4px_16px_rgba(16,44,73,0.04)] flex items-center gap-3.5"
                >
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${item.iconBg}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-[#0B1F35] font-display leading-snug">{item.title}</div>
                    <div className="text-xs text-[#65758A] mt-0.5 leading-snug">{item.description}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </CustomerLayout>
  );
}
