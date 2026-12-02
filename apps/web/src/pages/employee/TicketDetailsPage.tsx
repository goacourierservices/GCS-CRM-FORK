import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  MessageSquare,
  Paperclip,
  Truck,
  UserCheck,
} from 'lucide-react';
import { TICKET_PRIORITIES, TICKET_STATUSES } from '@gcs/shared';
import { StaffLayout } from '../../components/Layout';
import { Button, Card, Input, PriorityBadge, Select, StatusBadge, Textarea } from '../../components/ui';
import { apiFetch, API_BASE, formatIST } from '../../lib/api';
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
  const { hasPerm } = useAuth();
  const [data, setData] = useState<TicketDetailPayload | null>(null);
  const [dir, setDir] = useState<Directory | null>(null);
  const [tab, setTab] = useState<'comm' | 'inv' | 'partner' | 'resolve' | 'history'>('comm');
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Controls
  const [assignTo, setAssignTo] = useState('');
  const [assignBranch, setAssignBranch] = useState('');
  const [assignDept, setAssignDept] = useState('');
  const [assignRemarks, setAssignRemarks] = useState('');
  const [newStatus, setNewStatus] = useState('');
  const [statusReason, setStatusReason] = useState('');
  const [newPriority, setNewPriority] = useState('');

  // Communication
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

  const load = async () => {
    if (!id) return;
    const [detail, directory] = await Promise.all([
      apiFetch<TicketDetailPayload>(`/api/staff/tickets/${id}`, { authMode: 'staff' }),
      apiFetch<Directory>('/api/staff/directory', { authMode: 'staff' }),
    ]);
    setData(detail);
    setDir(directory);
    setAssignTo(detail.ticket.assigned_to || '');
    setAssignBranch(detail.ticket.branch_id || '');
    setAssignDept(detail.ticket.department_id || '');
    setNewStatus(detail.ticket.status);
    setNewPriority(detail.ticket.priority);
    if (directory.partners.length && !pfPartner) setPfPartner(directory.partners[0].name);
  };

  useEffect(() => {
    load().catch((e) => setBanner({ type: 'err', text: e instanceof Error ? e.message : 'Failed to load ticket.' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const runAction = async (fn: () => Promise<void>, successText: string) => {
    setBanner(null);
    try {
      await fn();
      setBanner({ type: 'ok', text: successText });
      await load();
    } catch (e) {
      setBanner({ type: 'err', text: e instanceof Error ? e.message : 'Action failed.' });
    }
  };

  if (!data) {
    return (
      <StaffLayout>
        <div className="p-10 text-center text-sm text-[#65758A]">
          {banner?.type === 'err' ? banner.text : 'Loading ticket workspace...'}
        </div>
      </StaffLayout>
    );
  }

  const { ticket } = data;
  const isClosed = ticket.status === 'CLOSED';

  return (
    <StaffLayout>
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <Link
              to="/staff/tickets"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#65758A] hover:text-[#102C49] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Ticket Queue
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-lg font-bold text-[#102C49] tabular-nums">
                {ticket.ticket_number}
              </span>
              <StatusBadge status={ticket.status} />
              <PriorityBadge priority={ticket.priority} />
              {ticket.sla_breached && (
                <span className="inline-flex items-center gap-1 rounded-md border border-[#F6C4CC] bg-[#C8202F] px-2 py-0.5 text-[11px] font-semibold text-white">
                  <AlertTriangle className="w-3 h-3" /> SLA BREACHED
                </span>
              )}
            </div>
            <h1 className="text-xl font-bold text-[#102C49] font-display tracking-tight">{ticket.subject}</h1>
          </div>

          <div className="rounded-xl border border-[#E3EAF2] bg-white px-4 py-2.5 text-xs text-[#65758A] space-y-1 shrink-0 tabular-nums">
            <div>
              SLA Due: <strong className="text-[#102C49] font-mono">{formatIST(ticket.due_at)}</strong>
            </div>
            <div>
              Total Age:{' '}
              <strong className="text-[#102C49] font-mono">
                {Math.floor(ticket.totalAgeMinutes / 60)}h {ticket.totalAgeMinutes % 60}m
              </strong>{' '}
              &middot; Waiting:{' '}
              <strong className="text-[#102C49] font-mono">
                {Math.floor(ticket.totalWaitingMinutes / 60)}h {ticket.totalWaitingMinutes % 60}m
              </strong>
            </div>
          </div>
        </div>

        {banner && (
          <div
            className={`rounded-lg border p-3 text-sm ${
              banner.type === 'ok'
                ? 'bg-[#E9F8F1] border-[#BCE6D3] text-[#0E6E4A]'
                : 'bg-[#FDECEF] border-[#F6C4CC] text-[#9E1724]'
            }`}
          >
            {banner.text}
          </div>
        )}

        <div className="grid lg:grid-cols-3 gap-5">
          {/* Left 2 columns: Complaint Details + Operational Tabs */}
          <div className="lg:col-span-2 space-y-5">
            <Card className="p-5 space-y-4">
              <div className="grid sm:grid-cols-3 gap-4 text-xs border-b border-[#E3EAF2] pb-4">
                <div className="space-y-0.5">
                  <span className="text-[#65758A] font-medium block">Customer</span>
                  <strong className="text-sm text-[#102C49]">{ticket.customer_name}</strong>
                  <div className="text-[#65758A] font-mono tabular-nums">{ticket.customer_phone}</div>
                  <div className="text-[#65758A] truncate">{ticket.customer_email}</div>
                </div>
                <div className="space-y-0.5">
                  <span className="text-[#65758A] font-medium block">Category &amp; Tracking</span>
                  <strong className="text-[#102C49]">{ticket.category_name}</strong>
                  {ticket.subcategory_name && <div className="text-[#65758A]">{ticket.subcategory_name}</div>}
                  <div className="font-mono text-[#142A43] mt-1 tabular-nums">
                    Ref: {ticket.tracking_number || 'None'}
                  </div>
                </div>
                <div className="space-y-0.5">
                  <span className="text-[#65758A] font-medium block">Routing</span>
                  <div>
                    Branch: <strong className="text-[#102C49]">{ticket.branch_name || 'Unassigned'}</strong>
                  </div>
                  <div>
                    Dept: <strong className="text-[#102C49]">{ticket.department_name || 'Unassigned'}</strong>
                  </div>
                  <div>
                    Assignee: <strong className="text-[#102C49]">{ticket.assignee_name || 'Unassigned'}</strong>
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-[#65758A] mb-1.5">Complaint Description</div>
                <p className="text-sm text-[#142A43] whitespace-pre-wrap leading-relaxed">{ticket.description}</p>
              </div>

              <div className="pt-3 border-t border-[#E3EAF2] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  {data.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={`${API_BASE}${att.downloadUrl}`}
                      target="_blank"
                      rel="noreferrer"
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                        att.is_private
                          ? 'bg-[#FEF6E6] border-[#F4DDA9] text-[#9A630C] hover:bg-[#FDEEC9]'
                          : 'bg-[#F5F8FC] border-[#E3EAF2] text-[#102C49] hover:border-[#1675D1]'
                      }`}
                    >
                      <Paperclip className="w-3 h-3" />
                      {att.original_filename}
                      {att.is_private && ' (Private)'}
                    </a>
                  ))}
                </div>
                {!isClosed && (
                  <label className="text-xs text-[#1675D1] font-semibold cursor-pointer hover:text-[#102C49] hover:underline">
                    + Upload Staff Evidence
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
            </Card>

            {/* Segmented Tab Bar */}
            <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-xl border border-[#E3EAF2]">
              {[
                { id: 'comm', label: 'Comments & Internal Notes', icon: MessageSquare },
                { id: 'inv', label: 'Investigation & Follow-up', icon: ClipboardCheck },
                { id: 'partner', label: 'Courier Partner', icon: Truck },
                { id: 'resolve', label: 'Resolution & Feedback', icon: CheckCircle2 },
                { id: 'history', label: 'History & Emails', icon: UserCheck },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id as typeof tab)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      tab === t.id
                        ? 'bg-[#102C49] text-white'
                        : 'text-[#65758A] hover:bg-[#F5F8FC] hover:text-[#102C49]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Tab: Comments & Internal Notes */}
            {tab === 'comm' && (
              <div className="grid md:grid-cols-2 gap-4">
                <Card className="p-4 space-y-3">
                  <div className="font-bold text-sm text-[#102C49] font-display">
                    Public Comments (Customer Visible)
                  </div>
                  <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                    {data.comments.length === 0 ? (
                      <div className="text-xs text-[#65758A] py-4 text-center">No public comments yet.</div>
                    ) : (
                      data.comments.map((cm) => (
                        <div key={cm.id} className="rounded-lg border border-[#E3EAF2] bg-[#F5F8FC] p-3 text-xs">
                          <div className="flex justify-between gap-2 text-[#65758A] mb-1">
                            <strong className="text-[#102C49]">{cm.sender_name}</strong>
                            <span className="font-mono tabular-nums">{formatIST(cm.created_at)}</span>
                          </div>
                          <p className="text-[#142A43] whitespace-pre-wrap leading-relaxed">{cm.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                  {!isClosed && (
                    <form
                      className="space-y-2.5 pt-3 border-t border-[#E3EAF2]"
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
                        <option value="UPDATE">Public Investigation Update</option>
                        <option value="INFO_REQUEST">Information Request (Sets Awaiting Customer + Emails)</option>
                      </Select>
                      <Textarea
                        required
                        rows={2}
                        value={pubMsg}
                        onChange={(e) => setPubMsg(e.target.value)}
                        placeholder="Message visible to customer..."
                      />
                      <Button type="submit" size="sm">
                        Send Public Comment
                      </Button>
                    </form>
                  )}
                </Card>

                <Card className="p-4 space-y-3 border-[#F4DDA9] bg-[#FEF6E6]/35">
                  <div className="font-bold text-sm text-[#9A630C] font-display flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    Internal Staff Notes (Never Visible to Customer)
                  </div>
                  <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                    {data.internalNotes.length === 0 ? (
                      <div className="text-xs text-[#65758A] py-4 text-center">No internal staff notes yet.</div>
                    ) : (
                      data.internalNotes.map((n) => (
                        <div key={n.id} className="rounded-lg border border-[#F4DDA9] bg-white p-3 text-xs">
                          <div className="flex justify-between gap-2 text-[#65758A] mb-1">
                            <strong className="text-[#9A630C]">{n.author_name}</strong>
                            <span className="font-mono tabular-nums">{formatIST(n.created_at)}</span>
                          </div>
                          <p className="text-[#142A43] whitespace-pre-wrap leading-relaxed">{n.note}</p>
                        </div>
                      ))
                    )}
                  </div>
                  <form
                    className="space-y-2.5 pt-3 border-t border-[#F4DDA9]"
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
                      rows={2}
                      value={privNote}
                      onChange={(e) => setPrivNote(e.target.value)}
                      placeholder="Private staff investigation note..."
                    />
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-1.5 text-xs text-[#142A43] cursor-pointer">
                        <input type="checkbox" checked={isEscNote} onChange={(e) => setIsEscNote(e.target.checked)} />
                        Escalation discussion
                      </label>
                      <Button type="submit" size="sm" variant="outline">
                        Add Internal Note
                      </Button>
                    </div>
                  </form>
                </Card>
              </div>
            )}

            {/* Tab: Investigation & Follow-ups */}
            {tab === 'inv' && (
              <Card className="p-5 space-y-4">
                <h2 className="font-bold text-sm text-[#102C49] font-display">Investigation &amp; Follow-up Log</h2>
                {!isClosed && (
                  <form
                    className="grid sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[#F5F8FC] border border-[#E3EAF2]"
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
                      <label className="block text-xs font-semibold text-[#102C49] mb-1">Investigation Date</label>
                      <Input type="date" required value={invDate} onChange={(e) => setInvDate(e.target.value)} />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#102C49] mb-1">Contact Method</label>
                      <Select value={invContactMethod} onChange={(e) => setInvContactMethod(e.target.value)}>
                        <option value="PHONE">Phone</option>
                        <option value="EMAIL">Email</option>
                        <option value="PORTAL">Partner Portal</option>
                        <option value="IN_PERSON">In Person</option>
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
                    <div>
                      <Input
                        type="datetime-local"
                        value={invNextFollowup}
                        onChange={(e) => setInvNextFollowup(e.target.value)}
                        title="Next follow-up date/time"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Button type="submit" size="sm">
                        Record Investigation
                      </Button>
                    </div>
                  </form>
                )}

                <div className="space-y-3">
                  {data.investigations.length === 0 ? (
                    <div className="text-xs text-[#65758A] py-4 text-center">No investigation entries logged yet.</div>
                  ) : (
                    data.investigations.map((inv) => (
                      <div key={inv.id} className="rounded-lg border border-[#E3EAF2] p-3.5 text-xs space-y-1.5">
                        <div className="flex justify-between text-[#65758A]">
                          <strong className="text-[#102C49]">{inv.investigator_name}</strong>
                          <span className="font-mono tabular-nums">Date: {inv.investigation_date}</span>
                        </div>
                        <p className="text-[#142A43] leading-relaxed">{inv.remarks}</p>
                        <div className="text-[#65758A]">
                          <strong className="text-[#102C49]">Action Taken:</strong> {inv.action_taken}
                          {inv.contacted_person && ` \u00B7 Contacted: ${inv.contacted_person} (${inv.contact_method})`}
                        </div>
                        {inv.next_followup_date && (
                          <div className="pt-2 border-t border-[#E3EAF2]">
                            {inv.followup_completed_at ? (
                              <span className="text-[#0E6E4A] font-semibold">
                                Follow-up completed by {inv.completed_by_name}: {inv.followup_outcome}
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-2 items-center">
                                <span className="text-[#9A630C] font-semibold font-mono tabular-nums">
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
                                  Mark Complete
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

            {/* Tab: Courier Partner Follow-up */}
            {tab === 'partner' && (
              <Card className="p-5 space-y-4">
                <h2 className="font-bold text-sm text-[#102C49] font-display">Courier Partner Investigation</h2>
                {!isClosed && (
                  <form
                    className="grid sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[#F5F8FC] border border-[#E3EAF2]"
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
                      <Button type="submit" size="sm">
                        Add Partner Record
                      </Button>
                    </div>
                  </form>
                )}

                <div className="space-y-2.5">
                  {data.partnerFollowups.length === 0 ? (
                    <div className="text-xs text-[#65758A] py-4 text-center">No partner follow-ups logged yet.</div>
                  ) : (
                    data.partnerFollowups.map((pf) => (
                      <div key={pf.id} className="rounded-lg border border-[#E3EAF2] p-3.5 text-xs flex justify-between gap-3">
                        <div className="space-y-1">
                          <div className="font-bold text-[#102C49]">
                            {pf.partner_name} {pf.partner_complaint_number ? `(${pf.partner_complaint_number})` : ''}
                          </div>
                          <div className="text-[#65758A] font-mono tabular-nums">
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
                            Mark Resolved
                          </Button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </Card>
            )}

            {/* Tab: Resolution & Feedback */}
            {tab === 'resolve' && (
              <Card className="p-5 space-y-4">
                <h2 className="font-bold text-sm text-[#102C49] font-display">Resolution &amp; Closure</h2>
                {ticket.resolution_summary ? (
                  <div className="rounded-xl bg-[#E9F8F1] border border-[#BCE6D3] p-4 text-sm text-[#0E6E4A] space-y-1.5">
                    <div>
                      <strong>Category:</strong> {ticket.resolution_category}
                    </div>
                    <div>
                      <strong>Description:</strong> {ticket.resolution_summary}
                    </div>
                    <div>
                      <strong>Action Taken:</strong> {ticket.resolution_action}
                    </div>
                    <div className="text-xs font-mono tabular-nums pt-1">
                      Resolved At: {formatIST(ticket.resolved_at)}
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
                      <label className="block text-xs font-semibold text-[#102C49] mb-1">Resolution Category *</label>
                      <Select value={resCat} onChange={(e) => setResCat(e.target.value)}>
                        {(dir?.resolutionCategories || ['Shipment delivered']).map((rc) => (
                          <option key={rc} value={rc}>
                            {rc}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#102C49] mb-1">Resolution Description *</label>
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
                      <label className="block text-xs font-semibold text-[#102C49] mb-1">Action Taken *</label>
                      <Input
                        required
                        minLength={3}
                        value={resAction}
                        onChange={(e) => setResAction(e.target.value)}
                        placeholder="Concrete steps taken to resolve"
                      />
                    </div>
                    <Button type="submit" variant="secondary">
                      Submit Resolution &amp; Notify Customer
                    </Button>
                  </form>
                )}

                {data.feedback && (
                  <div className="pt-3 border-t border-[#E3EAF2] text-sm text-[#142A43]">
                    <strong>Customer Feedback:</strong> Rating{' '}
                    <span className="font-mono tabular-nums font-bold">{data.feedback.rating}/5</span> &middot; Resolved
                    Confirmed: {data.feedback.resolved_confirmed ? 'Yes' : 'No'}
                    {data.feedback.comments && <div className="text-[#65758A] mt-1">"{data.feedback.comments}"</div>}
                  </div>
                )}
              </Card>
            )}

            {/* Tab: History & Emails */}
            {tab === 'history' && (
              <div className="grid md:grid-cols-2 gap-4">
                <Card className="p-4 space-y-2.5">
                  <h3 className="font-bold text-sm text-[#102C49] font-display">Status &amp; Assignment History</h3>
                  {data.statusHistory.map((sh) => (
                    <div key={sh.id} className="text-xs border-b border-[#E3EAF2] pb-2.5 last:border-b-0">
                      <span className="font-semibold text-[#102C49]">
                        {sh.from_status || 'START'} &rarr; {sh.to_status}
                      </span>{' '}
                      by {sh.changed_by_name}
                      <div className="text-[#65758A] font-mono tabular-nums mt-0.5">{formatIST(sh.created_at)}</div>
                      {sh.reason && <div className="text-[#142A43] mt-0.5">Reason: {sh.reason}</div>}
                    </div>
                  ))}
                </Card>
                <Card className="p-4 space-y-2.5">
                  <h3 className="font-bold text-sm text-[#102C49] font-display">Email Notifications</h3>
                  {data.notifications.map((n) => (
                    <div key={n.id} className="text-xs border-b border-[#E3EAF2] pb-2.5 last:border-b-0">
                      <div className="font-semibold text-[#102C49]">
                        {n.event_type} &rarr; {n.recipient_email}
                      </div>
                      <div className="text-[#65758A] tabular-nums">
                        Status: {n.status} (Attempts: {n.attempt_count})
                      </div>
                      <div className="text-[#65758A] font-mono tabular-nums mt-0.5">{formatIST(n.created_at)}</div>
                    </div>
                  ))}
                </Card>
              </div>
            )}
          </div>

          {/* Right sidebar: Assignment, Status, Priority */}
          <div className="space-y-4">
            {hasPerm('ticket:assign') && !isClosed && (
              <Card className="p-4 space-y-3">
                <h2 className="font-bold text-sm text-[#102C49] font-display">Ticket Assignment</h2>
                <Select value={assignBranch} onChange={(e) => setAssignBranch(e.target.value)}>
                  <option value="">Select branch...</option>
                  {dir?.branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
                <Select value={assignDept} onChange={(e) => setAssignDept(e.target.value)}>
                  <option value="">Select department...</option>
                  {dir?.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </Select>
                <Select value={assignTo} onChange={(e) => setAssignTo(e.target.value)}>
                  <option value="">Select employee...</option>
                  {dir?.employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.full_name}
                    </option>
                  ))}
                </Select>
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
                    runAction(async () => {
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
                    }, 'Ticket assigned and employee notified.')
                  }
                >
                  Assign / Reassign Ticket
                </Button>
              </Card>
            )}

            <Card className="p-4 space-y-3">
              <h2 className="font-bold text-sm text-[#102C49] font-display">Status Management</h2>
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
                placeholder="Reason / remarks (required to reopen closed)"
              />
              <Button
                className="w-full"
                size="sm"
                variant="outline"
                onClick={() =>
                  runAction(async () => {
                    await apiFetch(`/api/staff/tickets/${ticket.id}/status`, {
                      method: 'PATCH',
                      body: JSON.stringify({ status: newStatus, reason: statusReason || undefined }),
                      authMode: 'staff',
                    });
                    setStatusReason('');
                  }, `Status updated to ${newStatus}.`)
                }
              >
                Update Status
              </Button>
            </Card>

            {hasPerm('ticket:priority_update') && !isClosed && (
              <Card className="p-4 space-y-3">
                <h2 className="font-bold text-sm text-[#102C49] font-display">Priority &amp; SLA</h2>
                <Select value={newPriority} onChange={(e) => setNewPriority(e.target.value)}>
                  {TICKET_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </Select>
                <Button
                  className="w-full"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    runAction(async () => {
                      await apiFetch(`/api/staff/tickets/${ticket.id}/priority`, {
                        method: 'PATCH',
                        body: JSON.stringify({ priority: newPriority }),
                        authMode: 'staff',
                      });
                    }, `Priority updated to ${newPriority} and SLA recalculated.`)
                  }
                >
                  Update Priority
                </Button>
              </Card>
            )}
          </div>
        </div>
      </div>
    </StaffLayout>
  );
}
