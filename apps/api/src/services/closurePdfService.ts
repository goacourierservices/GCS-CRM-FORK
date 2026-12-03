import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { DbClient } from '../db/types.js';
import type { AppEnv } from '../lib/env.js';
import { queueNotification } from './notificationService.js';

export interface ClosureTicketRecord {
  id: string;
  ticket_number: string;
  tracking_number: string | null;
  subject: string;
  description: string;
  priority: string;
  status: string;
  resolution_category: string | null;
  resolution_summary: string | null;
  resolution_action: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  category_name: string;
  subcategory_name: string | null;
  branch_name: string | null;
  department_name: string | null;
  assignee_name: string | null;
  resolver_name: string | null;
}

export interface ClosureTicketData {
  ticket: ClosureTicketRecord;
  comments: Array<{
    sender_type: string;
    sender_name: string;
    message: string;
    communication_type: string;
    created_at: string;
  }>;
  statusHistory: Array<{
    from_status: string | null;
    to_status: string;
    changed_by_name: string;
    reason: string | null;
    created_at: string;
  }>;
  feedback: {
    resolved_confirmed: boolean;
    rating: number;
    comments: string | null;
    created_at: string;
  } | null;
}

function formatIST(iso: string | Date | null | undefined, timeZone = 'Asia/Kolkata'): string {
  if (!iso) return '—';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return String(iso);
  return `${d.toLocaleString('en-IN', {
    timeZone,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })} IST`;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Loads customer-safe ticket details and timeline for generating a closure PDF.
 * Intentionally excludes internal staff notes and private attachments.
 */
export async function loadTicketClosureData(db: DbClient, ticketId: string): Promise<ClosureTicketData | null> {
  const ticket = await db.queryOne<ClosureTicketRecord>(
    `SELECT t.id, t.ticket_number, t.tracking_number, t.subject, t.description, t.priority, t.status,
            t.resolution_category, t.resolution_summary, t.resolution_action, t.resolved_at, t.closed_at,
            t.created_at, t.updated_at,
            c.full_name AS customer_name, c.email AS customer_email, c.full_phone AS customer_phone,
            cat.name AS category_name, sub.name AS subcategory_name,
            b.name AS branch_name, d.name AS department_name,
            p_assign.full_name AS assignee_name, p_res.full_name AS resolver_name
     FROM tickets t
     JOIN customers c ON c.id = t.customer_id
     JOIN categories cat ON cat.id = t.category_id
     LEFT JOIN subcategories sub ON sub.id = t.subcategory_id
     LEFT JOIN branches b ON b.id = t.branch_id
     LEFT JOIN departments d ON d.id = t.department_id
     LEFT JOIN profiles p_assign ON p_assign.id = t.assigned_to
     LEFT JOIN profiles p_res ON p_res.id = t.resolved_by
     WHERE t.id = $1`,
    [ticketId]
  );

  if (!ticket) return null;

  const [comments, statusHistory, feedback] = await Promise.all([
    db.query<ClosureTicketData['comments'][number]>(
      `SELECT sender_type, sender_name, message, communication_type, created_at
       FROM ticket_comments
       WHERE ticket_id = $1
       ORDER BY created_at ASC`,
      [ticketId]
    ),
    db.query<ClosureTicketData['statusHistory'][number]>(
      `SELECT from_status, to_status, changed_by_name, reason, created_at
       FROM status_history
       WHERE ticket_id = $1
       ORDER BY created_at ASC`,
      [ticketId]
    ),
    db.queryOne<NonNullable<ClosureTicketData['feedback']>>(
      `SELECT resolved_confirmed, rating, comments, created_at
       FROM feedback
       WHERE ticket_id = $1`,
      [ticketId]
    ),
  ]);

  return { ticket, comments, statusHistory, feedback };
}

function buildTicketSummaryPdf(
  data: ClosureTicketData,
  options?: {
    mode?: 'closure' | 'reference';
    closureReason?: string;
    closedAt?: Date | string;
    timeZone?: string;
    supportEmail?: string;
    supportPhone?: string;
  }
): { bytes: Uint8Array; base64: string; filename: string } {
  const tz = options?.timeZone || 'Asia/Kolkata';
  const t = data.ticket;
  const mode = options?.mode ?? (t.status === 'CLOSED' ? 'closure' : 'reference');
  const isClosure = mode === 'closure';
  const closedAtVal = options?.closedAt || t.closed_at || (isClosure ? new Date() : null);
  const bannerReason =
    options?.closureReason ||
    (isClosure
      ? 'Ticket formally closed after resolution and verification.'
      : `Current ticket status is ${t.status.replaceAll('_', ' ')}. This summary is provided for your reference.`);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 40;
  const contentWidth = pageWidth - marginX * 2;

  // Header band
  doc.setFillColor(11, 74, 153); // #0B4A99
  doc.rect(0, 0, pageWidth, 86, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Goa Courier Services — GCS Helpdesk', marginX, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(
    isClosure
      ? `Official Ticket Closure Summary • ${t.ticket_number}`
      : `Ticket Reference Summary • ${t.ticket_number}`,
    marginX,
    54
  );
  doc.setFontSize(9);
  doc.text(`Generated: ${formatIST(new Date(), tz)}`, marginX, 70);

  // Status banner
  const isResolvedOrClosed = isClosure || t.status === 'RESOLVED' || t.status === 'CLOSED';
  const isEscalated = !isClosure && t.status === 'ESCALATED';
  if (isResolvedOrClosed) {
    doc.setFillColor(233, 248, 241); // #E9F8F1
    doc.setDrawColor(188, 230, 211);
    doc.setTextColor(14, 110, 74);
  } else if (isEscalated) {
    doc.setFillColor(254, 241, 236);
    doc.setDrawColor(244, 196, 178);
    doc.setTextColor(158, 23, 36);
  } else {
    doc.setFillColor(234, 243, 252); // #EAF3FC
    doc.setDrawColor(197, 220, 245);
    doc.setTextColor(11, 74, 153);
  }
  doc.roundedRect(marginX, 100, contentWidth, 44, 6, 6, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(
    isClosure ? 'STATUS: TICKET CLOSED' : `STATUS: ${t.status.replaceAll('_', ' ')}`,
    marginX + 12,
    118
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    isClosure
      ? `Complaint ${t.ticket_number} has been closed. ${bannerReason}`
      : `Complaint ${t.ticket_number} — ${bannerReason}`,
    marginX + 12,
    134,
    { maxWidth: contentWidth - 24 }
  );

  // Core ticket details table
  const detailsRows: Array<[string, string]> = [
    ['Ticket Number', t.ticket_number],
    [isClosure ? 'Final Status' : 'Current Status', isClosure ? 'CLOSED' : t.status.replaceAll('_', ' ')],
    ['Priority', t.priority],
    ['Tracking / AWB Reference', t.tracking_number || 'Not provided'],
    ['Category', t.subcategory_name ? `${t.category_name} — ${t.subcategory_name}` : t.category_name],
    ['Branch / Department', `${t.branch_name || 'All / HQ'} / ${t.department_name || '—'}`],
    ['Customer Name', t.customer_name],
    ['Customer Email', t.customer_email],
    ['Customer Phone', t.customer_phone],
    ['Assigned Staff', t.assignee_name || '—'],
    ['Created On', formatIST(t.created_at, tz)],
    ['Resolved On', formatIST(t.resolved_at, tz)],
    ['Closed On', formatIST(closedAtVal, tz)],
  ];

  autoTable(doc, {
    startY: 156,
    head: [['Ticket Field', 'Details']],
    body: detailsRows,
    margin: { left: marginX, right: marginX },
    styles: { fontSize: 8.5, cellPadding: 5, textColor: [20, 42, 67] },
    headStyles: { fillColor: [15, 41, 66], textColor: [255, 255, 255] },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 165 } },
  });

  const lastY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 420;

  // Subject, complaint description & resolution summary table
  const summaryRows: Array<[string, string]> = [
    ['Subject', t.subject],
    ['Complaint Description', t.description],
    ['Resolution Category', t.resolution_category || '—'],
    ['Resolution Summary', t.resolution_summary || '—'],
    ['Action Taken', t.resolution_action || '—'],
  ];

  if (data.feedback) {
    summaryRows.push([
      'Customer Feedback',
      `Confirmed resolved: ${data.feedback.resolved_confirmed ? 'Yes' : 'No'} | Rating: ${data.feedback.rating}/5${
        data.feedback.comments ? ` | "${data.feedback.comments}"` : ''
      }`,
    ]);
  }

  autoTable(doc, {
    startY: lastY + 12,
    head: [['Case Summary & Resolution', 'Record']],
    body: summaryRows,
    margin: { left: marginX, right: marginX },
    styles: { fontSize: 8.5, cellPadding: 5, textColor: [20, 42, 67] },
    headStyles: { fillColor: [11, 74, 153], textColor: [255, 255, 255] },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 165 } },
  });

  const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? lastY + 140;

  if (data.statusHistory.length > 0) {
    autoTable(doc, {
      startY: afterSummaryY + 12,
      head: [['Timestamp (IST)', 'Transition', 'Actor', 'Notes']],
      body: data.statusHistory.map((sh) => [
        formatIST(sh.created_at, tz),
        `${sh.from_status || 'START'} -> ${sh.to_status}`,
        sh.changed_by_name,
        sh.reason || '—',
      ]),
      margin: { left: marginX, right: marginX },
      styles: { fontSize: 8, cellPadding: 4, textColor: [20, 42, 67] },
      headStyles: { fillColor: [71, 85, 105], textColor: [255, 255, 255] },
    });
  }

  const afterHistoryY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? afterSummaryY + 60;

  if (data.comments.length > 0) {
    autoTable(doc, {
      startY: afterHistoryY + 12,
      head: [['Timestamp (IST)', 'Sender', 'Type', 'Message']],
      body: data.comments.map((cm) => [
        formatIST(cm.created_at, tz),
        cm.sender_name,
        cm.communication_type,
        cm.message,
      ]),
      margin: { left: marginX, right: marginX },
      styles: { fontSize: 8, cellPadding: 4, textColor: [20, 42, 67] },
      headStyles: { fillColor: [15, 41, 66], textColor: [255, 255, 255] },
    });
  }

  // Footer note on final page
  const pageCount = doc.getNumberOfPages();
  doc.setPage(pageCount);
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFontSize(8);
  doc.setTextColor(92, 112, 137);
  doc.text(
    `Goa Courier Services Helpdesk • Support: ${options?.supportEmail || 'support@goacourierservices.com'}${
      options?.supportPhone ? ` • ${options.supportPhone}` : ''
    }`,
    marginX,
    pageHeight - 24
  );

  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return {
    bytes,
    base64: uint8ArrayToBase64(bytes),
    filename: isClosure
      ? `${t.ticket_number}-closure-summary.pdf`
      : `${t.ticket_number}-reference-summary.pdf`,
  };
}

