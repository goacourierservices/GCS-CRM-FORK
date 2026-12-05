import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Mail,
  MessageCircle,
  Paperclip,
  Send,
  SlidersHorizontal,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { TICKET_PRIORITIES, TICKET_STATUSES } from '@gcs/shared';
import { StaffLayout } from '../../components/Layout';
import { Button, Card, Input, PriorityBadge, Select, StatusBadge, Textarea, cn } from '../../components/ui';
import { apiFetch, API_BASE, formatIST, getStaffToken } from '../../lib/api';
import { useAuth } from '../../lib/auth';

interface TicketDetailPayload {
  ticket: {
    id: string;
    ticket_number: string;
    tracking_number: string | null;
    subject: string;
    description: string;
    priority: string;
    status: string;
    branch_id: string | null;
    department_id: string | null;
    assigned_to: string | null;
    due_at: string | null;
    first_response_at: string | null;
    sla_breached: boolean;
    resolution_category: string | null;
    resolution_summary: string | null;
    resolution_action: string | null;
    resolved_at: string | null;
    closed_at: string | null;
    created_at: string;
    customer_name: string;
    customer_email: string;
    customer_phone: string;
    category_name: string;
    subcategory_name: string | null;
    branch_name: string | null;
    department_name: string | null;
    assignee_name: string | null;
    totalAgeMinutes: number;
    totalWaitingMinutes: number;
  };
  assignments: Array<{
    id: string;
    assigned_to_name: string;
    assigned_by_name: string | null;
    branch_name: string | null;
    department_name: string | null;
    remarks: string | null;
    assigned_at: string;
  }>;
  comments: Array<{
    id: string;
    sender_type: string;
    sender_name: string;
    message: string;
    communication_type: string;
    created_at: string;
  }>;
  internalNotes: Array<{
    id: string;
    author_name: string;
    note: string;
    is_escalation_note: boolean;
    created_at: string;
  }>;
  attachments: Array<{
    id: string;
    original_filename: string;
    uploaded_by_type: string;
    is_private: boolean;
    downloadUrl: string;
    created_at: string;
  }>;
  statusHistory: Array<{
    id: string;
    from_status: string | null;
    to_status: string;
    changed_by_name: string;
    reason: string | null;
    created_at: string;
  }>;
  investigations: Array<{
    id: string;
    investigator_name: string;
    investigation_date: string;
    remarks: string;
    contacted_person: string | null;
    contact_method: string | null;
    partner_reference: string | null;
    partner_response: string | null;
    action_taken: string;
    next_followup_date: string | null;
    followup_completed_at: string | null;
    followup_outcome: string | null;
    completed_by_name: string | null;
  }>;
  partnerFollowups: Array<{
    id: string;
    partner_name: string;
    partner_complaint_number: string | null;
    contact_person: string | null;
    contact_details: string | null;
    date_reported: string;
    partner_response: string | null;
    partner_status: string;
    next_followup_at: string | null;
    created_by_name: string;
  }>;
  feedback: { resolved_confirmed: boolean; rating: number; comments: string | null } | null;
  notifications: Array<{
    id: string;
    event_type: string;
    recipient_email: string;
    subject: string;
    status: string;
    attempt_count: number;
    created_at: string;
  }>;
}

interface Directory {
  employees: Array<{ id: string; full_name: string; branch_id: string | null; department_id: string | null }>;
  branches: Array<{ id: string; name: string }>;
  departments: Array<{ id: string; name: string }>;
  partners: Array<{ id: string; name: string }>;
  resolutionCategories: string[];
}

