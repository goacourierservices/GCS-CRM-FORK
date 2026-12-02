import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Lock, MessageSquare, Paperclip, RotateCcw, Star } from 'lucide-react';
import { CustomerLayout } from '../../components/Layout';
import { Button, Card, Input, StatusBadge, Textarea } from '../../components/ui';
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
      <CustomerLayout>
        <div className="max-w-lg mx-auto space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-[#0f2942]">Track Your Complaint</h1>
            <p className="text-sm text-slate-600 mt-1">
              Verify your registered email or mobile number via OTP to view your ticket details securely.
            </p>
          </div>

          <Card className="p-6 space-y-5">
            {error && <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">{error}</div>}

            {!challengeId ? (
              <form className="space-y-4" onSubmit={handleRequestOtp}>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Ticket Number</label>
                  <Input
                    required
                    value={ticketNumber}
                    onChange={(e) => setTicketNumber(e.target.value)}
                    placeholder="GCS-2026-000001"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Registered Email or Mobile Number
                  </label>
                  <Input
                    required
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    placeholder="you@example.com or 9823000000"
                  />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  <Lock className="w-4 h-4" />
                  {loading ? 'Sending Verification Code...' : 'Send OTP Verification Code'}
                </Button>
              </form>
            ) : (
              <form className="space-y-4" onSubmit={handleVerifyOtp}>
                <p className="text-sm text-slate-600">
                  A 6-digit verification code has been sent to <strong>{maskedDest}</strong>.
                </p>
                {devOtpPreview && (
                  <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                    Development OTP Preview: <strong className="font-mono text-sm">{devOtpPreview}</strong>
                  </div>
                )}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">6-Digit OTP</label>
                  <Input
                    required
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="123456"
                    className="font-mono tracking-widest text-center text-lg"
                  />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" className="flex-1" disabled={loading}>
                    {loading ? 'Verifying...' : 'Verify & View Ticket'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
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
          </Card>
        </div>
      </CustomerLayout>
    );
  }

  const { ticket, comments, attachments, feedback, statusTimeline } = ticketData;

  return (
    <CustomerLayout>
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-mono text-slate-500">{ticket.ticketNumber}</div>
            <h1 className="text-2xl font-bold text-[#0f2942]">{ticket.subject}</h1>
          </div>
          <div className="flex items-center gap-3">
            <StatusBadge status={ticket.status} />
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setCustomerTrackToken(null);
                setTicketData(null);
                setChallengeId(null);
              }}
            >
              Track Another Ticket
            </Button>
          </div>
        </div>

        {actionMsg && (
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            {actionMsg}
          </div>
        )}
        {error && <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">{error}</div>}

        <Card className="p-6 space-y-4">
          <div className="grid sm:grid-cols-3 gap-4 text-sm">
            <div>
              <div className="text-xs text-slate-500">Category</div>
              <div className="font-medium">
                {ticket.categoryName}
                {ticket.subcategoryName ? ` — ${ticket.subcategoryName}` : ''}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Tracking Number</div>
              <div className="font-medium font-mono">{ticket.trackingNumber || 'Not provided'}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Registered On</div>
              <div className="font-medium">{formatIST(ticket.createdAt)}</div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200">
            <div className="text-xs text-slate-500 mb-1">Complaint Description</div>
            <p className="text-sm text-slate-800 whitespace-pre-wrap">{ticket.description}</p>
          </div>

          {attachments.length > 0 && (
            <div className="pt-3 border-t border-slate-200">
              <div className="text-xs text-slate-500 mb-2">Uploaded Documents</div>
              <div className="flex flex-wrap gap-2">
                {attachments.map((att) => (
                  <a
                    key={att.id}
                    href={`${API_BASE}${att.downloadUrl}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-[#0f2942] hover:bg-slate-100"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                    {att.original_filename}
                  </a>
                ))}
              </div>
            </div>
          )}
        </Card>

        {/* Resolution Summary */}
        {ticket.resolutionSummary && (
          <Card className="p-6 border-emerald-200 bg-emerald-50/40 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-emerald-900">Resolution Details</h2>
              <span className="text-xs text-emerald-700">{formatIST(ticket.resolvedAt)}</span>
            </div>
            <div className="text-sm space-y-1 text-slate-800">
              <div>
                <strong>Category:</strong> {ticket.resolutionCategory}
              </div>
              <div>
                <strong>Summary:</strong> {ticket.resolutionSummary}
              </div>
              <div>
                <strong>Action Taken:</strong> {ticket.resolutionAction}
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
                  <form onSubmit={handleReopen} className="space-y-2 pt-2 border-t border-emerald-200">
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

        {/* Customer Feedback (SRS Section 14) */}
        {['RESOLVED', 'CLOSED'].includes(ticket.status) && (
          <Card className="p-6 space-y-4">
            <h2 className="font-semibold text-[#0f2942]">Customer Feedback</h2>
            {feedback ? (
              <div className="text-sm text-slate-700 space-y-1">
                <div>
                  Resolved Confirmed: <strong>{feedback.resolved_confirmed ? 'Yes' : 'No'}</strong> &bull; Rating:{' '}
                  <strong>{feedback.rating} / 5</strong>
                </div>
                {feedback.comments && <div className="text-slate-600">"{feedback.comments}"</div>}
              </div>
            ) : (
              <form onSubmit={handleFeedback} className="space-y-4">
                <div className="flex flex-wrap gap-4 text-sm">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" checked={fbResolved} onChange={() => setFbResolved(true)} />
                    <span>Yes, my complaint was resolved</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" checked={!fbResolved} onChange={() => setFbResolved(false)} />
                    <span>No, issue remains unresolved</span>
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-slate-700">Support Rating:</span>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setFbRating(star)}
                      className="p-1 cursor-pointer"
                    >
                      <Star
                        className={`w-6 h-6 ${star <= fbRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`}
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

        {/* Timeline & Communication */}
        <div className="grid md:grid-cols-3 gap-6">
          <Card className="p-5 md:col-span-2 space-y-4">
            <h2 className="font-semibold text-[#0f2942] flex items-center gap-2">
              <MessageSquare className="w-4 h-4" />
              Communication History
            </h2>

            {comments.length === 0 ? (
              <p className="text-sm text-slate-500">No updates yet. Our team will review your complaint shortly.</p>
            ) : (
              <div className="space-y-3">
                {comments.map((cm) => (
                  <div
                    key={cm.id}
                    className={`rounded-lg p-3.5 text-sm border ${
                      cm.sender_type === 'CUSTOMER'
                        ? 'bg-sky-50 border-sky-200 ml-4'
                        : 'bg-slate-50 border-slate-200 mr-4'
                    }`}
                  >
                    <div className="flex justify-between text-xs text-slate-500 mb-1">
                      <span className="font-semibold text-slate-700">{cm.sender_name}</span>
                      <span>{formatIST(cm.created_at)}</span>
                    </div>
                    <p className="text-slate-800 whitespace-pre-wrap">{cm.message}</p>
                  </div>
                ))}
              </div>
            )}

            {ticket.status !== 'CLOSED' && (
              <form onSubmit={handleSendReply} className="pt-3 border-t border-slate-200 space-y-3">
                <Textarea
                  required
                  minLength={2}
                  rows={3}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write a reply or provide requested information..."
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="file"
                    multiple
                    accept=".jpg,.jpeg,.png,.pdf"
                    onChange={(e) => setReplyFiles(Array.from(e.target.files || []))}
                    className="text-xs text-slate-600"
                  />
                  <Button type="submit" size="sm">
                    Send Reply
                  </Button>
                </div>
              </form>
            )}
          </Card>

          <Card className="p-5 space-y-3">
            <h2 className="font-semibold text-[#0f2942]">Status Timeline</h2>
            <ol className="space-y-3 border-l-2 border-slate-200 pl-4">
              {statusTimeline.map((st, i) => (
                <li key={i} className="text-xs">
                  <div className="font-semibold text-slate-800">{st.to_status.replaceAll('_', ' ')}</div>
                  <div className="text-slate-500">{formatIST(st.created_at)}</div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </CustomerLayout>
  );
}
