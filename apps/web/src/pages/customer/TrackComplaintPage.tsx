import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Lock,
  Mail,
  Paperclip,
  ShieldCheck,
  Star,
  User,
} from 'lucide-react';
import { CustomerLayout } from '../../components/Layout';
import { Button, Card, Input, StatusBadge, Textarea, cn } from '../../components/ui';
import { apiFetch, API_BASE, formatIST, getCustomerTrackToken, setCustomerTrackToken } from '../../lib/api';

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

const PROGRESS_NODES = [
  { key: 'NEW', label: 'Submitted', match: ['NEW'] },
  { key: 'ASSIGNED', label: 'Assigned', match: ['ASSIGNED'] },
  {
    key: 'IN_PROGRESS',
    label: 'In progress',
    match: ['IN_PROGRESS', 'AWAITING_CUSTOMER', 'AWAITING_PARTNER', 'ESCALATED', 'REOPENED'],
  },
  { key: 'RESOLVED', label: 'Resolved', match: ['RESOLVED'] },
  { key: 'CLOSED', label: 'Closed', match: ['CLOSED'] },
];

function getProgressIdx(status: string): number {
  if (status === 'CLOSED') return 4;
  if (status === 'RESOLVED') return 3;
  if (['IN_PROGRESS', 'AWAITING_CUSTOMER', 'AWAITING_PARTNER', 'ESCALATED', 'REOPENED'].includes(status)) return 2;
  if (status === 'ASSIGNED') return 1;
  return 0;
}

function getStageSummary(status: string) {
  switch (status) {
    case 'NEW':
      return {
        label: 'Awaiting branch assignment',
        note: 'Your ticket is queued and will be routed to the nearest branch coordinator shortly.',
      };
    case 'ASSIGNED':
      return {
        label: 'Assigned for review',
        note: 'A support executive has been assigned and will begin investigating against our SLA targets.',
      };
    case 'AWAITING_CUSTOMER':
      return {
        label: 'Waiting for your reply',
        note: 'Please reply below with the requested details so our team can continue the investigation.',
      };
    case 'AWAITING_PARTNER':
      return {
        label: 'With delivery partner',
        note: 'We are actively following up with the courier partner and will post updates here.',
      };
    case 'ESCALATED':
      return {
        label: 'Priority escalation active',
        note: 'Senior operations management is reviewing this case to ensure swift resolution.',
      };
    case 'RESOLVED':
      return {
        label: 'Resolution posted',
        note: 'Please review the resolution details below and confirm or rate your experience.',
      };
    case 'CLOSED':
      return {
        label: 'Case closed',
        note: 'This complaint has been resolved and formally closed.',
      };
    default:
      return {
        label: 'Active investigation',
        note: 'Our team is reviewing your shipment details. Working hours: Mon to Sat, 9:30 AM to 6:30 PM IST.',
      };
  }
}

