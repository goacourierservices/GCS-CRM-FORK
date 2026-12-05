import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ChevronRight,
  Headphones,
  Link2,
  Mail,
  Search,
  ShieldCheck,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { CustomerLayout } from '../../components/Layout';
import heroGoaTruckImg from '../../assets/images/gcs_hero_coastal_truck.jpg';
import goaLighthouseSunsetImg from '../../assets/images/goa_lighthouse_sunset.jpg';

const TRUST_BENEFITS = [
  {
    icon: ShieldCheck,
    title: 'OTP-protected',
    description: 'Only you can open your ticket.',
  },
  {
    icon: Zap,
    title: 'SLA-backed',
    description: 'Response targets from 1 hour.',
  },
  {
    icon: Mail,
    title: 'Email at every stage',
    description: 'Updates sent in your inbox.',
  },
  {
    icon: TrendingUp,
    title: 'Auto-escalation',
    description: 'Let tickets move up on their own.',
  },
];

const SLA_TARGETS = [
  { time: '1 hr', priority: 'Urgent', barClass: 'bg-[#EB4D1C]' },
  { time: '2 hrs', priority: 'High', barClass: 'bg-[#F59E0B]' },
  { time: '4 hrs', priority: 'Normal', barClass: 'bg-[#10B981]' },
  { time: '1 day', priority: 'Low', barClass: 'bg-[#3B82F6]' },
];

const QUICK_LINKS = [
  { label: 'Track a Ticket', to: '/track', externalHash: false },
  { label: 'Raise a Ticket', to: '/raise-complaint', externalHash: false },
  { label: 'Help Center', to: '/#how-it-works', externalHash: true, hashId: 'how-it-works' },
  { label: 'Contact Us', to: '#contact', externalHash: true, hashId: 'contact' },
];

const FAQ_ITEMS = [
  {
    question: 'How long will it take to resolve my issue?',
    answer:
      'First response targets range from 1 working hour for Urgent issues to 1 working day for Low priority (Mon–Sat, 9:30 AM – 6:30 PM IST). Most shipment cases are investigated and resolved within 1–3 working days.',
  },
  {
    question: 'My ticket is still pending. What should I do?',
    answer:
      'Open Track a Ticket with your ticket number and verify via OTP to view live investigation notes, partner follow-ups, or post a reply. Overdue tickets are escalated automatically to senior support managers.',
  },
  {
    question: 'Can I track my shipment through the helpdesk?',
    answer:
      'Yes. Enter your ticket reference (such as GCS-2026-00001) on Track a Ticket and verify the 6-digit OTP sent to your registered email or WhatsApp to view real-time updates.',
  },
  {
    question: 'Whom should I contact for urgent issues?',
    answer:
      'Raise a ticket immediately so it enters our 1-hour Urgent SLA queue, or reach our support desk during working hours at info@goacourierservices.com or +91 98220 33760.',
  },
];

function DecorativeClockSvg() {
  return (
    <svg viewBox="0 0 120 120" className="w-24 h-24 md:w-28 md:h-28 shrink-0" aria-hidden="true">
      <defs>
        <radialGradient id="slaClockGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.28" />
          <stop offset="75%" stopColor="#1D4ED8" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#072E66" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="60" cy="60" r="56" fill="url(#slaClockGlow)" />
      <circle cx="60" cy="60" r="44" fill="#06295B" fillOpacity="0.55" stroke="#60A5FA" strokeOpacity="0.65" strokeWidth="2" />
      <circle cx="60" cy="60" r="38" fill="none" stroke="#93C5FD" strokeOpacity="0.28" strokeWidth="1" />
      <line x1="60" y1="22" x2="60" y2="28" stroke="#BAE6FD" strokeWidth="2" strokeLinecap="round" />
      <line x1="60" y1="92" x2="60" y2="98" stroke="#BAE6FD" strokeWidth="2" strokeLinecap="round" />
      <line x1="22" y1="60" x2="28" y2="60" stroke="#BAE6FD" strokeWidth="2" strokeLinecap="round" />
      <line x1="92" y1="60" x2="98" y2="60" stroke="#BAE6FD" strokeWidth="2" strokeLinecap="round" />
      <line x1="60" y1="60" x2="60" y2="34" stroke="#E0F2FE" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="60" y1="60" x2="77" y2="68" stroke="#7DD3FC" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="60" cy="60" r="3.2" fill="#FFFFFF" />
    </svg>
  );
}

