import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  FileText,
  Headset,
  Mail,
  Package,
  Search,
  ShieldCheck,
  Users,
  Zap,
} from 'lucide-react';
import { CustomerLayout } from '../../components/Layout';
import { Button } from '../../components/ui';
import { apiFetch } from '../../lib/api';
import heroGoaTruckImg from '../../assets/images/gcs_hero_goa_truck.jpg';
import supportCoastlineImg from '../../assets/images/gcs_support_coastline.jpg';

const BENEFITS = [
  {
    title: 'Instant Ticket Number',
    description:
      'Every submitted complaint receives a permanent reference ("GCS-YYYY-000001") and immediate email acknowledgement.',
    icon: Zap,
    iconBg: 'bg-[#EAF3FC] text-[#1675D1]',
    linkTo: '/raise-complaint',
    linkLabel: 'Raise a complaint',
  },
  {
    title: 'SLA-Backed Investigation',
    description:
      'Assigned branch teams and courier partner coordinators investigate every case against strict business-hour SLA targets.',
    icon: Users,
    iconBg: 'bg-[#FDECEF] text-[#C8202F]',
    linkTo: '/track',
    linkLabel: 'Track ticket SLA',
  },
  {
    title: 'OTP-Protected Privacy',
    description:
      'Verify your registered email or mobile with a 6-digit OTP to view updates, upload evidence, reopen, or rate support.',
    icon: ShieldCheck,
    iconBg: 'bg-[#E9F8F1] text-[#159B69]',
    linkTo: '/track',
    linkLabel: 'Verify with OTP',
  },
];

const RESOLUTION_STEPS = [
  {
    num: '1',
    title: 'Submit Form & Evidence',
    description: 'Fill in the form and provide details of your issue.',
    icon: FileText,
    final: false,
  },
  {
    num: '2',
    title: 'Receive Ticket # & Email',
    description: 'Get your ticket number instantly.',
    icon: Mail,
    final: false,
  },
  {
    num: '3',
    title: 'Track Investigation',
    description: 'Check updates via OTP.',
    icon: Search,
    final: false,
  },
  {
    num: '4',
    title: 'Confirm Resolution',
    description: 'Rate support and close the request.',
    icon: CheckCircle2,
    final: true,
  },
];

