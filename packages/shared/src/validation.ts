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
