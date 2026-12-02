import { z } from 'zod';
import { TICKET_PRIORITIES, TICKET_STATUSES } from './constants.js';

export const SUPPORTED_COUNTRY_CODES = [
  { code: '+91', label: 'India (+91)', minDigits: 10, maxDigits: 10 },
  { code: '+971', label: 'UAE (+971)', minDigits: 9, maxDigits: 9 },
  { code: '+44', label: 'UK (+44)', minDigits: 10, maxDigits: 10 },
  { code: '+1', label: 'US/Canada (+1)', minDigits: 10, maxDigits: 10 },
  { code: '+65', label: 'Singapore (+65)', minDigits: 8, maxDigits: 8 },
] as const;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function parseAndValidatePhone(
  rawPhone: string,
  explicitCountryCode?: string
): { valid: boolean; countryCode: string; nationalNumber: string; fullPhone: string; error?: string } {
  const trimmed = rawPhone.trim();
  let countryCode = explicitCountryCode?.trim() || '+91';
  let digits = trimmed.replace(/[\s\-().]/g, '');

  if (digits.startsWith('+')) {
    const matched = SUPPORTED_COUNTRY_CODES.find((c) => digits.startsWith(c.code));
    if (!matched) {
      return {
        valid: false,
        countryCode,
        nationalNumber: '',
        fullPhone: trimmed,
        error: 'Unsupported country dialing code. Supported: +91, +971, +44, +1, +65.',
      };
    }
    countryCode = matched.code;
    digits = digits.slice(matched.code.length);
  } else if (digits.startsWith('0') && countryCode === '+91' && digits.length === 11) {
    digits = digits.slice(1);
  }

  if (!/^\d+$/.test(digits)) {
    return {
      valid: false,
      countryCode,
      nationalNumber: '',
      fullPhone: trimmed,
      error: 'Phone number must contain digits only.',
    };
  }

  const rule = SUPPORTED_COUNTRY_CODES.find((c) => c.code === countryCode);
  if (!rule) {
    return {
      valid: false,
      countryCode,
      nationalNumber: '',
      fullPhone: trimmed,
      error: 'Unsupported country code.',
    };
  }

  if (digits.length < rule.minDigits || digits.length > rule.maxDigits) {
    return {
      valid: false,
      countryCode,
      nationalNumber: digits,
      fullPhone: `${countryCode}${digits}`,
      error: `Phone number for ${rule.label} must be ${rule.minDigits} digits.`,
    };
  }

  return {
    valid: true,
    countryCode,
    nationalNumber: digits,
    fullPhone: `${countryCode}${digits}`,
  };
}

export const complaintSubmissionSchema = z.object({
  customerName: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 2 && v.length <= 100, {
      message: 'Customer name must be between 2 and 100 characters.',
    }),
  phoneCountryCode: z.string().default('+91'),
  phone: z.string().min(6, 'Mobile number is required.'),
  email: z
    .string()
    .transform(normalizeEmail)
    .pipe(z.string().email('Please provide a valid email address.').max(254)),
  trackingNumber: z
    .string()
    .optional()
    .transform((v) => (v ? v.trim() : undefined))
    .refine((v) => !v || v.length <= 100, 'Tracking number must be under 100 characters.'),
  categoryId: z.string().uuid('Please select a valid complaint category.'),
  subcategoryId: z
    .string()
    .uuid()
    .optional()
    .or(z.literal('').transform(() => undefined)),
  subject: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 4 && v.length <= 200, {
      message: 'Subject must be between 4 and 200 characters.',
    }),
  description: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 10 && v.length <= 5000, {
      message: 'Complaint description must be between 10 and 5,000 characters.',
    }),
  confirmDuplicate: z.boolean().optional(),
  website: z.string().optional(), // honeypot field for spam protection
});

export const ticketStatusUpdateSchema = z.object({
  status: z.enum(TICKET_STATUSES),
  remarks: z.string().trim().max(2000).optional(),
  reason: z.string().trim().max(1000).optional(),
});

export const ticketPriorityUpdateSchema = z.object({
  priority: z.enum(TICKET_PRIORITIES),
  reason: z.string().trim().max(500).optional(),
});

export const ticketAssignmentSchema = z.object({
  departmentId: z.string().uuid().optional().nullable(),
  branchId: z.string().uuid().optional().nullable(),
  assignedTo: z.string().uuid('Assigned employee is required.'),
  supportingUserIds: z.array(z.string().uuid()).optional(),
  remarks: z.string().trim().max(1000).optional(),
});

export const investigationSchema = z.object({
  investigationDate: z.string().min(1),
  remarks: z.string().trim().min(3, 'Investigation remarks are required.').max(4000),
  contactedPerson: z.string().trim().max(150).optional(),
  contactMethod: z.enum(['PHONE', 'EMAIL', 'IN_PERSON', 'PORTAL', 'OTHER']).optional(),
  partnerReference: z.string().trim().max(120).optional(),
  partnerResponse: z.string().trim().max(2000).optional(),
  actionTaken: z.string().trim().min(2, 'Action taken is required.').max(2000),
  nextFollowupDate: z.string().optional().nullable(),
});