export function TicketDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { hasPerm } = useAuth();
  const [data, setData] = useState<TicketDetailPayload | null>(null);
  const [dir, setDir] = useState<Directory | null>(null);
  const [tab, setTab] = useState<'comm' | 'inv' | 'partner' | 'resolve' | 'history'>('comm');
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [sendPdfOnDelete, setSendPdfOnDelete] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [handlingOpen, setHandlingOpen] = useState(false);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Direct customer WhatsApp / Email + Reference PDF outreach
  const [contactOpen, setContactOpen] = useState(false);
  const [contactChannel, setContactChannel] = useState<'WHATSAPP' | 'EMAIL' | 'BOTH'>('WHATSAPP');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactIncludePdf, setContactIncludePdf] = useState(true);
  const [contactRecordConv, setContactRecordConv] = useState(true);
  const [contactSending, setContactSending] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [copiedWa, setCopiedWa] = useState(false);
  const [contactResult, setContactResult] = useState<{
    email?: { queued: boolean; recipient: string; pdfAttached: boolean };
    whatsapp?: {
      sent: boolean;
      provider: string;
      whatsappUrl: string;
      pdfUrl?: string;
      pdfFilename?: string;
      error?: string;
    };
    pdfFilename?: string;
    pdfUrl?: string;
  } | null>(null);

  // Controls
  const [assignTo, setAssignTo] = useState('');
  const [assignBranch, setAssignBranch] = useState('');
  const [assignDept, setAssignDept] = useState('');
  const [assignRemarks, setAssignRemarks] = useState('');
  const [newStatus, setNewStatus] = useState('');
  const [statusReason, setStatusReason] = useState('');
  const [newPriority, setNewPriority] = useState('');

  // Unified Conversation Composer (Page 8)
  const [composerMode, setComposerMode] = useState<'public' | 'internal'>('public');
  const [pubMsg, setPubMsg] = useState('');
  const [pubType, setPubType] = useState<'UPDATE' | 'INFO_REQUEST'>('UPDATE');
  const [privNote, setPrivNote] = useState('');
  const [isEscNote, setIsEscNote] = useState(false);

  // Investigation
  const [invDate, setInvDate] = useState(new Date().toISOString().slice(0, 10));
  const [invRemarks, setInvRemarks] = useState('');
  const [invContactPerson, setInvContactPerson] = useState('');
  const [invContactMethod, setInvContactMethod] = useState('PHONE');
  const [invPartnerRef, setInvPartnerRef] = useState('');
  const [invActionTaken, setInvActionTaken] = useState('');
  const [invNextFollowup, setInvNextFollowup] = useState('');
  const [followupOutcomes, setFollowupOutcomes] = useState<Record<string, string>>({});

  // Partner
  const [pfPartner, setPfPartner] = useState('Blue Dart');
  const [pfComplaintNo, setPfComplaintNo] = useState('');
  const [pfContactPerson, setPfContactPerson] = useState('');
  const [pfContactDetails, setPfContactDetails] = useState('');
  const [pfDateReported, setPfDateReported] = useState(new Date().toISOString().slice(0, 10));
  const [pfResponse, setPfResponse] = useState('');
  const [pfStatus, setPfStatus] = useState<'PENDING' | 'RESPONDED' | 'RESOLVED'>('PENDING');

  // Resolution
  const [resCat, setResCat] = useState('Shipment delivered');
  const [resDesc, setResDesc] = useState('');
  const [resAction, setResAction] = useState('');

  const applyLoadedPayload = (detail: TicketDetailPayload, directory: Directory) => {
    setData(detail);
    setDir(directory);
    setAssignTo(detail.ticket.assigned_to || '');
    setAssignBranch(detail.ticket.branch_id || '');
    setAssignDept(detail.ticket.department_id || '');
    setNewStatus(detail.ticket.status);
    setNewPriority(detail.ticket.priority);
    if (directory.partners.length && !pfPartner) setPfPartner(directory.partners[0].name);
  };

  const load = async () => {
    if (!id) return;
    const [detail, directory] = await Promise.all([
      apiFetch<TicketDetailPayload>(`/api/staff/tickets/${id}`, { authMode: 'staff' }),
      apiFetch<Directory>('/api/staff/directory', { authMode: 'staff' }),
    ]);
    applyLoadedPayload(detail, directory);
  };

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    Promise.all([
      apiFetch<TicketDetailPayload>(`/api/staff/tickets/${id}`, { authMode: 'staff' }),
      apiFetch<Directory>('/api/staff/directory', { authMode: 'staff' }),
    ])
      .then(([detail, directory]) => {
        if (!cancelled) applyLoadedPayload(detail, directory);
      })
      .catch((e) => {
        if (!cancelled) setBanner({ type: 'err', text: e instanceof Error ? e.message : 'Failed to load ticket.' });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (!handlingOpen && !customerOpen && !contactOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setHandlingOpen(false);
        setCustomerOpen(false);
        setContactOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlingOpen, customerOpen, contactOpen]);

  const runAction = async (fn: () => Promise<void>, successText: string, closeModalOnSuccess = false) => {
    setBanner(null);
    setModalError(null);
    try {
      await fn();
      setBanner({ type: 'ok', text: successText });
      if (closeModalOnSuccess) {
        setHandlingOpen(false);
        setCustomerOpen(false);
      }
      await load();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Action failed.';
      setBanner({ type: 'err', text: msg });
      setModalError(msg);
    }
  };

  const unifiedThread = useMemo(() => {
    if (!data) return [];
    const items = [
      {
        id: 'origin',
        kind: 'customer' as const,
        author: data.ticket.customer_name,
        badge: 'Customer',
        body: data.ticket.description,
        createdAt: data.ticket.created_at,
      },
      ...data.comments.map((cm) => ({
        id: `c-${cm.id}`,
        kind: cm.sender_type === 'CUSTOMER' ? ('customer' as const) : ('public' as const),
        author: cm.sender_name,
        badge: cm.sender_type === 'CUSTOMER' ? 'Customer' : 'Public reply',
        body: cm.message,
        createdAt: cm.created_at,
      })),
      ...data.internalNotes.map((n) => ({
        id: `n-${n.id}`,
        kind: 'internal' as const,
        author: n.author_name,
        badge: 'Internal note, not visible to customer',
        body: n.note,
        createdAt: n.created_at,
      })),
    ];
    return items.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }, [data]);

  if (!data) {
    return (
      <StaffLayout compactSidebar hideTopBar>
        <div className="p-10 text-center text-sm text-[#5C7089]">
          {banner?.type === 'err' ? banner.text : 'Loading ticket workspace...'}
        </div>
      </StaffLayout>
    );
  }

  const { ticket } = data;
  const isClosed = ticket.status === 'CLOSED';
  const isResolvedOrClosed = ticket.status === 'RESOLVED' || ticket.status === 'CLOSED';
  const canDeleteResolved = hasPerm('ticket:resolve') && isResolvedOrClosed;
  const canEscalate =
    hasPerm('ticket:escalate') && !isClosed && ticket.status !== 'ESCALATED' && ticket.status !== 'RESOLVED';
  const canAwaitingPartner =
    hasPerm('ticket:status_update') && !isClosed && !['AWAITING_PARTNER', 'RESOLVED'].includes(ticket.status);

  const handleDownloadReferencePdf = async () => {
    setBanner(null);
    try {
      const token = getStaffToken();
      const endpoint = isClosed
        ? `${API_BASE}/api/staff/tickets/${ticket.id}/closure-pdf`
        : `${API_BASE}/api/staff/tickets/${ticket.id}/reference-pdf`;
      const res = await fetch(endpoint, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errBody?.error || 'Failed to generate ticket PDF.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${ticket.ticket_number}-${isClosed ? 'closure' : 'reference'}-summary.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setBanner({ type: 'err', text: e instanceof Error ? e.message : 'Unable to download ticket PDF.' });
    }
  };

  const openContactModal = (channel: 'WHATSAPP' | 'EMAIL' | 'BOTH') => {
    const statusLabel = ticket.status.replaceAll('_', ' ');
    const lines = [
      `Dear ${ticket.customer_name},`,
      '',
      `Here is an update from Goa Courier Services™ regarding your ticket ${ticket.ticket_number} (${ticket.subject}).`,
      `Current Status: ${statusLabel}`,
      ...(ticket.tracking_number ? [`Tracking / AWB: ${ticket.tracking_number}`] : []),
      ...(ticket.resolution_summary ? [`Resolution: ${ticket.resolution_summary}`] : []),
      '',
      'Please find your ticket summary PDF attached/linked for your reference.',
    ];
    setContactChannel(channel);
    setContactSubject(`Update on Ticket ${ticket.ticket_number} – ${ticket.subject}`);
    setContactMessage(lines.join('\n'));
    setContactIncludePdf(true);
    setContactRecordConv(true);
    setContactError(null);
    setContactResult(null);
    setCopiedWa(false);
    setContactOpen(true);
  };

  const handleSendDirectContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);
    setContactSending(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        email?: { queued: boolean; recipient: string; pdfAttached: boolean };
        whatsapp?: {
          sent: boolean;
          provider: string;
          whatsappUrl: string;
          pdfUrl?: string;
          pdfFilename?: string;
          error?: string;
        };
        pdfFilename?: string;
        pdfUrl?: string;
      }>(`/api/staff/tickets/${ticket.id}/contact-customer`, {
        method: 'POST',
        body: JSON.stringify({
          channel: contactChannel,
          subject: contactChannel === 'WHATSAPP' ? undefined : contactSubject,
          message: contactMessage,
          includePdf: contactIncludePdf,
          recordInConversation: contactRecordConv,
          dispatchMode: 'API',
        }),
        authMode: 'staff',
      });
      setContactResult(res);
      await load();
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Failed to send customer message.');
    } finally {
      setContactSending(false);
    }
  };

  const handleDeleteResolvedTicket = async () => {
    setBanner(null);
    setDeleting(true);
    try {
      const res = await apiFetch<{ ok: boolean; deletedTicketNumber: string; closurePdfSent: boolean }>(
        `/api/staff/tickets/${ticket.id}?sendClosurePdf=${sendPdfOnDelete ? 'true' : 'false'}`,
        {
          method: 'DELETE',
          authMode: 'staff',
        }
      );
      const qs = new URLSearchParams({
        deleted: res.deletedTicketNumber || ticket.ticket_number,
        pdfSent: res.closurePdfSent ? '1' : '0',
      });
      navigate(`/staff/tickets?${qs.toString()}`);
    } catch (e) {
      setBanner({ type: 'err', text: e instanceof Error ? e.message : 'Failed to delete ticket.' });
      setDeleting(false);
    }
  };

  return (
    <StaffLayout compactSidebar hideTopBar>
      <div className="space-y-4 min-w-0">
        {/* Breadcrumb (Page 8) */}
        <nav className="flex items-center gap-2 text-xs text-[#5C7089]" aria-label="Breadcrumb">
          <Link to="/staff" className="hover:text-[#0B4A99]">
            Dashboard
          </Link>
          <span>/</span>
          <Link to="/staff/tickets" className="hover:text-[#0B4A99]">
            All tickets
          </Link>
          <span>/</span>
          <span className="font-mono font-bold text-[#0B4A99] tabular-nums">{ticket.ticket_number}</span>
        </nav>

        {/* Top Ticket Header Card (Page 8) */}
        <Card className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-lg font-extrabold text-[#0B4A99] tabular-nums">
                {ticket.ticket_number}
              </span>
              <PriorityBadge priority={ticket.priority} />
              <StatusBadge status={ticket.status} />
              {ticket.sla_breached && (
                <span className="inline-flex items-center gap-1 rounded-md border border-[#F4C4B2] bg-[#D83A12] px-2 py-0.5 text-[10.5px] font-semibold text-white">
                  <AlertTriangle className="w-3 h-3" /> SLA breached
                </span>
              )}
            </div>
            <h1 className="text-base sm:text-lg font-bold text-[#0B4A99] font-display tracking-tight break-words">
              {ticket.subject}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setModalError(null);
                setHandlingOpen(true);
              }}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" /> Handling
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setModalError(null);
                setCustomerOpen(true);
              }}
            >
              <User className="w-3.5 h-3.5" /> Customer Info
            </Button>
            {canEscalate && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-full border-[#D83A12] text-[#D83A12] hover:bg-[#FEF1EC] hover:border-[#D83A12]"
                onClick={() =>
                  runAction(async () => {
                    await apiFetch(`/api/staff/tickets/${ticket.id}/status`, {
                      method: 'PATCH',
                      body: JSON.stringify({ status: 'ESCALATED', reason: 'Escalated from ticket workspace' }),
                      authMode: 'staff',
                    });
                  }, 'Ticket escalated to management.')
                }
              >
                Escalate
              </Button>
            )}
            {canAwaitingPartner && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-full"
                onClick={() =>
                  runAction(async () => {
                    await apiFetch(`/api/staff/tickets/${ticket.id}/status`, {
                      method: 'PATCH',
                      body: JSON.stringify({ status: 'AWAITING_PARTNER', reason: 'Awaiting courier partner update' }),
                      authMode: 'staff',
                    });
                  }, 'Status updated to Awaiting partner.')
                }
              >
                Awaiting partner
              </Button>
            )}
            {!isClosed && ticket.status !== 'RESOLVED' && (
              <Button
                type="button"
                size="sm"
                variant="success"
                className="rounded-full"
                onClick={() => setTab('resolve')}
              >
                Mark resolved
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-full"
              onClick={handleDownloadReferencePdf}
            >
              <Download className="w-3.5 h-3.5" /> {isClosed ? 'Closure PDF' : 'Reference PDF'}
            </Button>
            {canDeleteResolved && (
              <Button
                type="button"
                size="sm"
                variant="danger"
                className="rounded-full"
                onClick={() => setConfirmDeleteOpen((v) => !v)}
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete ticket
              </Button>
            )}
          </div>
        </Card>

        {confirmDeleteOpen && canDeleteResolved && (
          <Card className="p-4 sm:p-5 border-2 border-[#F4C4B2] bg-[#FEF1EC]/70 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="font-bold text-sm text-[#9E1724] font-display">
                  Delete resolved ticket {ticket.ticket_number}?
                </h2>
                <p className="text-xs text-[#6B1D26]">
                  This permanently deletes the ticket record (note: tickets resolved in a month are also automatically
                  deleted after the 2nd of the next month).
                </p>
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-[#142A43] cursor-pointer">
              <input
                type="checkbox"
                checked={sendPdfOnDelete}
                onChange={(e) => setSendPdfOnDelete(e.target.checked)}
                className="accent-[#0B4A99]"
              />
              <span>Email official Ticket Closure Summary PDF (closed status &amp; ticket details) to customer before deleting</span>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="danger"
                className="rounded-full"
                disabled={deleting}
                onClick={handleDeleteResolvedTicket}
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deleting ? 'Deleting...' : 'Confirm delete'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-full"
                disabled={deleting}
                onClick={() => setConfirmDeleteOpen(false)}
              >
                Cancel
              </Button>
            </div>
          </Card>
        )}

        {banner && (
          <div
            className={cn(
              'rounded-xl border p-3.5 text-sm',
              banner.type === 'ok'
                ? 'bg-[#E9F8F1] border-[#BCE6D3] text-[#0E6E4A]'
                : 'bg-[#FEF1EC] border-[#F4C4B2] text-[#9E1724]'
            )}
          >
            {banner.text}
          </div>
        )}

        {/* Underline Tab Navigation (Page 8) */}
        <div className="border-b border-[#D6E3F2] flex items-center gap-5 overflow-x-auto">
          {[
            { id: 'comm', label: 'Conversation' },
            { id: 'inv', label: 'Investigation' },
            { id: 'partner', label: 'Partner follow-up' },
            { id: 'resolve', label: 'Resolution' },
            { id: 'history', label: 'Audit trail' },
          ].map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={cn(
                  'relative pb-2.5 text-xs sm:text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors',
                  active ? 'text-[#0B4A99]' : 'text-[#5C7089] hover:text-[#0B4A99]'
                )}
              >
                {t.label}
                {active && <span className="absolute bottom-0 inset-x-0 h-[2.5px] rounded-full bg-[#0B4A99]" />}
              </button>
            );
          })}
        </div>

        {/* Main 8/4 Split Workspace */}
        <div className="grid lg:grid-cols-12 gap-4 items-start">
          {/* Left 8 Columns */}
          <div className="lg:col-span-8 space-y-4 min-w-0">
            {tab === 'comm' && (
              <div className="space-y-3.5">
                <div className="space-y-2.5">
                  {unifiedThread.map((item) => {
                    if (item.kind === 'internal') {
                      return (
                        <div
                          key={item.id}
                          className="sm:ml-6 rounded-xl border border-dashed border-[#D83A12]/60 gcs-internal-hatch p-3.5 sm:p-4 text-[13px] space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <strong className="text-[#0B4A99]">{item.author}</strong>
                              <span className="inline-flex items-center rounded-md bg-[#D83A12] px-2 py-0.5 text-[10px] font-bold text-white">
                                {item.badge}
                              </span>
                            </div>
                            <span className="text-[#5C7089] tabular-nums">{formatIST(item.createdAt)}</span>
                          </div>
                          <p className="text-[#142A43] whitespace-pre-wrap leading-relaxed">{item.body}</p>
                        </div>
                      );
                    }

                    if (item.kind === 'public') {
                      return (
                        <div
                          key={item.id}
                          className="sm:ml-6 rounded-xl border border-[#BCE6D3] bg-white p-3.5 sm:p-4 text-[13px] space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <strong className="text-[#0B4A99]">{item.author}</strong>
                              <span className="inline-flex items-center rounded-md border border-[#BCE6D3] bg-[#E9F8F1] px-2 py-0.5 text-[10px] font-semibold text-[#0E6E4A]">
                                {item.badge}
                              </span>
                            </div>
                            <span className="text-[#5C7089] tabular-nums">{formatIST(item.createdAt)}</span>
                          </div>
                          <p className="text-[#142A43] whitespace-pre-wrap leading-relaxed">{item.body}</p>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-[#C8DAEE] bg-white p-3.5 sm:p-4 text-[13px] space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <strong className="text-[#0B4A99]">{item.author}</strong>
                            <span className="inline-flex items-center rounded-md border border-[#C8DAEE] bg-[#F4F8FD] px-2 py-0.5 text-[10px] font-semibold text-[#0B4A99]">
                              {item.badge}
                            </span>
                          </div>
                          <span className="text-[#5C7089] tabular-nums">{formatIST(item.createdAt)}</span>
                        </div>
                        <p className="text-[#142A43] whitespace-pre-wrap leading-relaxed">{item.body}</p>
                      </div>
                    );
                  })}
                </div>

                {/* Unified Reply / Internal Note Composer Card (Page 8) */}
                <Card className="p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex rounded-full border border-[#C8DAEE] bg-[#F4F8FD] p-0.5 text-xs">
                      {!isClosed && (
                        <button
                          type="button"
                          onClick={() => setComposerMode('public')}
                          className={cn(
                            'px-4 py-1.5 rounded-full font-semibold transition-colors cursor-pointer',
                            composerMode === 'public'
                              ? 'bg-[#0B4A99] text-white'
                              : 'text-[#5C7089] hover:text-[#0B4A99]'
                          )}
                        >
                          Reply to customer
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setComposerMode('internal')}
                        className={cn(
                          'px-4 py-1.5 rounded-full font-semibold transition-colors cursor-pointer',
                          composerMode === 'internal' || isClosed
                            ? 'bg-[#0B4A99] text-white'
                            : 'text-[#5C7089] hover:text-[#0B4A99]'
                        )}
                      >
                        Internal note
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      {hasPerm('public_comment:add') && (
                        <button
                          type="button"
                          onClick={() => openContactModal('WHATSAPP')}
                          className="text-xs text-[#0E6E4A] font-semibold cursor-pointer hover:underline inline-flex items-center gap-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp / Email + PDF</span>
                        </button>
                      )}
                      {!isClosed && (
                        <label className="text-xs text-[#0B5ED7] font-semibold cursor-pointer hover:underline inline-flex items-center gap-1">
                          <Paperclip className="w-3.5 h-3.5" />
                          <span>Upload evidence</span>
                          <input
                            type="file"
                            multiple
                            accept=".jpg,.jpeg,.png,.pdf"
                            className="hidden"
                            onChange={(e) => {
                              const files = Array.from(e.target.files || []);
                              if (!files.length) return;
                              const fd = new FormData();
                              for (const f of files) fd.append('attachments', f);
                              runAction(async () => {
                                await apiFetch(`/api/staff/tickets/${ticket.id}/attachments`, {
                                  method: 'POST',
                                  body: fd,
                                  authMode: 'staff',
                                });
                              }, 'Evidence uploaded.');
                            }}
                          />
                        </label>
                      )}
                    </div>
                  </div>

                  {composerMode === 'public' && !isClosed ? (
                    <form
                      className="space-y-3"
                      onSubmit={(e) => {
                        e.preventDefault();
                        runAction(async () => {
                          await apiFetch(`/api/staff/tickets/${ticket.id}/comments`, {
                            method: 'POST',
                            body: JSON.stringify({ message: pubMsg, communicationType: pubType }),
                            authMode: 'staff',
                          });
                          setPubMsg('');
                        }, 'Public comment sent.');
                      }}
                    >
                      <Select value={pubType} onChange={(e) => setPubType(e.target.value as 'UPDATE' | 'INFO_REQUEST')}>
                        <option value="UPDATE">Public investigation update</option>
                        <option value="INFO_REQUEST">Information request (sets Awaiting customer &amp; emails)</option>
                      </Select>
                      <Textarea
                        required
                        rows={3}
                        value={pubMsg}
                        onChange={(e) => setPubMsg(e.target.value)}
                        placeholder="Write a reply. The customer is emailed when you send."
                      />
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-[#5C7089]">Visible to the customer</span>
                        <Button type="submit" variant="secondary" className="rounded-full px-6">
                          Send reply
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <form
                      className="space-y-3"
                      onSubmit={(e) => {
                        e.preventDefault();
                        runAction(async () => {
                          await apiFetch(`/api/staff/tickets/${ticket.id}/internal-notes`, {
                            method: 'POST',
                            body: JSON.stringify({ note: privNote, isEscalationNote: isEscNote }),
                            authMode: 'staff',
                          });
                          setPrivNote('');
                        }, 'Internal note saved.');
                      }}
                    >
                      <Textarea
                        required
                        rows={3}
                        value={privNote}
                        onChange={(e) => setPrivNote(e.target.value)}
                        placeholder="Private internal staff note. Never visible to customer."
                      />
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="flex items-center gap-1.5 text-xs text-[#142A43] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isEscNote}
                            onChange={(e) => setIsEscNote(e.target.checked)}
                            className="accent-[#D83A12]"
                          />
                          Escalation discussion (hidden from customer)
                        </label>
                        <Button type="submit" variant="secondary" className="rounded-full px-6">
                          Save internal note
                        </Button>
                      </div>
                    </form>
                  )}
                </Card>
              </div>
            )}

            {/* Tab: Investigation */}
            {tab === 'inv' && (
              <Card className="p-5 space-y-4">
                <h2 className="font-bold text-base text-[#0B4A99] font-display">Investigation &amp; follow-up log</h2>
                {!isClosed && (
                  <form
                    className="grid sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[#F4F8FD] border border-[#C8DAEE]"
                    onSubmit={(e) => {
                      e.preventDefault();
                      runAction(async () => {
                        await apiFetch(`/api/staff/tickets/${ticket.id}/investigations`, {
                          method: 'POST',
                          body: JSON.stringify({
                            investigationDate: invDate,
                            remarks: invRemarks,
                            contactedPerson: invContactPerson || undefined,
                            contactMethod: invContactMethod,
                            partnerReference: invPartnerRef || undefined,
                            actionTaken: invActionTaken,
                            nextFollowupDate: invNextFollowup ? new Date(invNextFollowup).toISOString() : null,
                          }),
                          authMode: 'staff',
                        });
                        setInvRemarks('');
                        setInvActionTaken('');
                        setInvNextFollowup('');
                      }, 'Investigation log recorded.');
                    }}
                  >
                    <div>
                      <label className="block text-xs font-semibold text-[#0B4A99] mb-1">Investigation date</label>
                      <Input type="date" required value={invDate} onChange={(e) => setInvDate(e.target.value)} />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0B4A99] mb-1">Contact method</label>
                      <Select value={invContactMethod} onChange={(e) => setInvContactMethod(e.target.value)}>
                        <option value="PHONE">Phone</option>
                        <option value="EMAIL">Email</option>
                        <option value="PORTAL">Partner portal</option>
                        <option value="IN_PERSON">In person</option>
                        <option value="OTHER">Other</option>
                      </Select>
                    </div>
                    <Input
                      value={invContactPerson}
                      onChange={(e) => setInvContactPerson(e.target.value)}
                      placeholder="Contacted person (branch/partner rep)"
                    />
                    <Input
                      value={invPartnerRef}
                      onChange={(e) => setInvPartnerRef(e.target.value)}
                      placeholder="Partner reference #"
                    />
                    <div className="sm:col-span-2">
                      <Textarea
                        required
                        rows={2}
                        value={invRemarks}
                        onChange={(e) => setInvRemarks(e.target.value)}
                        placeholder="Investigation remarks (what was checked)..."
                      />
                    </div>
                    <Input
                      required
                      value={invActionTaken}
                      onChange={(e) => setInvActionTaken(e.target.value)}
                      placeholder="Action taken"
                    />
                    <Input
                      type="datetime-local"
                      value={invNextFollowup}
                      onChange={(e) => setInvNextFollowup(e.target.value)}
                      title="Next follow-up date/time"
                    />
                    <div className="sm:col-span-2">
                      <Button type="submit" size="sm" variant="secondary" className="rounded-full">
                        Record investigation
                      </Button>
                    </div>
                  </form>
                )}

                <div className="space-y-3">
                  {data.investigations.length === 0 ? (
                    <div className="text-xs text-[#5C7089] py-4 text-center">No investigation entries logged yet.</div>
                  ) : (
                    data.investigations.map((inv) => (
                      <div key={inv.id} className="rounded-xl border border-[#C8DAEE] p-4 text-xs space-y-1.5">
                        <div className="flex justify-between text-[#5C7089]">
                          <strong className="text-[#0B4A99]">{inv.investigator_name}</strong>
                          <span className="font-mono tabular-nums">Date: {inv.investigation_date}</span>
                        </div>
                        <p className="text-[#142A43] leading-relaxed">{inv.remarks}</p>
                        <div className="text-[#5C7089]">
                          <strong className="text-[#0B4A99]">Action taken:</strong> {inv.action_taken}
                          {inv.contacted_person && ` · Contacted: ${inv.contacted_person} (${inv.contact_method})`}
                        </div>
                        {inv.next_followup_date && (
                          <div className="pt-2 border-t border-[#E3EAF2]">
                            {inv.followup_completed_at ? (
                              <span className="text-[#0E6E4A] font-semibold">
                                Follow-up completed by {inv.completed_by_name}: {inv.followup_outcome}
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-2 items-center">
                                <span className="text-[#B93815] font-semibold font-mono tabular-nums">
                                  Follow-up due: {formatIST(inv.next_followup_date)}
                                </span>
                                <Input
                                  className="max-w-xs min-h-[34px] py-1 text-xs"
                                  placeholder="Recorded outcome..."
                                  value={followupOutcomes[inv.id] || ''}
                                  onChange={(e) =>
                                    setFollowupOutcomes({ ...followupOutcomes, [inv.id]: e.target.value })
                                  }
                                />
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    runAction(async () => {
                                      await apiFetch(`/api/staff/investigations/${inv.id}/complete-followup`, {
                                        method: 'POST',
                                        body: JSON.stringify({ outcome: followupOutcomes[inv.id] || '' }),
                                        authMode: 'staff',
                                      });
                                    }, 'Follow-up marked complete.')
                                  }
                                >
                                  Mark complete
                                </Button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </Card>
            )}

            {/* Tab: Partner follow-up */}
            {tab === 'partner' && (
              <Card className="p-5 space-y-4">
                <h2 className="font-bold text-base text-[#0B4A99] font-display">Courier partner investigation</h2>
                {!isClosed && (
                  <form
                    className="grid sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[#F4F8FD] border border-[#C8DAEE]"
                    onSubmit={(e) => {
                      e.preventDefault();
                      runAction(async () => {
                        await apiFetch(`/api/staff/tickets/${ticket.id}/partner-followups`, {
                          method: 'POST',
                          body: JSON.stringify({
                            partnerName: pfPartner,
                            partnerComplaintNumber: pfComplaintNo || undefined,
                            contactPerson: pfContactPerson || undefined,
                            contactDetails: pfContactDetails || undefined,
                            dateReported: pfDateReported,
                            partnerResponse: pfResponse || undefined,
                            partnerStatus: pfStatus,
                          }),
                          authMode: 'staff',
                        });
                        setPfComplaintNo('');
                        setPfResponse('');
                      }, 'Partner follow-up added.');
                    }}
                  >
                    <Select value={pfPartner} onChange={(e) => setPfPartner(e.target.value)}>
                      {(dir?.partners || [{ id: '1', name: 'Blue Dart' }]).map((p) => (
                        <option key={p.id} value={p.name}>
                          {p.name}
                        </option>
                      ))}
                    </Select>
                    <Input
                      value={pfComplaintNo}
                      onChange={(e) => setPfComplaintNo(e.target.value)}
                      placeholder="Partner complaint / docket #"
                    />
                    <Input
                      value={pfContactPerson}
                      onChange={(e) => setPfContactPerson(e.target.value)}
                      placeholder="Partner contact person"
                    />
                    <Input
                      value={pfContactDetails}
                      onChange={(e) => setPfContactDetails(e.target.value)}
                      placeholder="Partner phone / email"
                    />
                    <Input type="date" value={pfDateReported} onChange={(e) => setPfDateReported(e.target.value)} />
                    <Select
                      value={pfStatus}
                      onChange={(e) => setPfStatus(e.target.value as 'PENDING' | 'RESPONDED' | 'RESOLVED')}
                    >
                      <option value="PENDING">Pending</option>
                      <option value="RESPONDED">Responded</option>
                      <option value="RESOLVED">Resolved</option>
                    </Select>
                    <div className="sm:col-span-2">
                      <Textarea
                        rows={2}
                        value={pfResponse}
                        onChange={(e) => setPfResponse(e.target.value)}
                        placeholder="Partner response summary..."
                      />
                    </div>
                    <div>
                      <Button type="submit" size="sm" variant="secondary" className="rounded-full">
                        Add partner record
                      </Button>
                    </div>
                  </form>
                )}

                <div className="space-y-2.5">
                  {data.partnerFollowups.length === 0 ? (
                    <div className="text-xs text-[#5C7089] py-4 text-center">No partner follow-ups logged yet.</div>
                  ) : (
                    data.partnerFollowups.map((pf) => (
                      <div key={pf.id} className="rounded-xl border border-[#C8DAEE] p-4 text-xs flex justify-between gap-3">
                        <div className="space-y-1">
                          <div className="font-bold text-[#0B4A99]">
                            {pf.partner_name} {pf.partner_complaint_number ? `(${pf.partner_complaint_number})` : ''}
                          </div>
                          <div className="text-[#5C7089] font-mono tabular-nums">
                            Reported: {pf.date_reported} &middot; Status: {pf.partner_status}
                          </div>
                          {pf.partner_response && <div className="text-[#142A43]">{pf.partner_response}</div>}
                        </div>
                        {pf.partner_status !== 'RESOLVED' && !isClosed && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              runAction(async () => {
                                await apiFetch(`/api/staff/partner-followups/${pf.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ partnerStatus: 'RESOLVED' }),
                                  authMode: 'staff',
                                });
                              }, 'Partner case marked resolved.')
                            }
                          >
                            Mark resolved
                          </Button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </Card>
            )}

            {/* Tab: Resolution */}
            {tab === 'resolve' && (
              <Card className="p-5 space-y-4">
                <h2 className="font-bold text-base text-[#0B4A99] font-display">Resolution &amp; closure</h2>
                {ticket.resolution_summary ? (
                  <div className="rounded-xl bg-[#E9F8F1] border border-[#BCE6D3] p-4 text-sm text-[#0E6E4A] space-y-1.5">
                    <div>
                      <strong>Category:</strong> {ticket.resolution_category}
                    </div>
                    <div>
                      <strong>Description:</strong> {ticket.resolution_summary}
                    </div>
                    <div>
                      <strong>Action taken:</strong> {ticket.resolution_action}
                    </div>
                    <div className="text-xs font-mono tabular-nums pt-1">
                      Resolved at: {formatIST(ticket.resolved_at)}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="rounded-full bg-white"
                        onClick={handleDownloadReferencePdf}
                      >
                        <Download className="w-3.5 h-3.5" /> Download {isClosed ? 'closure' : 'reference'} PDF
                      </Button>
                      {canDeleteResolved && (
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          className="rounded-full"
                          onClick={() => setConfirmDeleteOpen(true)}
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete resolved ticket
                        </Button>
                      )}
                    </div>
                  </div>
                ) : (
                  <form
                    className="space-y-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      runAction(async () => {
                        await apiFetch(`/api/staff/tickets/${ticket.id}/resolve`, {
                          method: 'POST',
                          body: JSON.stringify({
                            resolutionCategory: resCat,
                            resolutionDescription: resDesc,
                            actionTaken: resAction,
                          }),
                          authMode: 'staff',
                        });
                      }, 'Ticket resolved and customer notification queued.');
                    }}
                  >
                    <div>
                      <label className="block text-xs font-semibold text-[#0B4A99] mb-1">Resolution category *</label>
                      <Select value={resCat} onChange={(e) => setResCat(e.target.value)}>
                        {(dir?.resolutionCategories || ['Shipment delivered']).map((rc) => (
                          <option key={rc} value={rc}>
                            {rc}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0B4A99] mb-1">Resolution description *</label>
                      <Textarea
                        required
                        minLength={5}
                        rows={3}
                        value={resDesc}
                        onChange={(e) => setResDesc(e.target.value)}
                        placeholder="Final resolution summary shared with the customer..."
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0B4A99] mb-1">Action taken *</label>
                      <Input
                        required
                        minLength={3}
                        value={resAction}
                        onChange={(e) => setResAction(e.target.value)}
                        placeholder="Concrete steps taken to resolve"
                      />
                    </div>
                    <Button type="submit" variant="success" className="rounded-full">
                      Submit resolution &amp; notify customer
                    </Button>
                  </form>
                )}

                {data.feedback && (
                  <div className="pt-3 border-t border-[#E3EAF2] text-sm text-[#142A43]">
                    <strong>Customer feedback:</strong> Rating{' '}
                    <span className="font-mono tabular-nums font-bold">{data.feedback.rating}/5</span> &middot; Resolved
                    confirmed: {data.feedback.resolved_confirmed ? 'Yes' : 'No'}
                    {data.feedback.comments && <div className="text-[#5C7089] mt-1">&ldquo;{data.feedback.comments}&rdquo;</div>}
                  </div>
                )}
              </Card>
            )}

            {/* Tab: Audit trail (Status history, Email notifications, Attachments) */}
            {tab === 'history' && (
              <div className="space-y-4">
                <div className="grid md:grid-cols-2 gap-4">
                  <Card className="p-4 space-y-2.5">
                    <h3 className="font-bold text-sm text-[#0B4A99] font-display">Status &amp; assignment history</h3>
                    {data.statusHistory.map((sh) => (
                      <div key={sh.id} className="text-xs border-b border-[#E3EAF2] pb-2.5 last:border-b-0">
                        <span className="font-semibold text-[#0B4A99]">
                          {sh.from_status || 'START'} &rarr; {sh.to_status}
                        </span>{' '}
                        by {sh.changed_by_name}
                        <div className="text-[#5C7089] font-mono tabular-nums mt-0.5">{formatIST(sh.created_at)}</div>
                        {sh.reason && <div className="text-[#142A43] mt-0.5">Reason: {sh.reason}</div>}
                      </div>
                    ))}
                  </Card>

                  <Card className="p-4 space-y-2.5">
                    <h3 className="font-bold text-sm text-[#0B4A99] font-display">Email notifications</h3>
                    {data.notifications.map((n) => (
                      <div key={n.id} className="text-xs border-b border-[#E3EAF2] pb-2.5 last:border-b-0">
                        <div className="font-semibold text-[#0B4A99]">
                          {n.event_type} &rarr; {n.recipient_email}
                        </div>
                        <div className="text-[#5C7089] tabular-nums">
                          Status: {n.status} (Attempts: {n.attempt_count})
                        </div>
                        <div className="text-[#5C7089] font-mono tabular-nums mt-0.5">{formatIST(n.created_at)}</div>
                      </div>
                    ))}
                  </Card>
                </div>

                {data.attachments.length > 0 && (
                  <Card className="p-4 space-y-2.5">
                    <h3 className="font-bold text-sm text-[#0B4A99] font-display">All attachments</h3>
                    <div className="flex flex-wrap gap-2">
                      {data.attachments.map((att) => (
                        <a
                          key={att.id}
                          href={`${API_BASE}${att.downloadUrl}`}
                          target="_blank"
                          rel="noreferrer"
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors',
                            att.is_private
                              ? 'bg-[#FEF6E6] border-[#F4DDA9] text-[#9A630C]'
                              : 'bg-[#F4F8FD] border-[#C8DAEE] text-[#0B4A99] hover:border-[#0B5ED7]'
                          )}
                        >
                          <Paperclip className="w-3 h-3" />
                          {att.original_filename}
                          {att.is_private && ' (Private)'}
                        </a>
                      ))}
                    </div>
                  </Card>
                )}
              </div>
            )}
          </div>

          {/* Right 4 Columns: Compact Summary Cards + Window Triggers (Zero Scroll) */}
          <aside className="lg:col-span-4 space-y-3 min-w-0">
            {/* 1. Compact SLA Card */}
            <div className="rounded-xl bg-[#0B4A99] text-white p-3.5 space-y-1.5 shadow-[0_8px_20px_rgba(11,74,153,0.16)]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-sky-200">
                  SLA &middot; FIRST RESPONSE
                </span>
                <span className="font-display font-extrabold text-base leading-none">
                  {ticket.sla_breached ? 'Breached' : ticket.first_response_at ? 'Met' : 'Pending'}
                </span>
              </div>
              <div className="text-[11.5px] text-sky-100 tabular-nums">
                {ticket.first_response_at
                  ? `First response: ${formatIST(ticket.first_response_at)}`
                  : `Due by: ${formatIST(ticket.due_at)}`}
              </div>
              <div className="border-t border-white/20 pt-1.5 flex items-center justify-between gap-2 text-[11px] text-sky-200 tabular-nums">
                <span>Due: {formatIST(ticket.due_at)}</span>
                <span>
                  Age {Math.floor(ticket.totalAgeMinutes / 60)}h {ticket.totalAgeMinutes % 60}m
                </span>
              </div>
            </div>

            {/* 2. Compact Handling Summary Card -> Opens Handling Window */}
            <Card className="p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-sm text-[#0B4A99]">Handling</h2>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setModalError(null);
                    setHandlingOpen(true);
                  }}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Open Handling
                </Button>
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                <div>
                  <dt className="text-[10.5px] text-[#5C7089]">Assignee</dt>
                  <dd className="font-semibold text-[#0B4A99] truncate">{ticket.assignee_name || 'Unassigned'}</dd>
                </div>
                <div>
                  <dt className="text-[10.5px] text-[#5C7089]">Branch / Dept</dt>
                  <dd className="font-medium text-[#142A43] truncate">
                    {[ticket.branch_name, ticket.department_name].filter(Boolean).join(' · ') || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10.5px] text-[#5C7089]">Priority</dt>
                  <dd className="font-semibold text-[#142A43]">{ticket.priority}</dd>
                </div>
                <div>
                  <dt className="text-[10.5px] text-[#5C7089]">Status</dt>
                  <dd className="font-semibold text-[#142A43]">{ticket.status.replaceAll('_', ' ')}</dd>
                </div>
              </dl>
            </Card>

            {/* 3. Compact Customer Summary Card -> Opens Customer & Files Window */}
            <Card className="p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-sm text-[#0B4A99]">Customer</h2>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setModalError(null);
                    setCustomerOpen(true);
                  }}
                >
                  <User className="w-3.5 h-3.5" />
                  Customer &amp; Files
                </Button>
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                <div className="col-span-2 flex items-center justify-between gap-2">
                  <dt className="text-[#5C7089]">Name</dt>
                  <dd className="font-semibold text-[#0B4A99] truncate">{ticket.customer_name}</dd>
                </div>
                <div className="col-span-2 flex items-center justify-between gap-2">
                  <dt className="text-[#5C7089]">Phone</dt>
                  <dd className="font-mono text-[#0B4A99] tabular-nums">{ticket.customer_phone}</dd>
                </div>
                <div className="col-span-2 flex items-center justify-between gap-2">
                  <dt className="text-[#5C7089]">Tracking</dt>
                  <dd className="font-mono font-semibold text-[#0B4A99] tabular-nums truncate">
                    {ticket.tracking_number || 'None'}
                  </dd>
                </div>
              </dl>

              {hasPerm('public_comment:add') && (
                <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-[#E3EAF2]">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="border-[#BCE6D3] text-[#0E6E4A] hover:bg-[#E9F8F1] hover:border-[#159B69]"
                    onClick={() => openContactModal('WHATSAPP')}
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => openContactModal('EMAIL')}
                  >
                    <Mail className="w-3.5 h-3.5" /> Email
                  </Button>
                </div>
              )}
            </Card>
          </aside>
        </div>
      </div>

      {/* Handling Modal Window */}
      {handlingOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#072E66]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="handling-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHandlingOpen(false);
          }}
        >
          <Card className="w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E3EAF2] pb-3">
              <div>
                <h2 id="handling-modal-title" className="font-display font-bold text-base text-[#0B4A99]">
                  Ticket Handling &middot; {ticket.ticket_number}
                </h2>
                <p className="text-xs text-[#5C7089] mt-0.5">
                  Assign employee, branch, department, priority, and workflow status.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHandlingOpen(false)}
                className="rounded-lg p-1.5 text-[#5C7089] hover:bg-[#EAF3FC] hover:text-[#0B4A99] cursor-pointer"
                aria-label="Close handling window"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <div className="rounded-lg border border-[#F4C4B2] bg-[#FEF1EC] p-2.5 text-xs text-[#9E1724]">
                {modalError}
              </div>
            )}

            {hasPerm('ticket:assign') && !isClosed && (
              <div className="space-y-2.5">
                <div className="text-xs font-bold text-[#0B4A99]">Assignment</div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#5C7089] mb-1">Assignee</label>
                  <Select value={assignTo} onChange={(e) => setAssignTo(e.target.value)}>
                    <option value="">Select employee...</option>
                    {dir?.employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.full_name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5C7089] mb-1">Branch</label>
                    <Select value={assignBranch} onChange={(e) => setAssignBranch(e.target.value)}>
                      <option value="">Branch...</option>
                      {dir?.branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#5C7089] mb-1">Department</label>
                    <Select value={assignDept} onChange={(e) => setAssignDept(e.target.value)}>
                      <option value="">Dept...</option>
                      {dir?.departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
                <Input
                  value={assignRemarks}
                  onChange={(e) => setAssignRemarks(e.target.value)}
                  placeholder="Assignment remarks (optional)"
                />
                <Button
                  className="w-full"
                  size="sm"
                  disabled={!assignTo}
                  onClick={() =>
                    runAction(
                      async () => {
                        await apiFetch(`/api/staff/tickets/${ticket.id}/assign`, {
                          method: 'POST',
                          body: JSON.stringify({
                            assignedTo: assignTo,
                            branchId: assignBranch || null,
                            departmentId: assignDept || null,
                            remarks: assignRemarks || undefined,
                          }),
                          authMode: 'staff',
                        });
                        setAssignRemarks('');
                      },
                      'Ticket assigned and employee notified.',
                      true
                    )
                  }
                >
                  Assign / Reassign
                </Button>
              </div>
            )}

            {hasPerm('ticket:priority_update') && !isClosed && (
              <div className="pt-3 border-t border-[#E3EAF2] space-y-2">
                <label className="block text-xs font-bold text-[#0B4A99]">Priority</label>
                <div className="flex gap-2">
                  <Select value={newPriority} onChange={(e) => setNewPriority(e.target.value)}>
                    {TICKET_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </Select>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      runAction(
                        async () => {
                          await apiFetch(`/api/staff/tickets/${ticket.id}/priority`, {
                            method: 'PATCH',
                            body: JSON.stringify({ priority: newPriority }),
                            authMode: 'staff',
                          });
                        },
                        `Priority updated to ${newPriority} and SLA recalculated.`,
                        true
                      )
                    }
                  >
                    Save
                  </Button>
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-[#E3EAF2] space-y-2">
              <label className="block text-xs font-bold text-[#0B4A99]">Status</label>
              <Select value={newStatus} onChange={(e) => setNewStatus(e.target.value)}>
                {TICKET_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s.replaceAll('_', ' ')}
                  </option>
                ))}
              </Select>
              <Input
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                placeholder="Reason (required to reopen closed)"
              />
              <Button
                className="w-full"
                size="sm"
                variant="outline"
                onClick={() =>
                  runAction(
                    async () => {
                      await apiFetch(`/api/staff/tickets/${ticket.id}/status`, {
                        method: 'PATCH',
                        body: JSON.stringify({ status: newStatus, reason: statusReason || undefined }),
                        authMode: 'staff',
                      });
                      setStatusReason('');
                    },
                    `Status updated to ${newStatus}.`,
                    true
                  )
                }
              >
                Update status
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Customer Details, Outreach & Attachments Modal Window */}
      {customerOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#072E66]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCustomerOpen(false);
          }}
        >
          <Card className="w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E3EAF2] pb-3">
              <div>
                <h2 id="customer-modal-title" className="font-display font-bold text-base text-[#0B4A99]">
                  Customer Details &amp; Attachments
                </h2>
                <p className="text-xs text-[#5C7089] mt-0.5">
                  Ticket {ticket.ticket_number} &middot; {ticket.category_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomerOpen(false)}
                className="rounded-lg p-1.5 text-[#5C7089] hover:bg-[#EAF3FC] hover:text-[#0B4A99] cursor-pointer"
                aria-label="Close customer window"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <dl className="space-y-2 text-xs rounded-xl border border-[#E3EAF2] bg-[#F4F8FD]/60 p-3.5">
              <div className="flex justify-between gap-3">
                <dt className="text-[#5C7089]">Name</dt>
                <dd className="font-semibold text-[#0B4A99] text-right">{ticket.customer_name}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#5C7089]">Phone</dt>
                <dd className="font-mono text-[#0B4A99] text-right tabular-nums">{ticket.customer_phone}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#5C7089]">Email</dt>
                <dd className="text-[#0B4A99] text-right break-all">{ticket.customer_email}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#5C7089]">Tracking</dt>
                <dd className="font-mono font-semibold text-[#0B4A99] text-right tabular-nums">
                  {ticket.tracking_number || 'None'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#5C7089]">Category</dt>
                <dd className="text-[#142A43] text-right">
                  {ticket.category_name}
                  {ticket.subcategory_name ? ` / ${ticket.subcategory_name}` : ''}
                </dd>
              </div>
            </dl>

            {hasPerm('public_comment:add') && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#0B4A99]">Direct customer outreach</div>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="border-[#BCE6D3] text-[#0E6E4A] hover:bg-[#E9F8F1] hover:border-[#159B69]"
                    onClick={() => {
                      setCustomerOpen(false);
                      openContactModal('WHATSAPP');
                    }}
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setCustomerOpen(false);
                      openContactModal('EMAIL');
                    }}
                  >
                    <Mail className="w-3.5 h-3.5" /> Email
                  </Button>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="w-full text-[#0B4A99] border border-[#E3EAF2]"
                  onClick={handleDownloadReferencePdf}
                >
                  <FileText className="w-3.5 h-3.5" /> Download Reference PDF
                </Button>
              </div>
            )}

            <div className="pt-2 border-t border-[#E3EAF2] space-y-2">
              <div className="text-xs font-bold text-[#0B4A99]">
                Attachments ({data.attachments.length})
              </div>
              {data.attachments.length === 0 ? (
                <div className="text-xs text-[#5C7089]">No files attached to this ticket.</div>
              ) : (
                <div className="space-y-1.5">
                  {data.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={`${API_BASE}${att.downloadUrl}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 rounded-lg border border-[#C8DAEE] bg-[#F4F8FD] px-3 py-2 text-xs font-medium text-[#0B5ED7] hover:bg-[#EAF3FC]"
                    >
                      <Paperclip className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{att.original_filename}</span>
                      {att.is_private && (
                        <span className="ml-auto text-[10px] font-semibold text-[#9A630C] shrink-0">Private</span>
                      )}
                    </a>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      {contactOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#072E66]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="direct-contact-title"
        >
          <Card className="w-full max-w-xl max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="direct-contact-title" className="font-display font-bold text-lg text-[#0B4A99]">
                  Send update &amp; reference PDF to customer
                </h2>
                <p className="text-xs text-[#5C7089] mt-0.5">
                  {ticket.customer_name} &middot;{' '}
                  <span className="font-mono tabular-nums">{ticket.customer_phone}</span> &middot;{' '}
                  {ticket.customer_email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setContactOpen(false)}
                className="rounded-lg p-1.5 text-[#5C7089] hover:bg-[#EAF3FC] hover:text-[#0B4A99] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="inline-flex rounded-full border border-[#C8DAEE] bg-[#F4F8FD] p-0.5 text-xs">
              {(
                [
                  { id: 'WHATSAPP', label: 'WhatsApp', icon: MessageCircle },
                  { id: 'EMAIL', label: 'Email', icon: Mail },
                  { id: 'BOTH', label: 'Both', icon: Send },
                ] as const
              ).map(({ id: ch, label, icon: Icon }) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => {
                    setContactChannel(ch);
                    setContactError(null);
                  }}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full font-semibold transition-colors cursor-pointer',
                    contactChannel === ch
                      ? 'bg-[#0B4A99] text-white'
                      : 'text-[#5C7089] hover:text-[#0B4A99]'
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {contactError && (
              <div className="rounded-xl border border-[#F4C4B2] bg-[#FEF1EC] p-3 text-xs text-[#9E1724]">
                {contactError}
              </div>
            )}

            <form className="space-y-3" onSubmit={handleSendDirectContact}>
              {(contactChannel === 'EMAIL' || contactChannel === 'BOTH') && (
                <div>
                  <label className="block text-xs font-semibold text-[#0B4A99] mb-1">Email subject</label>
                  <Input
                    required
                    minLength={2}
                    maxLength={200}
                    value={contactSubject}
                    onChange={(e) => setContactSubject(e.target.value)}
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0B4A99] mb-1">
                  Message to {ticket.customer_name}
                </label>
                <Textarea
                  required
                  minLength={2}
                  rows={6}
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  placeholder="Write your message for the customer..."
                />
              </div>

              <div className="space-y-2 rounded-xl bg-[#F4F8FD] border border-[#C8DAEE] p-3 text-xs">
                <label className="flex items-center gap-2 font-medium text-[#142A43] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contactIncludePdf}
                    onChange={(e) => setContactIncludePdf(e.target.checked)}
                    className="accent-[#0B4A99]"
                  />
                  <span>
                    Include {ticket.ticket_number}-{isClosed ? 'closure' : 'reference'}-summary.pdf (attached to email &amp; linked in WhatsApp)
                  </span>
                </label>
                <label className="flex items-center gap-2 font-medium text-[#142A43] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contactRecordConv}
                    onChange={(e) => setContactRecordConv(e.target.checked)}
                    className="accent-[#0B4A99]"
                  />
                  <span>Also record this update in the ticket conversation timeline</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleDownloadReferencePdf}
                  >
                    <Download className="w-3.5 h-3.5" /> Download PDF
                  </Button>
                  {(contactChannel === 'EMAIL' || contactChannel === 'BOTH') && (
                    <a
                      href={`mailto:${encodeURIComponent(ticket.customer_email)}?subject=${encodeURIComponent(
                        contactSubject
                      )}&body=${encodeURIComponent(contactMessage)}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B5ED7] hover:underline px-2 py-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Open Mail App
                    </a>
                  )}
                </div>

                <Button type="submit" variant="primary" disabled={contactSending} className="rounded-full px-5">
                  <Send className="w-3.5 h-3.5" />
                  {contactSending
                    ? 'Sending...'
                    : contactChannel === 'EMAIL'
                      ? 'Send Email'
                      : contactChannel === 'WHATSAPP'
                        ? 'Prepare & Send WhatsApp'
                        : 'Send Email & WhatsApp'}
                </Button>
              </div>
            </form>

            {contactResult && (
              <div className="rounded-xl border border-[#BCE6D3] bg-[#E9F8F1] p-4 space-y-3 text-xs text-[#0E6E4A]">
                {contactResult.email && (
                  <div className="font-semibold">
                    Email queued to {contactResult.email.recipient}
                    {contactResult.email.pdfAttached ? ` with ${contactResult.pdfFilename || 'Reference PDF'} attached.` : '.'}
                  </div>
                )}

                {contactResult.whatsapp && (
                  <div className="space-y-2.5">
                    <div className="font-semibold">
                      {contactResult.whatsapp.sent && contactResult.whatsapp.provider !== 'dev-sink'
                        ? `WhatsApp message sent to ${ticket.customer_phone}.`
                        : `WhatsApp message prepared for ${ticket.customer_phone} — click below to open WhatsApp directly with your message & PDF link.`}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={contactResult.whatsapp.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#159B69] text-white px-4 py-2 font-semibold hover:bg-[#117E55] transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Open WhatsApp Chat
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          const txt = contactResult.whatsapp?.pdfUrl
                            ? `${contactMessage}\n\nTicket Reference PDF (${contactResult.pdfFilename || 'summary.pdf'}): ${contactResult.whatsapp.pdfUrl}`
                            : contactMessage;
                          navigator.clipboard?.writeText(txt).then(() => {
                            setCopiedWa(true);
                            setTimeout(() => setCopiedWa(false), 2000);
                          });
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#BCE6D3] bg-white text-[#0E6E4A] px-3.5 py-2 font-semibold hover:bg-[#F4FBF7] cursor-pointer"
                      >
                        {copiedWa ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedWa ? 'Copied' : 'Copy text + link'}
                      </button>
                      {contactResult.whatsapp.pdfUrl && (
                        <a
                          href={contactResult.whatsapp.pdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#C8DAEE] bg-white text-[#0B4A99] px-3.5 py-2 font-semibold hover:bg-[#F4F8FD]"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Preview PDF link
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      )}
    </StaffLayout>
  );
}
