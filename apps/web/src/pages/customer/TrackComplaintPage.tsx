import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Flag,
  GitBranch,
  Image as ImageIcon,
  Info,
  Layers,
  Lock,
  Mail,
  MessageSquare,
  Package,
  Paperclip,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Star,
  Ticket,
  User,
} from 'lucide-react';
import { CustomerLayout } from '../../components/Layout';
import { Button, Card, Input, StatusBadge, Textarea, cn } from '../../components/ui';
import { apiFetch, API_BASE, formatIST, getCustomerTrackToken, setCustomerTrackToken } from '../../lib/api';
import supportCoastlineImg from '../../assets/images/gcs_support_coastline.jpg';

interface TrackedTicketData {
  ticket: {
    id: string;
    ticketNumber: string;
    trackingNumber: string | null;
    categoryName: string;
    subcategoryName: string | null;
    subject: string;
    description: string;
    status: string;
    resolutionCategory: string | null;
    resolutionSummary: string | null;
    resolutionAction: string | null;
    resolvedAt: string | null;
    closedAt: string | null;
    createdAt: string;
    updatedAt: string;
  };
  comments: Array<{
    id: string;
    sender_type: string;
    sender_name: string;
    message: string;
    communication_type: string;
    created_at: string;
  }>;
  attachments: Array<{
    id: string;
    original_filename: string;
    size_bytes: number;
    downloadUrl: string;
  }>;
  feedback: {
    resolved_confirmed: boolean;
    rating: number;
    comments: string | null;
  } | null;
  statusTimeline: Array<{ to_status: string; created_at: string }>;
}

const PROGRESSION_STAGES = [
  { key: 'SUBMITTED', label: 'Submitted', statuses: ['NEW'], icon: CheckCircle2 },
  {
    key: 'INVESTIGATION',
    label: 'Under Investigation',
    statuses: ['ASSIGNED', 'IN_PROGRESS', 'AWAITING_PARTNER', 'ESCALATED', 'REOPENED'],
    icon: Search,
  },
  { key: 'AWAITING', label: 'Awaiting Information', statuses: ['AWAITING_CUSTOMER'], icon: Info },
  { key: 'RESOLVED', label: 'Resolved', statuses: ['RESOLVED'], icon: CheckCircle2 },
  { key: 'CLOSED', label: 'Closed', statuses: ['CLOSED'], icon: Flag },
];

function getStageIndex(status: string): number {
  if (status === 'CLOSED') return 4;
  if (status === 'RESOLVED') return 3;
  if (status === 'AWAITING_CUSTOMER') return 2;
  if (['ASSIGNED', 'IN_PROGRESS', 'AWAITING_PARTNER', 'ESCALATED', 'REOPENED'].includes(status)) return 1;
  return 0;
}

