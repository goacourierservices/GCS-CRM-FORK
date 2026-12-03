import { describe, expect, it } from 'vitest';
import {
  addWorkingMinutes,
  complaintSubmissionSchema,
  DEFAULT_BUSINESS_HOURS,
  detectAllowedFileType,
  formatInIST,
  formatTicketNumber,
  hasPermission,
  isValidTicketNumber,
  normalizeEmail,
  parseAndValidatePhone,
  PERMISSIONS,
  ROLES,
  validateStatusTransition,
} from '../index.js';

describe('Ticket Numbering (SRS 4.6)', () => {
  it('formats GCS-YYYY-000001 correctly', () => {
    expect(formatTicketNumber(2026, 1)).toBe('GCS-2026-000001');
    expect(formatTicketNumber(2026, 42)).toBe('GCS-2026-000042');
    expect(isValidTicketNumber('GCS-2026-000001')).toBe(true);
    expect(isValidTicketNumber('BAD-123')).toBe(false);
  });
});

describe('Form Validation & Magic-Byte Attachment Check (SRS 4.3)', () => {
  it('rejects spaces-only names and normalizes emails', () => {
    expect(normalizeEmail('  User@Example.COM ')).toBe('user@example.com');
    const res = complaintSubmissionSchema.safeParse({
      customerName: '   ',
      phoneCountryCode: '+91',
      phone: '9823000001',
      email: 'test@example.com',
      categoryId: '00000000-0000-0000-0000-000000000001',
      subject: 'Valid Subject',
      description: 'Valid complaint description longer than 10 characters.',
    });
    expect(res.success).toBe(false);
  });

  it('parses and separates Indian & UAE country codes', () => {
    const inPhone = parseAndValidatePhone('9823001122', '+91');
    expect(inPhone.valid).toBe(true);
    expect(inPhone.countryCode).toBe('+91');
    expect(inPhone.nationalNumber).toBe('9823001122');

    const uae = parseAndValidatePhone('+971 501234567');
    expect(uae.valid).toBe(true);
    expect(uae.countryCode).toBe('+971');
    expect(uae.nationalNumber).toBe('501234567');
  });

  it('validates actual file magic bytes rather than extension', () => {
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const pdf = new TextEncoder().encode('%PDF-1.7\n');
    const spoofedExe = new TextEncoder().encode('MZ fake jpg script');

    expect(detectAllowedFileType(jpg)).toBe('image/jpeg');
    expect(detectAllowedFileType(png)).toBe('image/png');
    expect(detectAllowedFileType(pdf)).toBe('application/pdf');
    expect(detectAllowedFileType(spoofedExe)).toBeNull();
  });
});

describe('Status Transitions & RBAC (SRS 2 & 10)', () => {
  it('blocks NEW -> CLOSED directly', () => {
    const res = validateStatusTransition({
      from: 'NEW',
      to: 'CLOSED',
      role: ROLES.SUPPORT_MANAGER,
      hasResolutionRemarks: true,
    });
    expect(res.allowed).toBe(false);
  });

  it('requires resolution remarks before RESOLVED', () => {
    const res = validateStatusTransition({
      from: 'IN_PROGRESS',
      to: 'RESOLVED',
      role: ROLES.SUPPORT_EXECUTIVE,
      hasResolutionRemarks: false,
    });
    expect(res.allowed).toBe(false);
  });

  it('keeps CLOSED tickets read-only to Support Executive, allows Management with reason', () => {
    const execAttempt = validateStatusTransition({
      from: 'CLOSED',
      to: 'REOPENED',
      role: ROLES.SUPPORT_EXECUTIVE,
      reopenReason: 'Customer called back',
    });
    expect(execAttempt.allowed).toBe(false);

    const mgrAttempt = validateStatusTransition({
      from: 'CLOSED',
      to: 'REOPENED',
      role: ROLES.SUPPORT_MANAGER,
      reopenReason: 'Verified unresolved parcel loss',
    });
    expect(mgrAttempt.allowed).toBe(true);
  });

  it('enforces role permissions accurately', () => {
    expect(hasPermission(ROLES.SUPPORT_EXECUTIVE, PERMISSIONS.ADMIN_USERS)).toBe(false);
    expect(hasPermission(ROLES.SUPPORT_EXECUTIVE, PERMISSIONS.TICKET_VIEW_ALL)).toBe(true);
    expect(hasPermission(ROLES.BRANCH_MANAGER, PERMISSIONS.TICKET_VIEW_ALL)).toBe(true);
    expect(hasPermission(ROLES.SUPPORT_MANAGER, PERMISSIONS.TICKET_ASSIGN)).toBe(true);
    expect(hasPermission(ROLES.SUPER_ADMIN, PERMISSIONS.ADMIN_USERS)).toBe(true);
  });
});

describe('SLA Business Hours & Asia/Kolkata Timezone (SRS 15 & 18)', () => {
  it('skips non-working hours, Sundays, and holidays', () => {
    // Saturday 2026-12-05 at 17:30 IST (12:00 UTC), + 60 working mins -> skips Sat night & Sunday -> Monday 10:00 IST (04:30 UTC)
    const satEveningUtc = new Date('2026-12-05T12:00:00.000Z');
    const due = addWorkingMinutes(satEveningUtc, 60, {
      ...DEFAULT_BUSINESS_HOURS,
      holidayDates: [],
    });
    expect(due.toISOString()).toBe('2026-12-07T04:30:00.000Z');
  });

  it('skips configured holidays', () => {
    // Monday 2026-12-07 17:30 IST + 60 mins with 2026-12-08 as holiday -> lands on Wed 2026-12-09 10:00 IST
    const monEveningUtc = new Date('2026-12-07T12:00:00.000Z');
    const due = addWorkingMinutes(monEveningUtc, 60, {
      ...DEFAULT_BUSINESS_HOURS,
      holidayDates: ['2026-12-08'],
    });
    expect(due.toISOString()).toBe('2026-12-09T04:30:00.000Z');
  });

  it('formats UTC dates in Asia/Kolkata', () => {
    const formatted = formatInIST('2026-12-02T04:30:00.000Z');
    expect(formatted).toContain('10:00');
  });
});