function TicketPackageIllustrationSvg() {
  return (
    <svg viewBox="0 0 112 112" className="w-20 h-20 sm:w-24 sm:h-24 shrink-0" aria-hidden="true">
      <rect
        x="22"
        y="16"
        width="62"
        height="76"
        rx="10"
        transform="rotate(-7 53 54)"
        fill="#FFFFFF"
        stroke="#C5DCF5"
        strokeWidth="2.5"
      />
      <rect
        x="28"
        y="24"
        width="50"
        height="60"
        rx="6"
        transform="rotate(-7 53 54)"
        fill="#EAF3FC"
      />
      {/* Isometric small parcel */}
      <path d="M52 38 L66 44 L52 50 L38 44 Z" fill="#0B5ED7" />
      <path d="M38 44 L52 50 L52 64 L38 58 Z" fill="#0B4A99" />
      <path d="M66 44 L52 50 L52 64 L66 58 Z" fill="#3B82F6" />
      {/* Action lines */}
      <line x1="12" y1="30" x2="18" y2="33" stroke="#EB4D1C" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="10" y1="42" x2="16" y2="42" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round" />
      {/* Orange circular + badge */}
      <circle cx="78" cy="78" r="17" fill="#EB4D1C" stroke="#FFFFFF" strokeWidth="3" />
      <line x1="78" y1="71" x2="78" y2="85" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
      <line x1="71" y1="78" x2="85" y2="78" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function QuickLinksMapSvg() {
  return (
    <svg viewBox="0 0 140 110" className="w-28 h-24 sm:w-32 sm:h-28 pointer-events-none select-none" aria-hidden="true">
      {/* Subtle Goa map / folded grid */}
      <path d="M12 88 L42 66 L76 74 L106 54 L132 62 L116 98 L82 90 L48 102 Z" fill="#EAF3FC" stroke="#C8DAEE" strokeWidth="1.5" />
      <path d="M42 66 L48 102 M76 74 L82 90 M106 54 L116 98" stroke="#D6E4F3" strokeWidth="1.2" />
      <path d="M24 80 Q58 68 88 80 T122 68" fill="none" stroke="#93C5FD" strokeWidth="2" strokeDasharray="3 3" />
      {/* Orange location pin */}
      <path
        d="M84 22 C75.2 22 68 29.2 68 38 C68 49.5 84 65 84 65 C84 65 100 49.5 100 38 C100 29.2 92.8 22 84 22 Z"
        fill="#EB4D1C"
      />
      <circle cx="84" cy="38" r="6" fill="#FFFFFF" />
    </svg>
  );
}

export function HomePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [quickTicket, setQuickTicket] = useState('');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);

  useEffect(() => {
    if (location.hash === '#how-it-works' || location.hash === '#faqs' || location.hash === '#our-promise') {
      const targetId = location.hash.slice(1);
      window.setTimeout(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
      {/* SECTION 3: HERO BANNER */}
      <section className="relative overflow-hidden bg-[#062C63] text-white">
        <div className="absolute inset-0 pointer-events-none select-none">
          <img
            src={heroGoaTruckImg}
            alt="Goa Courier Services delivery truck on a coastal highway in Goa"
            className="w-full h-full object-cover object-[76%_center] lg:object-right"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#062D67]/95 via-[#093E8A]/85 via-55% to-[#093E8A]/25 lg:from-[#062D67]/95 lg:via-[#093E8A]/50 lg:via-38% lg:to-transparent"
            aria-hidden="true"
          />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16 sm:pt-12 sm:pb-20 lg:pt-12 lg:pb-20">
          <div className="max-w-[540px] space-y-5">
            <h1
              className="font-display font-extrabold tracking-tight leading-[1.08] text-white"
              style={{ fontSize: 'clamp(2rem, 3.6vw, 3rem)' }}
            >
              A parcel problem,
              <br />
              solved in{' '}
              <span className="relative inline-block italic text-[#F45922]">
                plain sight.
                <svg
                  viewBox="0 0 220 14"
                  fill="none"
                  preserveAspectRatio="none"
                  className="absolute left-0 -bottom-1.5 w-full h-3"
                  aria-hidden="true"
                >
                  <path
                    d="M3 9.5 C58 3, 148 2, 217 8.5"
                    stroke="#F45922"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>

            <p className="text-sky-100/95 text-sm sm:text-[15px] leading-relaxed max-w-md">
              Report a delayed, damaged or missing shipment, get a ticket number in seconds, and watch every step
              until it is resolved. No calls, no chasing.
            </p>

            {/* Wide White Pill Tracking Bar */}
            <form
              onSubmit={handleTrackSubmit}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-2xl sm:rounded-full bg-white p-1.5 shadow-[0_12px_28px_rgba(4,28,66,0.3)] max-w-[520px]"
            >
              <div className="relative flex-1 flex items-center min-w-0">
                <Search className="w-4 h-4 text-[#5C7089] ml-3 shrink-0 pointer-events-none" />
                <input
                  value={quickTicket}
                  onChange={(e) => setQuickTicket(e.target.value)}
                  placeholder="Enter your tracking number (e.g. GCS-2026-00001)"
                  aria-label="Enter your tracking number"
                  className="w-full h-10 bg-transparent px-2.5 text-xs sm:text-[13.5px] text-[#142A43] placeholder:text-[#5C7089]/80 focus:outline-none min-w-0"
                />
              </div>
              <button
                type="submit"
                className="h-10 px-5 rounded-xl sm:rounded-full bg-[#EB4D1C] hover:bg-[#D43E11] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <span>Track ticket</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-3 pt-0.5">
              <span className="text-xs sm:text-[13px] text-sky-100/95">New issue?</span>
              <Link
                to="/raise-complaint"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/55 bg-white/10 hover:bg-white/20 px-4 py-1.5 text-xs sm:text-[13px] font-semibold text-white transition-colors"
              >
                <span>Raise a ticket</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Curved Transition Matching Reference */}
        <div className="pointer-events-none select-none absolute bottom-0 inset-x-0 z-10 leading-none" aria-hidden="true">
          <svg viewBox="0 0 1440 56" preserveAspectRatio="none" className="block w-full h-8 sm:h-11 lg:h-12">
            <path d="M0,12 Q95,48 185,56 L0,56 Z" fill="#EB4D1C" />
            <path d="M1260,56 Q1365,44 1440,8 L1440,56 Z" fill="#EDF4FC" />
            <path d="M0,40 Q720,4 1440,36 L1440,56 L0,56 Z" fill="#EDF4FC" />
          </svg>
        </div>
      </section>

      {/* SECTION 4: SERVICE BENEFITS STRIP */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-20 -mt-5 sm:-mt-7">
        <div className="rounded-2xl bg-white border border-[#E1ECF7] shadow-[0_8px_24px_rgba(11,46,102,0.06)]">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x divide-[#E6EFF8]">
            {TRUST_BENEFITS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="px-5 py-4 flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-full bg-[#EAF3FC] text-[#0B4A99] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#072E66] font-display leading-snug">{item.title}</div>
                    <p className="text-xs text-[#5C7089] mt-0.5 leading-snug">{item.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* MAIN CONTENT ROWS */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-5">
        {/* SECTION 5: SLA RESPONSE PANEL + TICKET CTA */}
        <section
          id="how-it-works"
          className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
        >
          {/* LEFT: Dark-Blue SLA Panel */}
          <div
            id="our-promise"
            className="lg:col-span-8 rounded-2xl bg-gradient-to-br from-[#062C63] via-[#093E8A] to-[#0D53B0] text-white p-5 sm:p-6 shadow-[0_12px_28px_rgba(7,46,102,0.16)] flex flex-col md:flex-row items-center gap-5"
          >
            <div className="hidden sm:flex items-center justify-center">
              <DecorativeClockSvg />
            </div>

            <div className="flex-1 w-full space-y-4">
              <h2 className="font-display font-bold text-[17px] sm:text-[19px] text-white leading-snug">
                We answer on the clock, not when we get to it.
              </h2>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {SLA_TARGETS.map((sla) => (
                  <div
                    key={sla.priority}
                    className="relative overflow-hidden rounded-xl border border-white/20 bg-white/10 px-3 py-3.5 text-center"
                  >
                    <div className="font-display font-extrabold text-xl sm:text-2xl text-white tabular-nums leading-none">
                      {sla.time}
                    </div>
                    <div className="text-xs font-medium text-sky-100 mt-1.5">{sla.priority}</div>
                    <span className={`absolute bottom-0 inset-x-0 h-1 ${sla.barClass}`} aria-hidden="true" />
                  </div>
                ))}
              </div>
            </div>

            <div className="w-full md:w-44 md:border-l md:border-white/20 md:pl-5 pt-4 md:pt-0 border-t md:border-t-0 border-white/20 flex flex-col items-center text-center gap-2 shrink-0">
              <Headphones className="w-8 h-8 text-sky-200" strokeWidth={1.8} />
              <div className="font-display font-bold text-sm text-white">Need help?</div>
              <p className="text-[11.5px] text-sky-100/90 leading-snug">Our support team is here to assist you.</p>
              <a
                href="#contact"
                className="mt-1 inline-flex items-center gap-1 rounded-full border border-white/55 hover:bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap transition-colors"
              >
                <span>Contact Support</span>
                <ArrowRight className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* RIGHT: Peach Ticket CTA Card */}
          <div className="lg:col-span-4 relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#FFF4ED] via-[#FFF7F2] to-[#FDE7DA] border border-[#F5D9CA] p-5 sm:p-6 shadow-[0_8px_24px_rgba(11,46,102,0.05)] flex items-center gap-4">
            <div
              className="pointer-events-none select-none absolute -top-10 -right-10 w-36 h-36 rounded-full bg-[#FAD4BF]/45"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none select-none absolute -bottom-10 left-8 w-28 h-28 rounded-full bg-[#FAD4BF]/35"
              aria-hidden="true"
            />

            <div className="relative z-10">
              <TicketPackageIllustrationSvg />
            </div>

            <div className="relative z-10 space-y-2.5 min-w-0">
              <h2 className="font-display font-extrabold text-base sm:text-lg text-[#072E66] leading-snug">
                Something not right with a shipment?
              </h2>
              <p className="text-xs text-[#435871] leading-relaxed">
                Start a ticket now and we&apos;ll take care of it.
              </p>
              <Link
                to="/raise-complaint"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#EB4D1C] hover:bg-[#D43E11] px-4 py-2 text-xs sm:text-[13px] font-semibold text-white shadow-[0_4px_12px_rgba(235,77,28,0.28)] transition-colors"
              >
                <span>Raise a ticket</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </section>

        {/* SECTIONS 6, 7 & 8: THREE-COLUMN LOWER CONTENT ROW */}
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[1.08fr_1.52fr_1.4fr] gap-5 items-stretch">
          {/* SECTION 6: Quick Links */}
          <div className="relative overflow-hidden rounded-2xl bg-white border border-[#E1ECF7] shadow-[0_8px_24px_rgba(11,46,102,0.05)] p-5 sm:p-6 flex flex-col justify-between">
            <div className="relative z-10 space-y-3">
              <h2 className="font-display font-bold text-base text-[#072E66] flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#FEF1EC] text-[#EB4D1C] inline-flex items-center justify-center shrink-0">
                  <Link2 className="w-3.5 h-3.5" />
                </span>
                <span>Quick Links</span>
              </h2>

              <ul className="divide-y divide-[#EDF3FA] pr-24 sm:pr-28">
                {QUICK_LINKS.map((item) => (
                  <li key={item.label}>
                    {item.externalHash ? (
                      <a
                        href={item.to}
                        onClick={(e) => {
                          if (item.hashId) {
                            e.preventDefault();
                            document
                              .getElementById(item.hashId)
                              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }
                        }}
                        className="py-2 flex items-center gap-2 text-[13px] font-medium text-[#142A43] hover:text-[#0B4A99] whitespace-nowrap transition-colors"
                      >
                        <ChevronRight className="w-3.5 h-3.5 text-[#0B5ED7] shrink-0" />
                        <span>{item.label}</span>
                      </a>
                    ) : (
                      <Link
                        to={item.to}
                        className="py-2 flex items-center gap-2 text-[13px] font-medium text-[#142A43] hover:text-[#0B4A99] whitespace-nowrap transition-colors"
                      >
                        <ChevronRight className="w-3.5 h-3.5 text-[#0B5ED7] shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            <div className="pointer-events-none absolute right-2 bottom-2 opacity-95">
              <QuickLinksMapSvg />
            </div>
          </div>

          {/* SECTION 7: Frequently Asked Questions */}
          <div
            id="faqs"
            className="scroll-mt-24 rounded-2xl bg-white border border-[#E1ECF7] shadow-[0_8px_24px_rgba(11,46,102,0.05)] p-5 sm:p-6 space-y-3"
          >
            <h2 className="font-display font-bold text-base text-[#072E66] flex items-center gap-2">
              <span
                className="w-6 h-6 rounded-full bg-[#0B5ED7] text-white inline-flex items-center justify-center text-xs font-extrabold shrink-0"
                aria-hidden="true"
              >
                ?
              </span>
              <span>Frequently Asked Questions</span>
            </h2>

            <div className="divide-y divide-[#EDF3FA]">
              {FAQ_ITEMS.map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={faq.question}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIndex((cur) => (cur === idx ? null : idx))}
                      className="w-full py-2.5 flex items-center justify-between gap-2 text-left text-[13px] font-medium text-[#142A43] hover:text-[#0B4A99] transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <ArrowRight className="w-3.5 h-3.5 text-[#0B4A99] shrink-0" />
                        <span className="leading-snug">{faq.question}</span>
                      </span>
                      <ChevronRight
                        className={`w-4 h-4 text-[#5C7089] shrink-0 transition-transform ${
                          isOpen ? 'rotate-90 text-[#0B4A99]' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="pb-3 pl-5.5 pr-4 text-xs text-[#5C7089] leading-relaxed">{faq.answer}</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* SECTION 8: Goa Promotional Banner */}
          <div className="md:col-span-2 lg:col-span-1 relative overflow-hidden rounded-2xl min-h-[235px] shadow-[0_8px_24px_rgba(11,46,102,0.08)] flex items-start bg-[#FDEBD9]">
            <img
              src={goaLighthouseSunsetImg}
              alt="Scenic Goa coastal sunset with lighthouse and palm trees"
              className="absolute inset-0 w-full h-full object-cover object-right-bottom"
            />
            <div
              className="absolute inset-0 bg-gradient-to-r from-[#FDE9D5]/75 via-[#FDE9D5]/25 to-transparent pointer-events-none"
              aria-hidden="true"
            />

            <div className="relative z-10 p-6 sm:p-7 max-w-[260px]">
              <p className="font-script text-[28px] sm:text-[32px] leading-[1.12] text-[#072E66]">
                Serving Goa,
                <br />
                with care.
              </p>
              <svg
                viewBox="0 0 180 14"
                fill="none"
                className="mt-1.5 w-32 h-3"
                aria-hidden="true"
              >
                <path
                  d="M2 10 C45 3, 120 2, 176 7"
                  stroke="#EB4D1C"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>
        </section>
      </div>
    </CustomerLayout>
  );
}
