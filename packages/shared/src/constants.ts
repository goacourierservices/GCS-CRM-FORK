export const ROLES = {
  CUSTOMER: 'CUSTOMER',
  SUPPORT_EXECUTIVE: 'SUPPORT_EXECUTIVE',
  BRANCH_MANAGER: 'BRANCH_MANAGER',
  SUPPORT_MANAGER: 'SUPPORT_MANAGER',
  SUPER_ADMIN: 'SUPER_ADMIN',
} as const;

export type RoleCode = (typeof ROLES)[keyof typeof ROLES];

export const PERMISSIONS = {
  TICKET_VIEW_ALL: 'ticket:view_all',
  TICKET_VIEW_BRANCH: 'ticket:view_branch',
  TICKET_VIEW_ASSIGNED: 'ticket:view_assigned',
  TICKET_ASSIGN: 'ticket:assign',
  TICKET_PRIORITY_UPDATE: 'ticket:priority_update',
  TICKET_STATUS_UPDATE: 'ticket:status_update',
  TICKET_ESCALATE: 'ticket:escalate',
  TICKET_RESOLVE: 'ticket:resolve',
  TICKET_CLOSE: 'ticket:close',
  TICKET_REOPEN_CLOSED: 'ticket:reopen_closed',
  INVESTIGATION_ADD: 'investigation:add',
  PARTNER_FOLLOWUP_ADD: 'partner_followup:add',
  INTERNAL_NOTE_ADD: 'internal_note:add',
  PUBLIC_COMMENT_ADD: 'public_comment:add',
  REPORT_VIEW: 'report:view',
  REPORT_EXPORT: 'report:export',
  ADMIN_USERS: 'admin:users',
  ADMIN_CONFIG: 'admin:config',
  ADMIN_AUDIT_LOGS: 'admin:audit_logs',
  ADMIN_NOTIFICATIONS: 'admin:notifications',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ROLE_PERMISSIONS: Record<RoleCode, PermissionCode[]> = {
  [ROLES.CUSTOMER]: [],
  [ROLES.SUPPORT_EXECUTIVE]: [
    PERMISSIONS.TICKET_VIEW_ALL,
    PERMISSIONS.TICKET_VIEW_ASSIGNED,
    PERMISSIONS.TICKET_VIEW_BRANCH,
    PERMISSIONS.TICKET_STATUS_UPDATE,
    PERMISSIONS.TICKET_RESOLVE,
    PERMISSIONS.INVESTIGATION_ADD,
    PERMISSIONS.PARTNER_FOLLOWUP_ADD,
    PERMISSIONS.INTERNAL_NOTE_ADD,
    PERMISSIONS.PUBLIC_COMMENT_ADD,
  ],
  [ROLES.BRANCH_MANAGER]: [
    PERMISSIONS.TICKET_VIEW_ALL,
    PERMISSIONS.TICKET_VIEW_BRANCH,
    PERMISSIONS.TICKET_VIEW_ASSIGNED,
    PERMISSIONS.TICKET_ASSIGN,
    PERMISSIONS.TICKET_STATUS_UPDATE,
    PERMISSIONS.TICKET_ESCALATE,
    PERMISSIONS.TICKET_RESOLVE,
    PERMISSIONS.TICKET_CLOSE,
    PERMISSIONS.TICKET_REOPEN_CLOSED,
    PERMISSIONS.INVESTIGATION_ADD,
    PERMISSIONS.PARTNER_FOLLOWUP_ADD,
    PERMISSIONS.INTERNAL_NOTE_ADD,
    PERMISSIONS.PUBLIC_COMMENT_ADD,
    PERMISSIONS.REPORT_VIEW,
    PERMISSIONS.REPORT_EXPORT,
  ],
  [ROLES.SUPPORT_MANAGER]: [
    PERMISSIONS.TICKET_VIEW_ALL,
    PERMISSIONS.TICKET_ASSIGN,
    PERMISSIONS.TICKET_PRIORITY_UPDATE,
    PERMISSIONS.TICKET_STATUS_UPDATE,
    PERMISSIONS.TICKET_ESCALATE,
    PERMISSIONS.TICKET_RESOLVE,
    PERMISSIONS.TICKET_CLOSE,
    PERMISSIONS.TICKET_REOPEN_CLOSED,
    PERMISSIONS.INVESTIGATION_ADD,
    PERMISSIONS.PARTNER_FOLLOWUP_ADD,
    PERMISSIONS.INTERNAL_NOTE_ADD,
    PERMISSIONS.PUBLIC_COMMENT_ADD,
    PERMISSIONS.REPORT_VIEW,
    PERMISSIONS.REPORT_EXPORT,
  ],
  [ROLES.SUPER_ADMIN]: [
    PERMISSIONS.TICKET_VIEW_ALL,
    PERMISSIONS.TICKET_ASSIGN,
    PERMISSIONS.TICKET_PRIORITY_UPDATE,
    PERMISSIONS.TICKET_STATUS_UPDATE,
    PERMISSIONS.TICKET_ESCALATE,
    PERMISSIONS.TICKET_RESOLVE,
    PERMISSIONS.TICKET_CLOSE,
    PERMISSIONS.TICKET_REOPEN_CLOSED,
    PERMISSIONS.INVESTIGATION_ADD,
    PERMISSIONS.PARTNER_FOLLOWUP_ADD,
    PERMISSIONS.INTERNAL_NOTE_ADD,
    PERMISSIONS.PUBLIC_COMMENT_ADD,
    PERMISSIONS.REPORT_VIEW,
    PERMISSIONS.REPORT_EXPORT,
    PERMISSIONS.ADMIN_USERS,
    PERMISSIONS.ADMIN_CONFIG,
    PERMISSIONS.ADMIN_AUDIT_LOGS,
    PERMISSIONS.ADMIN_NOTIFICATIONS,
  ],
};

export const TICKET_STATUSES = [
  'NEW',
  'ASSIGNED',
  'IN_PROGRESS',
  'AWAITING_CUSTOMER',
  'AWAITING_PARTNER',
  'ESCALATED',
  'RESOLVED',
  'CLOSED',
  'REOPENED',
] as const;

export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_PRIORITIES = ['URGENT', 'HIGH', 'NORMAL', 'LOW'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const PRIORITY_WEIGHTS: Record<TicketPriority, number> = {
  URGENT: 4,
  HIGH: 3,
  NORMAL: 2,
  LOW: 1,
};

export const RESOLUTION_CATEGORIES = [
  'Shipment delivered',
  'Shipment located',
  'Replacement or corrective action',
  'Missing information provided',
  'Billing correction',
  'Refund or compensation processed where approved',
  'Partner investigation completed',
  'Customer concern addressed',
  'Other',
] as const;

export const INITIAL_BRANCHES = [
  'Margao',
  'Agassaim',
  'Porvorim',
  'Mapusa',
  'Marcel',
  'Navelim',
  'Canacona',
  'Benaulim',
  'Sanvordem',
  'Mumbai',
  'Aurangabad',
] as const;

export const INITIAL_DEPARTMENTS = [
  'Customer Support',
  'Domestic Courier',
  'International Courier',
  'Airport Lost & Found',
  'Pickup & Delivery',
  'Freight Division',
  'Accounts & Billing',
  'Management',
] as const;

export const INITIAL_PARTNERS = [
  'India Post',
  'Blue Dart',
  'DHL',
  'FedEx',
  'Other',
] as const;

export const NOTIFICATION_EVENTS = {
  NEW_TICKET: 'NEW_TICKET',
  TICKET_ASSIGNED: 'TICKET_ASSIGNED',
  INFO_REQUESTED: 'INFO_REQUESTED',
  CUSTOMER_RESPONDED: 'CUSTOMER_RESPONDED',
  TICKET_ESCALATED: 'TICKET_ESCALATED',
  TICKET_RESOLVED: 'TICKET_RESOLVED',
  TICKET_CLOSED: 'TICKET_CLOSED',
  TICKET_REOPENED: 'TICKET_REOPENED',
  SLA_OVERDUE: 'SLA_OVERDUE',
  OTP_VERIFICATION: 'OTP_VERIFICATION',
} as const;

export type NotificationEvent = (typeof NOTIFICATION_EVENTS)[keyof typeof NOTIFICATION_EVENTS];

export const DEFAULT_APP_CONFIG = {
  companyName: 'Goa Courier Services™',
  applicationName: 'GCS Helpdesk',
  tagline: 'Every Issue Matters. Every Ticket Tracked.',
  timezone: 'Asia/Kolkata',
  businessHoursStart: '09:30',
  businessHoursEnd: '18:00',
  workingDays: [1, 2, 3, 4, 5, 6], // Monday=1 .. Saturday=6, Sunday=0 holiday
  ticketPrefix: 'GCS',
  maxAttachmentFiles: 5,
  maxAttachmentSizeBytes: 5 * 1024 * 1024, // 5 MB
  allowedAttachmentMimeTypes: ['image/jpeg', 'image/png', 'application/pdf'],
  autoCloseDays: 7,
  reopenWindowDays: 14,
  supportEmail: 'support@goacourierservices.com',
  supportPhone: '+91 832 270 0000',
};