export function generateTicketClosurePdf(
  data: ClosureTicketData,
  options?: {
    closureReason?: string;
    closedAt?: Date | string;
    timeZone?: string;
    supportEmail?: string;
    supportPhone?: string;
  }
): { bytes: Uint8Array; base64: string; filename: string } {
  return buildTicketSummaryPdf(data, { ...options, mode: 'closure' });
}

export function generateTicketReferencePdf(
  data: ClosureTicketData,
  options?: {
    note?: string;
    timeZone?: string;
    supportEmail?: string;
    supportPhone?: string;
  }
): { bytes: Uint8Array; base64: string; filename: string } {
  const mode = data.ticket.status === 'CLOSED' ? 'closure' : 'reference';
  return buildTicketSummaryPdf(data, {
    mode,
    closureReason: options?.note,
    timeZone: options?.timeZone,
    supportEmail: options?.supportEmail,
    supportPhone: options?.supportPhone,
  });
}

export async function sendTicketClosurePdfEmail(
  db: DbClient,
  env: AppEnv,
  ticketId: string,
  options?: {
    idempotencyKey?: string;
    detachFromTicket?: boolean;
    closureReason?: string;
    closedAt?: Date | string;
    ticketDeleted?: boolean;
  }
): Promise<{ sent: boolean; filename?: string }> {
  const data = await loadTicketClosureData(db, ticketId);
  if (!data) return { sent: false };

  const pdf = generateTicketClosurePdf(data, {
    closureReason: options?.closureReason,
    closedAt: options?.closedAt,
    timeZone: env.APP_TIMEZONE,
    supportEmail: env.GCS_SUPPORT_EMAIL,
    supportPhone: env.GCS_SUPPORT_PHONE,
  });

  const extraBody = options?.ticketDeleted
    ? `Attached is your official PDF closure summary (${pdf.filename}) confirming ticket ${data.ticket.ticket_number} is CLOSED and recording all ticket details prior to archival removal.`
    : `Attached is your official PDF closure summary (${pdf.filename}) confirming ticket ${data.ticket.ticket_number} is CLOSED and recording all ticket details.`;

  const res = await queueNotification(db, env, {
    ticketId: options?.detachFromTicket ? null : ticketId,
    eventType: 'TICKET_CLOSED',
    templateKey: 'TICKET_CLOSED',
    recipientEmail: data.ticket.customer_email,
    recipientName: data.ticket.customer_name,
    idempotencyKey: options?.idempotencyKey || `close-pdf-${ticketId}`,
    variables: {
      customerName: data.ticket.customer_name,
      ticketNumber: data.ticket.ticket_number,
      trackUrl: options?.ticketDeleted
        ? env.APP_URL
        : `${env.APP_URL}/track?ticket=${encodeURIComponent(data.ticket.ticket_number)}`,
    },
    extraBody,
    attachments: [
      {
        filename: pdf.filename,
        contentBase64: pdf.base64,
        contentType: 'application/pdf',
      },
    ],
  });

  return { sent: Boolean(res.notificationId), filename: pdf.filename };
}