export function TrackComplaintPage() {
  const [searchParams] = useSearchParams();
  const [ticketNumber, setTicketNumber] = useState(searchParams.get('ticket') || '');
  const [contact, setContact] = useState('');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [otpChannel, setOtpChannel] = useState<'EMAIL' | 'WHATSAPP' | null>(null);
  const [maskedDest, setMaskedDest] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [ticketData, setTicketData] = useState<TrackedTicketData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [replyText, setReplyText] = useState('');
  const [replyFiles, setReplyFiles] = useState<File[]>([]);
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

  const requestOtpCode = async (isResend = false) => {
    setError(null);
    setResendNotice(null);
    setLoading(true);
    try {
      const res = await apiFetch<{
        challengeId: string;
        channel?: 'EMAIL' | 'WHATSAPP';
        maskedDestination: string;
      }>('/api/public/track/request-otp', {
        method: 'POST',
        body: JSON.stringify({ ticketNumber, contact }),
      });
      setChallengeId(res.challengeId);
      setOtpChannel(res.channel ?? (contact.includes('@') ? 'EMAIL' : 'WHATSAPP'));
      setMaskedDest(res.maskedDestination);
      setOtp('');
      if (isResend) {
        setResendNotice(
          res.channel === 'WHATSAPP'
            ? `A new 6-digit verification code was sent on WhatsApp to ${res.maskedDestination}.`
            : `A new 6-digit verification code was emailed to ${res.maskedDestination}.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await requestOtpCode(false);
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

  const HeroBanner = (
    <section className="relative bg-[#072E66] text-white overflow-hidden">
      <div className="absolute inset-0 pointer-events-none select-none">
        <img
          src="/assets/aistudio/image_c71ff842.png"
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center lg:object-[78%_center] opacity-75"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#072E66] via-[#093D82]/90 via-45% to-[#072E66]/40"
          aria-hidden="true"
        />
      </div>

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-7 pb-14 sm:pt-8 sm:pb-16">
        <div className="max-w-xl space-y-1.5">
          <h1
            className="font-display font-extrabold tracking-tight text-white leading-tight"
            style={{ fontSize: 'clamp(1.5rem, 2.3vw, 2rem)' }}
          >
            Track your ticket
          </h1>
          <p className="text-xs sm:text-sm text-sky-100/95 leading-relaxed">
            Every update and reply from our team, in one place.
          </p>
        </div>
      </div>
    </section>
  );

  if (!ticketData) {
    return (
      <CustomerLayout fullBleed>
        {HeroBanner}

        <div className="relative z-20 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 pb-10">
          <div className="grid lg:grid-cols-12 gap-4 items-start">
            <Card className="lg:col-span-8 min-w-0 overflow-hidden shadow-[0_10px_28px_rgba(11,46,102,0.08)]">
              <div className="grid grid-cols-2 border-b border-[#E3EAF2] bg-[#F7FAFE] px-4 sm:px-5">
                <div
                  className={cn(
                    'relative py-3 flex items-center justify-center sm:justify-start gap-2 text-xs font-semibold',
                    !challengeId ? 'text-[#0B4A99]' : 'text-[#159B69]'
                  )}
                >
                  <span
                    className={cn(
                      'w-5 h-5 rounded-full text-[10.5px] font-bold font-mono tabular-nums flex items-center justify-center shrink-0',
                      !challengeId ? 'bg-[#0B4A99] text-white' : 'bg-[#159B69] text-white'
                    )}
                  >
                    {challengeId ? <Check className="w-3 h-3" /> : '1'}
                  </span>
                  <span>Identify ticket</span>
                  {!challengeId && <span className="absolute bottom-0 left-0 right-4 h-0.5 bg-[#D83A12]" />}
                </div>

                <div
                  className={cn(
                    'relative py-3 flex items-center justify-center sm:justify-start gap-2 text-xs font-semibold',
                    challengeId ? 'text-[#0B4A99]' : 'text-[#5C7089]'
                  )}
                >
                  <span
                    className={cn(
                      'w-5 h-5 rounded-full text-[10.5px] font-bold font-mono tabular-nums flex items-center justify-center shrink-0',
                      challengeId ? 'bg-[#0B4A99] text-white' : 'bg-white text-[#5C7089] border border-[#C8DAEE]'
                    )}
                  >
                    2
                  </span>
                  <span>Verify OTP</span>
                  {challengeId && <span className="absolute bottom-0 left-0 right-4 h-0.5 bg-[#D83A12]" />}
                </div>
              </div>

              <div className="p-5 space-y-4">
                {error && (
                  <div className="rounded-xl bg-[#FEF1EC] border border-[#F4C4B2] p-3.5 text-sm text-[#9E1724] flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-[#D83A12]" />
                    <span>{error}</span>
                  </div>
                )}

                {!challengeId ? (
                  <form className="space-y-5" onSubmit={handleRequestOtp}>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="track-ticket-no" className="block text-xs font-bold text-[#0B4A99] mb-1.5">
                          Ticket reference number <span className="text-[#D83A12]">*</span>
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-[#5C7089] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                        <label htmlFor="track-contact" className="block text-xs font-bold text-[#0B4A99] mb-1.5">
                          Registered email or mobile <span className="text-[#D83A12]">*</span>
                        </label>
                        <div className="relative">
                          <User className="w-4 h-4 text-[#5C7089] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <Input
                            id="track-contact"
                            required
                            value={contact}
                            onChange={(e) => setContact(e.target.value)}
                            placeholder="you@example.com or 98230 45678"
                            className="pl-10"
                          />
                        </div>
                        <p className="mt-1.5 text-[11px] text-[#5C7089]">
                          Email sends OTP to your inbox; mobile sends OTP on WhatsApp.
                        </p>
                      </div>
                    </div>

                    <Button type="submit" variant="secondary" size="md" className="w-full rounded-full" disabled={loading}>
                      <Lock className="w-3.5 h-3.5" />
                      {loading ? 'Sending verification code...' : 'Send OTP verification code'}
                    </Button>
                  </form>
                ) : (
                  <form className="space-y-4" onSubmit={handleVerifyOtp}>
                    <div className="rounded-lg bg-[#EAF3FC] border border-[#C5DCF5] p-3 text-xs sm:text-[13px] text-[#0B4A99] flex items-start gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-[#0B5ED7] shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <div>
                          {otpChannel === 'WHATSAPP' ? (
                            <>
                              A 6-digit verification code has been sent on <strong>WhatsApp</strong> to{' '}
                              <strong className="tabular-nums">{maskedDest}</strong>.
                            </>
                          ) : (
                            <>
                              A 6-digit verification code has been sent by email to <strong>{maskedDest}</strong>.
                            </>
                          )}
                        </div>
                        <p className="text-[11.5px] text-[#5C7089]">
                          {otpChannel === 'WHATSAPP'
                            ? 'Check your WhatsApp messages for the code. It expires in 10 minutes.'
                            : 'Check your email inbox (and spam or junk folder) for the code. It expires in 10 minutes.'}
                        </p>
                      </div>
                    </div>

                    {resendNotice && (
                      <div className="rounded-lg bg-[#E9F8F1] border border-[#BCE6D3] p-2.5 text-xs text-[#0E6E4A] flex items-center gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#159B69] shrink-0" />
                        <span>{resendNotice}</span>
                      </div>
                    )}

                    <div>
                      <label htmlFor="track-otp" className="block text-xs font-bold text-[#0B4A99] mb-1.5">
                        6-digit verification code <span className="text-[#D83A12]">*</span>
                      </label>
                      <Input
                        id="track-otp"
                        required
                        maxLength={6}
                        value={otp}
                        onChange={(e) => setOtp(e.target.value)}
                        placeholder="123456"
                        className="font-mono tracking-[0.35em] text-center text-base tabular-nums"
                      />
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <Button type="submit" variant="secondary" size="md" className="flex-1 rounded-full" disabled={loading}>
                        {loading ? 'Verifying...' : 'Verify and view ticket'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="md"
                        className="rounded-full"
                        disabled={loading}
                        onClick={() => requestOtpCode(true)}
                      >
                        Resend OTP
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="md"
                        className="rounded-full"
                        disabled={loading}
                        onClick={() => {
                          setChallengeId(null);
                          setOtpChannel(null);
                          setMaskedDest(null);
                          setResendNotice(null);
                          setError(null);
                          setOtp('');
                        }}
                      >
                        Back
                      </Button>
                    </div>
                  </form>
                )}

                <div className="pt-3 border-t border-[#E3EAF2] text-xs text-[#5C7089] flex flex-wrap items-center justify-between gap-2">
                  <span>Need to report a new shipment issue?</span>
                  <Link to="/raise-complaint" className="font-semibold text-[#0B5ED7] hover:text-[#0B4A99]">
                    Raise a ticket &rarr;
                  </Link>
                </div>
              </div>
            </Card>

            <aside className="lg:col-span-4 min-w-0 space-y-4">
              <div className="rounded-xl bg-[#0B4A99] text-white p-5 space-y-2.5 shadow-[0_10px_24px_rgba(11,74,153,0.16)]">
                <div className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-sky-200">
                  OTP-PROTECTED ACCESS
                </div>
                <h2 className="font-display font-bold text-base">What you can do inside</h2>
                <ul className="space-y-2 text-xs text-sky-100">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" />
                    <span>See live progress and timestamps</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" />
                    <span>Read staff updates and reply with files</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" />
                    <span>Confirm resolution and rate support</span>
                  </li>
                </ul>
              </div>
            </aside>
          </div>
        </div>
      </CustomerLayout>
    );
  }

  const { ticket, comments, attachments, feedback, statusTimeline } = ticketData;
  const currentIdx = getProgressIdx(ticket.status);
  const stageInfo = getStageSummary(ticket.status);

  // Merge comments and status milestones chronologically (newest first like Page 3)
  const timelineItems = [
    ...comments.map((cm) => ({
      id: `c-${cm.id}`,
      kind: cm.sender_type === 'CUSTOMER' ? ('customer' as const) : ('staff' as const),
      sender: cm.sender_type === 'CUSTOMER' ? 'You' : `GCS Support · ${cm.sender_name}`,
      message: cm.message,
      createdAt: cm.created_at,
    })),
    ...statusTimeline.map((st, idx) => ({
      id: `s-${idx}-${st.created_at}`,
      kind: 'milestone' as const,
      sender: st.to_status === 'NEW' ? 'Ticket raised' : `Status updated to ${st.to_status.replaceAll('_', ' ').toLowerCase()}`,
      message: '',
      createdAt: st.created_at,
    })),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const getNodeTimestamp = (matchStatuses: string[]) => {
    const found = statusTimeline.find((s) => matchStatuses.includes(s.to_status));
    return found ? formatIST(found.created_at) : null;
  };

  return (
    <CustomerLayout fullBleed>
      {HeroBanner}

      <div className="relative z-20 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 pb-10 space-y-4 animate-gcs-enter">
        {/* Top Overlapping Ticket Summary + Embedded 5-Step Progress Track (Page 3) */}
        <Card className="p-4 sm:p-5 shadow-[0_10px_28px_rgba(11,46,102,0.08)] space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-extrabold text-lg text-[#0B4A99] tabular-nums">
                  {ticket.ticketNumber}
                </span>
                <StatusBadge status={ticket.status} friendly />
              </div>
              <h2 className="font-display font-bold text-base sm:text-lg text-[#0B4A99] leading-snug">
                {ticket.subject}
              </h2>
              <p className="text-xs text-[#5C7089]">
                {ticket.categoryName}
                {ticket.subcategoryName ? ` · ${ticket.subcategoryName}` : ''} &middot; Raised{' '}
                <span className="tabular-nums">{formatIST(ticket.createdAt)}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#BCE6D3] bg-[#E9F8F1] px-3 py-1.5 text-xs font-semibold text-[#0E6E4A]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#159B69]" />
                Verified with OTP
              </span>
              <button
                type="button"
                onClick={() => {
                  setCustomerTrackToken(null);
                  setTicketData(null);
                  setChallengeId(null);
                }}
                className="inline-flex items-center rounded-lg border border-[#C8DAEE] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B4A99] hover:border-[#0B5ED7] cursor-pointer transition-colors"
              >
                Track another
              </button>
            </div>
          </div>

          <div className="border-t border-dashed border-[#D6E3F2] pt-4">
            <ol className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {PROGRESS_NODES.map((node, idx) => {
                const isDone = idx < currentIdx || ticket.status === 'CLOSED';
                const isActive = idx === currentIdx && ticket.status !== 'CLOSED';
                const ts = getNodeTimestamp(node.match);
                return (
                  <li key={node.key} className="relative space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          'w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors',
                          isDone
                            ? 'bg-[#159B69] text-white'
                            : isActive
                              ? 'border-2 border-[#D83A12] bg-white ring-3 ring-[#FEF1EC]'
                              : 'border border-[#C8DAEE] bg-white'
                        )}
                      >
                        {isDone && <Check className="w-3 h-3 stroke-[2.5]" />}
                      </span>
                      {idx < PROGRESS_NODES.length - 1 && (
                        <span
                          className={cn(
                            'hidden sm:block h-[2px] flex-1 rounded-full',
                            isDone ? 'bg-[#159B69]' : 'bg-[#D6E3F2]'
                          )}
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <div>
                      <div
                        className={cn(
                          'text-xs font-bold',
                          isDone || isActive ? 'text-[#0B4A99]' : 'text-[#5C7089]'
                        )}
                      >
                        {node.label}
                      </div>
                      <div className="text-[10.5px] text-[#5C7089] tabular-nums mt-0.5">
                        {isActive ? 'Now' : ts || '—'}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </Card>

        {actionMsg && (
          <div className="rounded-lg bg-[#E9F8F1] border border-[#BCE6D3] p-3 text-xs sm:text-[13px] text-[#0E6E4A] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#159B69]" />
            <span>{actionMsg}</span>
          </div>
        )}
        {error && (
          <div className="rounded-lg bg-[#FEF1EC] border border-[#F4C4B2] p-3 text-xs sm:text-[13px] text-[#9E1724] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#D83A12]" />
            <span>{error}</span>
          </div>
        )}

        {/* Main 8/4 Split Grid */}
        <div className="grid lg:grid-cols-12 gap-4 items-start">
          {/* Left 8 Columns: Updates & Replies + Add Reply + Resolution/Feedback */}
          <div className="lg:col-span-8 min-w-0 space-y-4">
            <div className="space-y-3">
              <h3 className="font-display font-extrabold text-base sm:text-lg text-[#0B4A99]">Updates and replies</h3>

              <div className="relative pl-4 space-y-3 before:absolute before:left-[4px] before:top-2 before:bottom-2 before:w-px before:bg-[#C8DAEE]">
                {timelineItems.map((item) => {
                  if (item.kind === 'milestone') {
                    return (
                      <div key={item.id} className="relative text-xs text-[#5C7089] py-0.5">
                        <span
                          className="absolute -left-4 top-1.5 w-2 h-2 rounded-full bg-[#159B69] ring-3 ring-[#ECF3FA]"
                          aria-hidden="true"
                        />
                        <span className="font-bold text-[#0B4A99]">{item.sender}</span> &middot;{' '}
                        <span className="tabular-nums">{formatIST(item.createdAt)}</span>
                      </div>
                    );
                  }

                  const isStaff = item.kind === 'staff';
                  return (
                    <div key={item.id} className="relative">
                      <span
                        className={cn(
                          'absolute -left-4 top-3.5 w-2 h-2 rounded-full ring-3 ring-[#ECF3FA]',
                          isStaff ? 'bg-[#D83A12]' : 'bg-[#94A3B8]'
                        )}
                        aria-hidden="true"
                      />
                      <div
                        className={cn(
                          'rounded-xl border p-3.5 sm:p-4 text-[13px] space-y-1',
                          isStaff
                            ? 'bg-white border-[#C8DAEE] shadow-[0_2px_8px_rgba(11,74,153,0.05)]'
                            : 'bg-[#F8FAFD] border-[#D6E3F2]'
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <strong className="text-[#0B4A99]">{item.sender}</strong>
                          <span className="text-[#5C7089] tabular-nums">{formatIST(item.createdAt)}</span>
                        </div>
                        <p className="text-[#142A43] whitespace-pre-wrap leading-relaxed">{item.message}</p>
                      </div>
                    </div>
                  );
                })}

                {/* Original Complaint Description entry */}
                <div className="relative">
                  <span
                    className="absolute -left-4 top-3.5 w-2 h-2 rounded-full bg-[#94A3B8] ring-3 ring-[#ECF3FA]"
                    aria-hidden="true"
                  />
                  <div className="rounded-xl border border-[#D6E3F2] bg-white/80 p-3.5 sm:p-4 text-[13px] space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <strong className="text-[#0B4A99]">Original complaint description</strong>
                      <span className="text-[#5C7089] tabular-nums">{formatIST(ticket.createdAt)}</span>
                    </div>
                    <p className="text-[#142A43] whitespace-pre-wrap leading-relaxed">{ticket.description}</p>
                  </div>
                </div>
              </div>
            </div>

            {ticket.status !== 'CLOSED' && (
              <Card className="p-4 sm:p-5 space-y-3">
                <h3 className="font-display font-bold text-sm sm:text-base text-[#0B4A99]">Add a reply</h3>
                <form onSubmit={handleSendReply} className="space-y-3">
                  <Textarea
                    required
                    minLength={2}
                    rows={3}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write a message to the support team"
                  />
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <label className="inline-flex items-center gap-2 cursor-pointer min-w-0">
                      <input
                        type="file"
                        multiple
                        accept=".jpg,.jpeg,.png,.pdf"
                        onChange={(e) => setReplyFiles(Array.from(e.target.files || []))}
                        className="sr-only"
                      />
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C8DAEE] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0B4A99] hover:border-[#0B5ED7] transition-colors shrink-0">
                        <Paperclip className="w-3.5 h-3.5" />
                        Attach
                      </span>
                      {replyFiles.length > 0 && (
                        <span className="text-xs text-[#5C7089] truncate">
                          {replyFiles.map((f) => f.name).join(', ')}
                        </span>
                      )}
                    </label>
                    <Button type="submit" variant="secondary" size="md" className="rounded-full px-5">
                      Send reply
                    </Button>
                  </div>
                </form>
              </Card>
            )}

            {/* Resolution Summary */}
            {ticket.resolutionSummary && (
              <Card className="p-4 sm:p-5 border-[#BCE6D3] bg-[#E9F8F1]/75 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold text-sm sm:text-base text-[#0E6E4A] font-display">Resolution details</h3>
                  <span className="text-xs text-[#0E6E4A] tabular-nums">{formatIST(ticket.resolvedAt)}</span>
                </div>
                <div className="grid sm:grid-cols-3 gap-3 text-[13px] text-[#142A43]">
                  <div>
                    <div className="text-[11px] text-[#5C7089]">Category</div>
                    <div className="font-semibold mt-0.5">{ticket.resolutionCategory}</div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="text-[11px] text-[#5C7089]">Action taken</div>
                    <div className="font-medium mt-0.5">{ticket.resolutionAction}</div>
                  </div>
                  <div className="sm:col-span-3">
                    <div className="text-[11px] text-[#5C7089]">Resolution summary</div>
                    <div className="mt-0.5 leading-relaxed">{ticket.resolutionSummary}</div>
                  </div>
                </div>
              </Card>
            )}

            {/* Customer Feedback */}
            {['RESOLVED', 'CLOSED'].includes(ticket.status) && (
              <Card className="p-4 sm:p-5 space-y-3">
                <h3 className="font-bold text-sm sm:text-base text-[#0B4A99] font-display">Rate your resolution</h3>
                {feedback ? (
                  <div className="text-[13px] text-[#142A43] space-y-1">
                    <div>
                      Resolved confirmed: <strong>{feedback.resolved_confirmed ? 'Yes' : 'No'}</strong> &middot; Rating:{' '}
                      <strong className="tabular-nums">{feedback.rating} / 5</strong>
                    </div>
                    {feedback.comments && <div className="text-[#5C7089]">&ldquo;{feedback.comments}&rdquo;</div>}
                  </div>
                ) : (
                  <form onSubmit={handleFeedback} className="space-y-3">
                    <div className="flex flex-wrap gap-4 text-[13px]">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          checked={fbResolved}
                          onChange={() => setFbResolved(true)}
                          className="accent-[#0B4A99]"
                        />
                        <span>Yes, my complaint was resolved</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          checked={!fbResolved}
                          onChange={() => setFbResolved(false)}
                          className="accent-[#D83A12]"
                        />
                        <span>No, issue remains unresolved</span>
                      </label>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-[#142A43] font-medium">Support rating:</span>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setFbRating(star)}
                          aria-label={`Rate ${star} out of 5`}
                          className="p-0.5 cursor-pointer"
                        >
                          <Star
                            className={`w-5 h-5 transition-colors ${
                              star <= fbRating ? 'fill-[#D99525] text-[#D99525]' : 'text-[#D6E3F2]'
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
                    <Button type="submit" size="sm" variant="secondary" className="rounded-full">
                      Submit feedback
                    </Button>
                  </form>
                )}
              </Card>
            )}
          </div>

          {/* Right 4 Columns: Status Highlight Card + Ticket Details + When Resolved */}
          <aside className="lg:col-span-4 min-w-0 space-y-4">
            <div className="rounded-xl bg-[#0B4A99] text-white p-5 space-y-2.5 shadow-[0_10px_24px_rgba(11,74,153,0.16)]">
              <div className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-sky-200">CURRENT STATUS</div>
              <div className="font-display font-extrabold text-xl leading-tight">{stageInfo.label}</div>
              <div className="h-1.5 w-full rounded-full bg-white/20 overflow-hidden">
                <div
                  className="h-full rounded-full bg-white transition-all"
                  style={{ width: `${((currentIdx + 1) / PROGRESS_NODES.length) * 100}%` }}
                />
              </div>
              <p className="text-xs text-sky-100 leading-relaxed">{stageInfo.note}</p>
            </div>

            <Card className="p-4 sm:p-5 space-y-3">
              <h3 className="font-display font-bold text-sm sm:text-base text-[#0B4A99]">Ticket details</h3>
              <dl className="space-y-2 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-[#5C7089]">Tracking no.</dt>
                  <dd className="font-mono font-bold text-[#0B4A99] text-right tabular-nums">
                    {ticket.trackingNumber || 'Not provided'}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-[#5C7089]">Category</dt>
                  <dd className="font-semibold text-[#0B4A99] text-right">{ticket.categoryName}</dd>
                </div>
                {ticket.subcategoryName && (
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-[#5C7089]">Subcategory</dt>
                    <dd className="font-semibold text-[#0B4A99] text-right">{ticket.subcategoryName}</dd>
                  </div>
                )}
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-[#5C7089]">Updated</dt>
                  <dd className="font-medium text-[#142A43] text-right tabular-nums">{formatIST(ticket.updatedAt)}</dd>
                </div>
              </dl>

              {attachments.length > 0 && (
                <div className="pt-2.5 border-t border-[#E3EAF2] space-y-1.5">
                  {attachments.map((att) => {
                    const isImage = /\.(jpe?g|png|webp|gif)$/i.test(att.original_filename);
                    return (
                      <a
                        key={att.id}
                        href={`${API_BASE}${att.downloadUrl}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-2 text-xs font-medium text-[#0B4A99] hover:text-[#0B5ED7] hover:underline"
                      >
                        {isImage ? (
                          <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <FileText className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span className="truncate">{att.original_filename}</span>
                      </a>
                    );
                  })}
                </div>
              )}
            </Card>

            {!['RESOLVED', 'CLOSED'].includes(ticket.status) && (
              <div className="rounded-xl border border-dashed border-[#B8CCE4] bg-white/55 p-4 space-y-1">
                <h3 className="font-display font-bold text-xs sm:text-sm text-[#0B4A99]">When it is resolved</h3>
                <p className="text-[11.5px] text-[#5C7089] leading-relaxed">
                  You will be asked to confirm the fix and rate your experience once our team posts a resolution.
                </p>
              </div>
            )}
          </aside>
        </div>
      </div>
    </CustomerLayout>
  );
}