export const partnerFollowupSchema = z.object({
  partnerName: z.string().trim().min(2).max(100),
  partnerComplaintNumber: z.string().trim().max(120).optional(),
  contactPerson: z.string().trim().max(150).optional(),
  contactDetails: z.string().trim().max(200).optional(),
  dateReported: z.string().min(1),
  partnerResponse: z.string().trim().max(2000).optional(),
  lastFollowupAt: z.string().optional().nullable(),
  nextFollowupAt: z.string().optional().nullable(),
  partnerStatus: z.enum(['PENDING', 'RESPONDED', 'RESOLVED']).default('PENDING'),
});

export const resolutionSchema = z.object({
  resolutionCategory: z.string().trim().min(2, 'Resolution category is required.').max(120),
  resolutionDescription: z.string().trim().min(5, 'Resolution description is required.').max(4000),
  actionTaken: z.string().trim().min(3, 'Action taken is required.').max(2000),
});

export const feedbackSchema = z.object({
  resolvedConfirmed: z.boolean(),
  rating: z.number().int().min(1).max(5),
  comments: z.string().trim().max(2000).optional(),
});

/**
 * Validates actual file magic bytes (not only filename extension) per SRS Section 4.3.
 * Supports JPG/JPEG, PNG, and PDF.
 */
export function detectAllowedFileType(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'application/pdf' | null {
  if (bytes.length < 4) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // PDF: %PDF- (25 50 44 46 2D)
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  return null;
}

export function sanitizeTextForHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function normalizeEmailLineBreaks(input: string): string {
  return input.replace(/\r\n/g, '\n').replace(/\\r\\n|\\n/g, '\n');
}

function linkifyEscapedText(escapedLine: string): string {
  return escapedLine.replace(
    /(https?:\/\/[^\s<>"']+)/g,
    (url) => `<a href="${url}" style="color:#0b5cab;text-decoration:underline;word-break:break-all;">${url}</a>`
  );
}

function formatKeyValueOrLine(rawLine: string): string {
  const escaped = sanitizeTextForHtml(rawLine);
  const kvMatch = rawLine.match(/^([A-Za-z][A-Za-z0-9 /()-]{1,32}):\s+(.+)$/);
  if (kvMatch && !/^https?$/i.test(kvMatch[1])) {
    const safeKey = sanitizeTextForHtml(kvMatch[1]);
    const safeVal = linkifyEscapedText(sanitizeTextForHtml(kvMatch[2]));
    return `<strong>${safeKey}:</strong> ${safeVal}`;
  }
  return linkifyEscapedText(escaped);
}

export function wrapHelpdeskEmailHtml(subject: string, plainTextBody: string): string {
  const safeSubject = sanitizeTextForHtml(subject);
  const normalizedBody = normalizeEmailLineBreaks(plainTextBody).trim();
  const blocks = normalizedBody.split(/\n{2,}/);

  const renderedBlocks = blocks
    .map((block) => {
      const lines = block.split('\n').filter((line) => line.trim().length > 0);
      if (lines.length === 0) return '';

      const isDetailsCard =
        lines.length >= 2 &&
        lines.every((line) => {
          const m = line.match(/^([A-Za-z][A-Za-z0-9 /()-]{1,32}):\s+(.+)$/);
          return Boolean(m && !/^https?$/i.test(m[1]));
        });

      if (isDetailsCard) {
        const rows = lines
          .map((line) => {
            const m = line.match(/^([A-Za-z][A-Za-z0-9 /()-]{1,32}):\s+(.+)$/)!;
            const safeKey = sanitizeTextForHtml(m[1]);
            const safeVal = linkifyEscapedText(sanitizeTextForHtml(m[2]));
            return `<tr><td style="padding:6px 10px 6px 0;font-size:13px;font-weight:600;color:#475569;vertical-align:top;white-space:nowrap;">${safeKey}</td><td style="padding:6px 0;font-size:13px;color:#0f172a;vertical-align:top;">${safeVal}</td></tr>`;
          })
          .join('');
        return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:10px 14px;margin:0 0 16px 0;">${rows}</table>`;
      }

      const content = lines.map(formatKeyValueOrLine).join('<br />');
      return `<p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#1e293b;">${content}</p>`;
    })
    .filter(Boolean)
    .join('\n        ');

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>${safeSubject}</title></head>
<body style="margin:0;padding:24px;background:#f4f6f9;font-family:Segoe UI,Arial,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;margin:0 auto;background:#ffffff;border-radius:8px;overflow:hidden;border:1px solid #e2e8f0;">
    <tr>
      <td style="background:#0f2942;padding:20px 24px;color:#ffffff;">
        <div style="font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#93c5fd;">Goa Courier Services&trade;</div>
        <div style="font-size:20px;font-weight:700;margin-top:4px;">GCS HELPDESK</div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 24px 12px 24px;font-size:14px;line-height:1.6;">
        ${renderedBlocks}
      </td>
    </tr>
    <tr>
      <td style="background:#f8fafc;padding:16px 24px;font-size:12px;color:#64748b;border-top:1px solid #e2e8f0;">
        Every Issue Matters. Every Ticket Tracked. &bull; Goa Courier Services&trade;
      </td>
    </tr>
  </table>
</body>
</html>`;
}