export function TrackComplaintPage() {
  const [searchParams] = useSearchParams();
  const [ticketNumber, setTicketNumber] = useState(searchParams.get('ticket') || '');
  const [contact, setContact] = useState('');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [maskedDest, setMaskedDest] = useState<string | null>(null);
  const [devOtpPreview, setDevOtpPreview] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [ticketData, setTicketData] = useState<TrackedTicketData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Customer reply / reopen / feedback states
  const [replyText, setReplyText] = useState('');
  const [replyFiles, setReplyFiles] = useState<File[]>([]);
  const [reopenReason, setReopenReason] = useState('');
  const [showReopen, setShowReopen] = useState(false);
  const [fbResolved, setFbResolved] = useState(true);
  const [fbRating, setFbRating] = useState(5);
  const [fbComments, setFbComments] = useState('');
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const loadVerifiedTicket = async () => {
    try {
      const data = await apiFetch<TrackedTicketData>('/api/public/track/ticket', { authMode: 'customer' });
      setTicketData(data);
    } catch {
      setCustomerTrackToken(null);
      setTicketData(null);
    }
  };

  useEffect(() => {
    if (getCustomerTrackToken()) {
      loadVerifiedTicket();
    }
  }, []);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{
        challengeId: string;
        maskedDestination: string;
        devOtpPreview?: string;
      }>('/api/public/track/request-otp', {
        method: 'POST',
        body: JSON.stringify({ ticketNumber, contact }),
      });
      setChallengeId(res.challengeId);
      setMaskedDest(res.maskedDestination);
      setDevOtpPreview(res.devOtpPreview || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeId) return;
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ token: string }>('/api/public/track/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ challengeId, otp }),
      });
      setCustomerTrackToken(res.token);
      await loadVerifiedTicket();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionMsg(null);
    setError(null);
    const fd = new FormData();
    fd.append('message', replyText);
    for (const f of replyFiles) fd.append('attachments', f);
    try {
      await apiFetch('/api/public/track/reply', { method: 'POST', body: fd, authMode: 'customer' });
      setReplyText('');
      setReplyFiles([]);
      setActionMsg('Your reply has been sent to our support team.');
      await loadVerifiedTicket();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reply.');
    }
  };

  const handleReopen = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/public/track/reopen', {
        method: 'POST',
        body: JSON.stringify({ reason: reopenReason }),
        authMode: 'customer',
      });
      setShowReopen(false);
      setReopenReason('');
      setActionMsg('Ticket reopening request recorded.');
      await loadVerifiedTicket();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reopen ticket.');
    }
  };

  const handleFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/public/track/feedback', {
        method: 'POST',
        body: JSON.stringify({
          resolvedConfirmed: fbResolved,
          rating: fbRating,
          comments: fbComments,
        }),
        authMode: 'customer',
      });
      setActionMsg('Thank you for your feedback!');
      await loadVerifiedTicket();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit feedback.');
    }
  };

  if (!ticketData) {
    return (
      <CustomerLayout fullBleed>
        {/* Deep Navy Hero Banner matching reference */}
        <section className="relative bg-[#0B1F35] text-white overflow-hidden">
          <svg
            viewBox="0 0 80 180"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="hidden sm:block pointer-events-none select-none absolute left-0 top-0 h-full w-auto opacity-95 z-10"
            aria-hidden="true"
          >
            <path d="M0 0H18L0 115V0Z" fill="#FFFFFF" />
            <path d="M0 0H42L0 165V0Z" fill="#C8202F" />
            <path d="M0 0H26L0 105V0Z" fill="#0B1F35" />
          </svg>

          <div className="hidden lg:block absolute inset-y-0 right-0 w-[56%] pointer-events-none select-none">
            <img
              src={supportCoastlineImg}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center opacity-75"
            />
            <div
              className="absolute inset-0 bg-gradient-to-r from-[#0B1F35] via-[#0B1F35]/85 via-30% to-[#0B1F35]/25"
              aria-hidden="true"
            />
          </div>

          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-16 sm:pt-10 sm:pb-20">
            <div className="max-w-xl space-y-3">
              <h1
                className="font-display font-extrabold tracking-tight text-white leading-tight"
                style={{ fontSize: 'clamp(1.85rem, 3.2vw, 2.5rem)' }}
              >
                Track Your Complaint
              </h1>
              <p className="text-sm sm:text-[15px] text-slate-200 leading-relaxed max-w-lg">
                Check the latest status and updates of your registered complaint using a one-time OTP.
              </p>
            </div>
          </div>
        </section>

        {/* Overlapping 2-Column OTP Gate */}
        <div className="relative z-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-9 pb-16">
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <Card className="lg:col-span-8 rounded-2xl overflow-hidden shadow-[0_12px_32px_rgba(16,44,73,0.08)]">
              {/* 2-Step Bar */}
              <div className="grid grid-cols-2 border-b border-[#E3EAF2] bg-[#F8FAFD] px-4 sm:px-6">
                <div
                  className={cn(
                    'relative py-4 flex items-center justify-center sm:justify-start gap-2.5 text-xs font-semibold',
                    !challengeId ? 'text-[#102C49]' : 'text-[#159B69]'
                  )}
                >
                  <span
                    className={cn(
                      'w-6 h-6 rounded-full text-[11px] font-bold font-mono tabular-nums flex items-center justify-center shrink-0',
                      !challengeId ? 'bg-[#102C49] text-white' : 'bg-[#159B69] text-white'
                    )}
                  >
                    {challengeId ? <Check className="w-3.5 h-3.5" /> : '1'}
                  </span>
                  <span>Identify Ticket</span>
                  {!challengeId && <span className="absolute bottom-0 left-0 right-4 h-0.5 bg-[#102C49]" />}
                </div>

                <div
                  className={cn(
                    'relative py-4 flex items-center justify-center sm:justify-start gap-2.5 text-xs font-semibold',
                    challengeId ? 'text-[#102C49]' : 'text-[#65758A]'
                  )}
                >
                  <span
                    className={cn(
                      'w-6 h-6 rounded-full text-[11px] font-bold font-mono tabular-nums flex items-center justify-center shrink-0',
                      challengeId
                        ? 'bg-[#102C49] text-white'
                        : 'bg-white text-[#65758A] border border-[#E3EAF2]'
                    )}
                  >
                    2
                  </span>
                  <span>Verify OTP</span>
                  {challengeId && <span className="absolute bottom-0 left-0 right-4 h-0.5 bg-[#102C49]" />}
                </div>
              </div>

              <div className="p-6 sm:p-7 space-y-5">
                {error && (
                  <div className="rounded-lg bg-[#FDECEF] border border-[#F6C4CC] p-3.5 text-sm text-[#9E1724] flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-[#C8202F]" />
                    <span>{error}</span>
                  </div>
                )}

                {!challengeId ? (
                  <form className="space-y-5" onSubmit={handleRequestOtp}>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="track-ticket-no"
                          className="block text-xs font-semibold text-[#142A43] mb-1.5"
                        >
                          Ticket Reference Number <span className="text-[#C8202F]">*</span>
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-[#65758A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <Input
                            id="track-ticket-no"
                            required
                            value={ticketNumber}
                            onChange={(e) => setTicketNumber(e.target.value)}
                            placeholder="GCS-2026-000001"
                            className="pl-10 font-mono uppercase"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="track-contact"
                          className="block text-xs font-semibold text-[#142A43] mb-1.5"
                        >
                          Registered Email or Mobile Number <span className="text-[#C8202F]">*</span>
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 text-[#65758A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <Input
                            id="track-contact"
                            required
                            value={contact}
                            onChange={(e) => setContact(e.target.value)}
                            placeholder="you@example.com or 98230 45678"
                            className="pl-10"
                          />
                        </div>
                      </div>
                    </div>

                    <Button type="submit" variant="primary" size="lg" className="w-full" disabled={loading}>
                      <Lock className="w-4 h-4" />
                      {loading ? 'Sending Verification Code...' : 'Send OTP Verification Code'}
                    </Button>
                  </form>
                ) : (
                  <form className="space-y-4" onSubmit={handleVerifyOtp}>
                    <div className="rounded-lg bg-[#EAF3FC] border border-[#C5DCF5] p-3.5 text-sm text-[#102C49] flex items-start gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-[#1675D1] shrink-0 mt-0.5" />
                      <span>
                        A 6-digit verification code has been sent to <strong>{maskedDest}</strong>.
                      </span>
                    </div>

                    {devOtpPreview && (
                      <div className="rounded-lg bg-[#FEF6E6] border border-[#F4DDA9] p-3 text-xs text-[#9A630C]">
                        Development OTP Preview:{' '}
                        <strong className="font-mono text-sm tabular-nums">{devOtpPreview}</strong>
                      </div>
                    )}

                    <div>
                      <label htmlFor="track-otp" className="block text-xs font-semibold text-[#142A43] mb-1.5">
                        6-Digit Verification Code <span className="text-[#C8202F]">*</span>
                      </label>
                      <Input
                        id="track-otp"
                        required
                        maxLength={6}
                        value={otp}
                        onChange={(e) => setOtp(e.target.value)}
                        placeholder="123456"
                        className="font-mono tracking-[0.35em] text-center text-lg tabular-nums"
                      />
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <Button type="submit" variant="secondary" size="lg" className="flex-1" disabled={loading}>
                        {loading ? 'Verifying...' : 'Verify & View Ticket'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        onClick={() => {
                          setChallengeId(null);
                          setOtp('');
                        }}
                      >
                        Back
                      </Button>
                    </div>
                  </form>
                )}

                <div className="pt-3 border-t border-[#E3EAF2] text-xs text-[#65758A] flex flex-wrap items-center justify-between gap-2">
                  <span>Need to report a new shipment issue?</span>
                  <Link to="/raise-complaint" className="font-semibold text-[#1675D1] hover:text-[#102C49]">
                    Raise a Complaint &rarr;
                  </Link>
                </div>
              </div>
            </Card>

            {/* Right Sidebar: You Can Track */}
            <aside className="lg:col-span-4">
              <div className="rounded-2xl border border-[#DCE8F6] bg-gradient-to-br from-[#F2F7FD] to-[#EAF3FC] p-6 shadow-[0_8px_24px_rgba(16,44,73,0.05)] space-y-4">
                <h2 className="text-base font-bold text-[#102C49] font-display">You Can Track</h2>
                <ul className="space-y-3 text-sm text-[#142A43]">
                  {[
                    'Current ticket status',
                    'Latest investigation update',
                    'Actions taken by our team',
                    'Resolution details (when available)',
                  ].map((item) => (
                    <li key={item} className="flex items-center gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-[#E9F8F1] text-[#159B69] flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-4 h-4" />
                      </span>
                      <span className="font-medium text-[13px]">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </div>
        </div>
      </CustomerLayout>
    );
  }

  const { ticket, comments, attachments, feedback, statusTimeline } = ticketData;
  const currentStageIdx = getStageIndex(ticket.status);

  return (
    <CustomerLayout fullBleed>
      <div className="relative overflow-hidden bg-gradient-to-b from-[#EAF2FB] via-[#F2F6FC] to-[#E8F0FA] min-h-full">
        {/* Subtle diagonal geometric sheen matching reference backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute -top-24 -right-24 w-[520px] h-[340px] rotate-[-18deg] bg-gradient-to-br from-[#D8E7F8]/60 via-[#E4EFFB]/35 to-transparent rounded-full blur-2xl"
        />

        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-5 animate-gcs-enter">
          {/* Top Summary Header */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#D4E2F2] px-3 py-1 shadow-xs font-mono text-xs font-bold text-[#0B66E4] tabular-nums">
                  <Ticket className="w-3.5 h-3.5 text-[#0B66E4]" />
                  {ticket.ticketNumber}
                </span>
                <StatusBadge status={ticket.status} />
              </div>
              <h1 className="text-2xl sm:text-[28px] font-extrabold text-[#0B1F35] font-display tracking-tight leading-tight">
                {ticket.subject}
              </h1>
              <div className="w-10 h-[3px] rounded-full bg-[#0B66E4]" aria-hidden="true" />
            </div>

            <button
              type="button"
              onClick={() => {
                setCustomerTrackToken(null);
                setTicketData(null);
                setChallengeId(null);
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-[#D4E2F2] bg-white px-4 py-2 text-xs font-semibold text-[#102C49] shadow-xs hover:border-[#0B66E4] hover:text-[#0B66E4] transition-colors cursor-pointer"
            >
              <Ticket className="w-3.5 h-3.5 text-[#0B66E4]" />
              Track Another Ticket
            </button>
          </div>

          {actionMsg && (
            <div className="rounded-xl bg-[#E9F8F1] border border-[#BCE6D3] p-3.5 text-sm text-[#0E6E4A] flex items-center gap-2 shadow-xs">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#159B69]" />
              <span>{actionMsg}</span>
            </div>
          )}
          {error && (
            <div className="rounded-xl bg-[#FDECEF] border border-[#F6C4CC] p-3.5 text-sm text-[#9E1724] flex items-center gap-2 shadow-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#C8202F]" />
              <span>{error}</span>
            </div>
          )}

          {/* Resolution Progress Card */}
          <Card className="rounded-2xl border-[#DCE8F6] bg-white p-5 sm:p-6 shadow-[0_10px_30px_rgba(16,44,73,0.06)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs sm:text-[13px] font-extrabold uppercase tracking-wider text-[#0B1F35] flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#0B66E4]" />
                <span>Resolution Progress</span>
              </h2>
              <span className="inline-flex items-center gap-1.5 text-xs text-[#65758A] tabular-nums">
                <Clock className="w-3.5 h-3.5 text-[#65758A]" />
                Updated {formatIST(ticket.updatedAt)}
              </span>
            </div>
            <ol className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
              {PROGRESSION_STAGES.map((stage, idx) => {
                const isCompleted = idx < currentStageIdx || ticket.status === 'CLOSED';
                const isCurrent = idx === currentStageIdx && ticket.status !== 'CLOSED';
                const StageIcon = stage.icon;
                return (
                  <li
                    key={stage.key}
                    className={cn(
                      'rounded-xl border px-3.5 py-3 flex items-center gap-3 transition-all',
                      isCurrent
                        ? 'bg-[#EEF6FF] border-[#0B66E4] ring-1 ring-[#0B66E4]/25 shadow-[0_4px_14px_rgba(11,102,228,0.10)]'
                        : isCompleted
                          ? 'bg-[#E9F8F1]/60 border-[#BCE6D3]'
                          : 'bg-[#FAFBFD] border-[#E3EAF2]'
                    )}
                  >
                    <span
                      className={cn(
                        'w-7 h-7 rounded-full flex items-center justify-center shrink-0',
                        isCurrent
                          ? 'bg-[#0B66E4] text-white'
                          : isCompleted
                            ? 'bg-[#159B69] text-white'
                            : 'text-[#65758A]'
                      )}
                    >
                      {isCurrent || isCompleted ? (
                        <Check className="w-4 h-4 stroke-[2.5]" />
                      ) : (
                        <StageIcon className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div
                        className={cn(
                          'font-mono text-[11px] font-semibold tabular-nums leading-none',
                          isCurrent ? 'text-[#0B1F35]' : isCompleted ? 'text-[#0E6E4A]' : 'text-[#65758A]'
                        )}
                      >
                        0{idx + 1}
                      </div>
                      <div
                        className={cn(
                          'text-xs mt-1 leading-tight truncate',
                          isCurrent
                            ? 'font-bold text-[#0B1F35]'
                            : isCompleted
                              ? 'font-semibold text-[#0E6E4A]'
                              : 'font-medium text-[#65758A]'
                        )}
                      >
                        {stage.label}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </Card>

          {/* Ticket Details Card */}
          <Card className="rounded-2xl border-[#DCE8F6] bg-white p-6 shadow-[0_10px_30px_rgba(16,44,73,0.06)] space-y-5">
            <div className="grid sm:grid-cols-3 gap-5 text-sm pb-5 border-b border-[#E3EAF2]">
              <div className="flex items-start gap-2.5">
                <Layers className="w-4 h-4 text-[#65758A] mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-medium text-[#65758A]">Category</div>
                  <div className="font-bold text-[#0B1F35] mt-0.5">
                    {ticket.categoryName}
                    {ticket.subcategoryName ? ` \u2014 ${ticket.subcategoryName}` : ''}
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Package className="w-4 h-4 text-[#65758A] mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-medium text-[#65758A]">Shipment Tracking Number</div>
                  <div className="font-bold font-mono text-[#0B1F35] mt-0.5 tabular-nums">
                    {ticket.trackingNumber || 'Not provided'}
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Calendar className="w-4 h-4 text-[#65758A] mt-0.5 shrink-0" />
                <div>
                  <div className="text-xs font-medium text-[#65758A]">Registered On (IST)</div>
                  <div className="font-bold text-[#0B1F35] mt-0.5 tabular-nums">{formatIST(ticket.createdAt)}</div>
                </div>
              </div>
            </div>

            <div className={cn('flex items-start gap-2.5', attachments.length > 0 && 'pb-5 border-b border-[#E3EAF2]')}>
              <FileText className="w-4 h-4 text-[#65758A] mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-[#65758A] mb-1">Complaint Description</div>
                <p className="text-sm text-[#142A43] whitespace-pre-wrap leading-relaxed">{ticket.description}</p>
              </div>
            </div>

            {attachments.length > 0 && (
              <div className="flex items-start gap-2.5">
                <Paperclip className="w-4 h-4 text-[#65758A] mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-[#65758A] mb-2">Uploaded Documents</div>
                  <div className="flex flex-wrap gap-2">
                    {attachments.map((att) => {
                      const isImage = /\.(jpe?g|png|webp|gif)$/i.test(att.original_filename);
                      return (
                        <a
                          key={att.id}
                          href={`${API_BASE}${att.downloadUrl}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 rounded-lg border border-[#D9E5F3] bg-[#F5F9FE] px-3 py-1.5 text-xs font-medium text-[#102C49] hover:border-[#0B66E4] hover:bg-[#EAF3FC] transition-colors"
                        >
                          {isImage ? (
                            <ImageIcon className="w-3.5 h-3.5 text-[#0B66E4] shrink-0" />
                          ) : (
                            <FileText className="w-3.5 h-3.5 text-[#0B66E4] shrink-0" />
                          )}
                          <span>{att.original_filename}</span>
                        </a>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </Card>

          {/* Resolution Summary & Reopen */}
          {ticket.resolutionSummary && (
            <Card className="rounded-2xl p-6 border-[#BCE6D3] bg-[#E9F8F1]/60 shadow-[0_8px_24px_rgba(14,110,74,0.06)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold text-base text-[#0E6E4A] font-display">Resolution Details</h2>
                <span className="text-xs text-[#0E6E4A] tabular-nums">{formatIST(ticket.resolvedAt)}</span>
              </div>
              <div className="grid sm:grid-cols-3 gap-4 text-sm text-[#142A43]">
                <div>
                  <div className="text-xs text-[#65758A]">Category</div>
                  <div className="font-semibold mt-0.5">{ticket.resolutionCategory}</div>
                </div>
                <div className="sm:col-span-2">
                  <div className="text-xs text-[#65758A]">Action Taken</div>
                  <div className="font-medium mt-0.5">{ticket.resolutionAction}</div>
                </div>
                <div className="sm:col-span-3">
                  <div className="text-xs text-[#65758A]">Resolution Summary</div>
                  <div className="mt-0.5 leading-relaxed">{ticket.resolutionSummary}</div>
                </div>
              </div>

              {ticket.status === 'RESOLVED' && (
                <div className="pt-2">
                  {!showReopen ? (
                    <Button size="sm" variant="outline" onClick={() => setShowReopen(true)}>
                      <RotateCcw className="w-3.5 h-3.5" />
                      Issue Not Resolved? Request Reopening
                    </Button>
                  ) : (
                    <form onSubmit={handleReopen} className="space-y-3 pt-3 border-t border-[#BCE6D3]">
                      <Textarea
                        required
                        minLength={5}
                        rows={2}
                        value={reopenReason}
                        onChange={(e) => setReopenReason(e.target.value)}
                        placeholder="Explain why the issue needs to be reopened..."
                      />
                      <div className="flex gap-2">
                        <Button type="submit" size="sm" variant="secondary">
                          Confirm Reopen Request
                        </Button>
                        <Button type="button" size="sm" variant="ghost" onClick={() => setShowReopen(false)}>
                          Cancel
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </Card>
          )}

          {/* Customer Feedback */}
          {['RESOLVED', 'CLOSED'].includes(ticket.status) && (
            <Card className="rounded-2xl border-[#DCE8F6] bg-white p-6 shadow-[0_10px_30px_rgba(16,44,73,0.06)] space-y-4">
              <h2 className="font-bold text-base text-[#102C49] font-display">Customer Feedback</h2>
              {feedback ? (
                <div className="text-sm text-[#142A43] space-y-1.5">
                  <div>
                    Resolved Confirmed: <strong>{feedback.resolved_confirmed ? 'Yes' : 'No'}</strong> &middot; Rating:{' '}
                    <strong className="tabular-nums">{feedback.rating} / 5</strong>
                  </div>
                  {feedback.comments && <div className="text-[#65758A]">&ldquo;{feedback.comments}&rdquo;</div>}
                </div>
              ) : (
                <form onSubmit={handleFeedback} className="space-y-4">
                  <div className="flex flex-wrap gap-5 text-sm">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        checked={fbResolved}
                        onChange={() => setFbResolved(true)}
                        className="accent-[#102C49]"
                      />
                      <span>Yes, my complaint was resolved</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        checked={!fbResolved}
                        onChange={() => setFbResolved(false)}
                        className="accent-[#C8202F]"
                      />
                      <span>No, issue remains unresolved</span>
                    </label>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-[#142A43] font-medium">Support Rating:</span>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setFbRating(star)}
                        aria-label={`Rate ${star} out of 5`}
                        className="p-1 cursor-pointer"
                      >
                        <Star
                          className={`w-6 h-6 transition-colors ${
                            star <= fbRating ? 'fill-[#D99525] text-[#D99525]' : 'text-[#E3EAF2]'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <Textarea
                    rows={2}
                    value={fbComments}
                    onChange={(e) => setFbComments(e.target.value)}
                    placeholder="Optional feedback comments..."
                  />
                  <Button type="submit" size="sm">
                    Submit Feedback
                  </Button>
                </form>
              )}
            </Card>
          )}

          {/* Communication History & Status Timeline */}
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <Card className="rounded-2xl border-[#DCE8F6] bg-white p-6 shadow-[0_10px_30px_rgba(16,44,73,0.06)] lg:col-span-8 space-y-5">
              <h2 className="font-bold text-base text-[#0B1F35] flex items-center gap-2 font-display">
                <MessageSquare className="w-4 h-4 text-[#0B66E4]" />
                <span>Communication History</span>
              </h2>

              {comments.length === 0 ? (
                <div className="rounded-xl border border-[#C9DDF6] bg-[#EDF5FD] px-4 py-3.5 text-sm text-[#142A43] flex items-center gap-2.5">
                  <Info className="w-4 h-4 text-[#0B66E4] shrink-0" />
                  <span>No updates yet. Our team will review your complaint shortly.</span>
                </div>
              ) : (
                <div className="space-y-3">
                  {comments.map((cm) => (
                    <div
                      key={cm.id}
                      className={cn(
                        'rounded-xl p-4 text-sm border',
                        cm.sender_type === 'CUSTOMER'
                          ? 'bg-[#EEF6FF] border-[#C5DCF5] sm:ml-6'
                          : 'bg-[#F5F8FC] border-[#E3EAF2] sm:mr-6'
                      )}
                    >
                      <div className="flex flex-wrap justify-between gap-2 text-xs text-[#65758A] mb-1.5">
                        <span className="font-semibold text-[#102C49]">{cm.sender_name}</span>
                        <span className="tabular-nums">{formatIST(cm.created_at)}</span>
                      </div>
                      <p className="text-[#142A43] whitespace-pre-wrap leading-relaxed">{cm.message}</p>
                    </div>
                  ))}
                </div>
              )}

              {ticket.status !== 'CLOSED' && (
                <form onSubmit={handleSendReply} className="space-y-3.5">
                  <Textarea
                    required
                    minLength={2}
                    rows={3}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write a reply or provide requested information..."
                    className="rounded-xl border-[#D5E1EE]"
                  />
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-3 cursor-pointer min-w-0">
                      <input
                        type="file"
                        multiple
                        accept=".jpg,.jpeg,.png,.pdf"
                        onChange={(e) => setReplyFiles(Array.from(e.target.files || []))}
                        className="sr-only"
                      />
                      <span className="inline-flex items-center gap-2 rounded-xl border border-[#D4E2F2] bg-[#F2F7FD] px-3.5 py-2 text-xs font-semibold text-[#102C49] hover:border-[#0B66E4] hover:bg-[#EAF3FC] transition-colors shrink-0">
                        <Paperclip className="w-3.5 h-3.5 text-[#0B66E4]" />
                        Choose Files
                      </span>
                      <span className="text-xs text-[#65758A] truncate">
                        {replyFiles.length > 0
                          ? replyFiles.map((f) => f.name).join(', ')
                          : 'No file chosen'}
                      </span>
                    </label>
                    <button
                      type="submit"
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B66E4] hover:bg-[#0954BD] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors cursor-pointer shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send Reply
                    </button>
                  </div>
                </form>
              )}
            </Card>

            <Card className="rounded-2xl border-[#DCE8F6] bg-white p-6 shadow-[0_10px_30px_rgba(16,44,73,0.06)] lg:col-span-4 space-y-5 h-fit">
              <h2 className="font-bold text-base text-[#0B1F35] flex items-center gap-2 font-display">
                <GitBranch className="w-4 h-4 text-[#0B66E4]" />
                <span>Status Timeline</span>
              </h2>
              <ol className="space-y-4 relative before:absolute before:left-[5px] before:top-2 before:bottom-2 before:w-[1.5px] before:bg-[#D4E2F2]">
                {statusTimeline.map((st, i) => (
                  <li key={i} className="pl-6 relative text-xs">
                    <span
                      className={cn(
                        'absolute left-0 top-1 w-3 h-3 rounded-full ring-2 ring-white',
                        i === statusTimeline.length - 1 ? 'bg-[#0B66E4]' : 'bg-[#CBD5E1]'
                      )}
                      aria-hidden="true"
                    />
                    <div className="font-bold text-[#0B1F35] tracking-tight">
                      {st.to_status.replaceAll('_', ' ')}
                    </div>
                    <div className="text-[#65758A] mt-0.5 tabular-nums">{formatIST(st.created_at)}</div>
                  </li>
                ))}
              </ol>
            </Card>
          </div>
        </div>
      </div>
    </CustomerLayout>
  );
}