export function HomePage() {
  const [supportEmail, setSupportEmail] = useState('support@goacourierservices.com');

  useEffect(() => {
    apiFetch<{ branding?: { supportEmail?: string } }>('/api/public/config')
      .then((cfg) => {
        if (cfg.branding?.supportEmail) {
          setSupportEmail(cfg.branding.supportEmail);
        }
      })
      .catch(() => undefined);
  }, []);

  return (
    <CustomerLayout fullBleed>
      {/* Section A: Panoramic Coastal Hero matching GCS visual design */}
      <section className="relative bg-white overflow-hidden border-b border-[#E3EAF2]/80">
        {/* Background coastal truck photography anchored to the right on desktop */}
        <div className="relative lg:min-h-[430px] flex items-center">
          <div className="hidden lg:block absolute inset-y-0 right-0 w-[64%] pointer-events-none select-none">
            <img
              src={heroGoaTruckImg}
              alt="Goa Courier Services delivery truck along coastal Goa road"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
            {/* Smooth white-to-transparent horizontal feather so left copy stays high-contrast */}
            <div
              className="absolute inset-0 bg-gradient-to-r from-white via-white/85 via-30% to-transparent"
              aria-hidden="true"
            />
            <div
              className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#F5F8FC] via-[#F5F8FC]/60 to-transparent"
              aria-hidden="true"
            />
          </div>

          {/* Sweeping bottom-right corporate blue & gold coastal wave ribbon */}
          <svg
            viewBox="0 0 600 110"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="hidden lg:block pointer-events-none select-none absolute right-0 bottom-0 w-[440px] xl:w-[540px] h-auto z-10"
            aria-hidden="true"
          >
            <path
              d="M600 18C495 32 390 88 210 110H600V18Z"
              fill="#0052B4"
            />
            <path
              d="M600 10C490 25 385 83 200 110H235C405 84 505 34 600 22V10Z"
              fill="#F5B700"
            />
          </svg>

          {/* Foreground Hero Content */}
          <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-10 pb-14 lg:pt-12 lg:pb-20">
            <div className="max-w-xl space-y-5 animate-gcs-enter">
              <h1
                className="font-display font-extrabold text-[#0B1F35] tracking-tight leading-[1.08] text-balance"
                style={{ fontSize: 'clamp(2.25rem, 4.1vw, 3.35rem)' }}
              >
                Every Issue Matters.
                <span className="block mt-1 text-[#0057D9]">
                  Every{' '}
                  <span className="relative inline-block">
                    Ticket Tracked.
                    <svg
                      viewBox="0 0 260 12"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      className="absolute -bottom-1.5 left-0 w-full h-2.5"
                      aria-hidden="true"
                    >
                      <path
                        d="M3 8.5C68 3 175 2 257 7.5"
                        stroke="#F5B700"
                        strokeWidth="4"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                </span>
              </h1>

              <p className="text-[#142A43]/85 text-[15px] sm:text-base leading-relaxed max-w-lg pt-1">
                Report shipment delays, damage, or delivery concerns in under two minutes with zero account setup
                &mdash; or securely track your ticket updates with one-time OTP verification.
              </p>

              <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-3">
                <Link to="/raise-complaint" className="w-full sm:w-auto">
                  <Button
                    variant="secondary"
                    size="lg"
                    className="w-full sm:w-auto rounded-full px-7 shadow-[0_8px_20px_rgba(200,32,47,0.28)]"
                  >
                    <Headset className="w-4 h-4" />
                    Raise a Complaint
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>

                <Link to="/track" className="w-full sm:w-auto">
                  <Button
                    variant="outline"
                    size="lg"
                    className="w-full sm:w-auto rounded-full px-6 border-[#102C49]/40 bg-white text-[#0B1F35] hover:border-[#102C49]"
                  >
                    <Package className="w-4 h-4 text-[#1675D1]" />
                    Track Existing Ticket
                  </Button>
                </Link>
              </div>
            </div>

            {/* Mobile/Tablet Hero Image Card */}
            <div className="mt-8 lg:hidden rounded-2xl overflow-hidden border border-[#E3EAF2] bg-[#EAF3FC] shadow-sm aspect-[16/9]">
              <img
                src={heroGoaTruckImg}
                alt="Goa Courier Services delivery truck along coastal Goa road"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12 sm:pb-16 space-y-8 sm:space-y-10">
        {/* Section B: 3 Benefit Cards anchored cleanly below/overlapping hero bottom */}
        <section aria-label="Key helpdesk guarantees" className="-mt-4 lg:-mt-8 relative z-20">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {BENEFITS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.title}
                  to={item.linkTo}
                  aria-label={`${item.title} — ${item.linkLabel}`}
                  className="group rounded-2xl border border-[#E3EAF2] bg-white px-5 py-5 flex items-center gap-4 shadow-[0_8px_24px_rgba(16,44,73,0.06)] hover:shadow-[0_12px_28px_rgba(16,44,73,0.1)] hover:-translate-y-0.5 transition-all duration-200"
                >
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${item.iconBg}`}>
                    <Icon className="w-5 h-5" />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <h2 className="text-[15px] font-bold text-[#102C49] font-display leading-snug">{item.title}</h2>
                    <p className="text-xs text-[#65758A] leading-relaxed">{item.description}</p>
                  </div>

                  <span
                    className="w-7 h-7 rounded-full bg-[#EAF3FC] text-[#1675D1] group-hover:bg-[#1675D1] group-hover:text-white flex items-center justify-center shrink-0 transition-colors"
                    aria-hidden="true"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Section C: How Complaint Resolution Works (Horizontal 4-step strip) */}
        <section
          aria-labelledby="how-it-works-heading"
          className="rounded-2xl bg-gradient-to-r from-[#EEF5FD] via-[#F7FAFE] to-[#EEF5FD] border border-[#DCE8F6] px-6 py-7 sm:px-8 sm:py-8 shadow-[0_4px_18px_rgba(16,44,73,0.04)]"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left Heading Column */}
            <div className="lg:col-span-3 space-y-2.5">
              <div className="w-8 h-1 rounded-full bg-[#1675D1]" aria-hidden="true" />
              <h2
                id="how-it-works-heading"
                className="text-xl sm:text-[22px] font-extrabold text-[#102C49] font-display leading-tight tracking-tight"
              >
                How Complaint Resolution Works
              </h2>
              <p className="text-xs sm:text-[13px] text-[#65758A] leading-relaxed">
                A simple 4-step process for your peace of mind.
              </p>
              <div className="pt-1 inline-block">
                <span className="text-xs font-semibold text-[#102C49] italic">
                  Track &bull; Resolve &bull; Stay Informed
                </span>
                <div className="h-0.5 w-full bg-[#F5B700] rounded-full mt-0.5" aria-hidden="true" />
              </div>
            </div>

            {/* Right 4 Horizontal Steps */}
            <ol className="lg:col-span-9 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-5 md:gap-3">
              {RESOLUTION_STEPS.map((step, idx) => {
                const Icon = step.icon;
                return (
                  <li key={step.num} className="relative flex flex-col items-center text-center px-2">
                    {/* Arrow connector between steps on desktop */}
                    {idx < RESOLUTION_STEPS.length - 1 && (
                      <ArrowRight
                        className="hidden md:block w-4 h-4 text-[#8AB4E8] absolute -right-2.5 top-4"
                        aria-hidden="true"
                      />
                    )}

                    <div className="flex items-center justify-center gap-2 mb-3">
                      <span
                        className={`w-7 h-7 rounded-full text-xs font-bold font-mono tabular-nums flex items-center justify-center ${
                          step.final ? 'bg-[#1675D1] text-white' : 'bg-[#0057D9] text-white'
                        }`}
                      >
                        {step.num}
                      </span>
                      {step.final ? (
                        <span className="w-8 h-8 rounded-full bg-[#22B573] text-white flex items-center justify-center shadow-xs">
                          <CheckCircle2 className="w-5 h-5" />
                        </span>
                      ) : (
                        <Icon className="w-7 h-7 text-[#1675D1] stroke-[1.75]" />
                      )}
                    </div>

                    <h3 className="text-[13px] font-bold text-[#102C49] font-display leading-snug">{step.title}</h3>
                    <p className="text-xs text-[#65758A] mt-1 leading-relaxed max-w-[190px]">{step.description}</p>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* Section D: Need Help CTA Banner with coastal lighthouse backdrop */}
        <section className="relative rounded-2xl overflow-hidden bg-gradient-to-r from-[#0052B4] via-[#0B66CC] to-[#1675D1] text-white shadow-[0_8px_24px_rgba(16,44,73,0.12)]">
          <div className="hidden sm:block absolute inset-y-0 right-0 w-[45%] pointer-events-none select-none">
            <img
              src={supportCoastlineImg}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center opacity-55 mix-blend-luminosity"
            />
            <div
              className="absolute inset-0 bg-gradient-to-r from-[#0B66CC] via-[#0B66CC]/65 to-[#1675D1]/25"
              aria-hidden="true"
            />
          </div>

          <div className="relative px-6 py-6 sm:px-9 sm:py-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                <Headset className="w-6 h-6 text-white" />
              </div>
              <div className="space-y-0.5">
                <h2 className="text-lg sm:text-xl font-bold font-display tracking-tight text-white">
                  Need Help? We&apos;re Here for You!
                </h2>
                <p className="text-xs sm:text-sm text-sky-100">
                  For any assistance, contact our support team at{' '}
                  <a
                    href={`mailto:${supportEmail}`}
                    className="font-semibold text-white underline decoration-white/45 hover:decoration-white"
                  >
                    {supportEmail}
                  </a>
                  .
                </p>
              </div>
            </div>

            <a href={`mailto:${supportEmail}`} className="shrink-0">
              <Button
                variant="outline"
                size="md"
                className="w-full sm:w-auto rounded-full bg-white text-[#102C49] border-white hover:bg-[#EAF3FC] hover:border-[#EAF3FC] px-6 shadow-xs"
              >
                <Headset className="w-4 h-4 text-[#1675D1]" />
                Contact Support
                <ArrowRight className="w-4 h-4 text-[#1675D1]" />
              </Button>
            </a>
          </div>
        </section>
      </div>
    </CustomerLayout>
  );
}
