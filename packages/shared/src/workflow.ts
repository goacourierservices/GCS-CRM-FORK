import { PERMISSIONS, ROLE_PERMISSIONS, ROLES, type PermissionCode, type RoleCode, type TicketStatus } from './constants.js';

/**
 * Permitted server-side status transitions per SRS Section 10:
 * - A NEW ticket cannot be closed directly.
 * - Resolution remarks are mandatory before resolving (enforced in service/route).
 * - CLOSED tickets are read-only to ordinary employees; management may reopen with a recorded reason.
 */
export const ALLOWED_STATUS_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  NEW: ['ASSIGNED', 'IN_PROGRESS', 'AWAITING_CUSTOMER', 'AWAITING_PARTNER', 'ESCALATED'],
  ASSIGNED: ['IN_PROGRESS', 'AWAITING_CUSTOMER', 'AWAITING_PARTNER', 'ESCALATED', 'RESOLVED'],
  IN_PROGRESS: ['AWAITING_CUSTOMER', 'AWAITING_PARTNER', 'ESCALATED', 'RESOLVED', 'ASSIGNED'],
  AWAITING_CUSTOMER: ['IN_PROGRESS', 'AWAITING_PARTNER', 'ESCALATED', 'RESOLVED'],
  AWAITING_PARTNER: ['IN_PROGRESS', 'AWAITING_CUSTOMER', 'ESCALATED', 'RESOLVED'],
  ESCALATED: ['ASSIGNED', 'IN_PROGRESS', 'AWAITING_CUSTOMER', 'AWAITING_PARTNER', 'RESOLVED'],
  RESOLVED: ['CLOSED', 'REOPENED'],
  CLOSED: ['REOPENED'],
  REOPENED: ['ASSIGNED', 'IN_PROGRESS', 'AWAITING_CUSTOMER', 'AWAITING_PARTNER', 'ESCALATED', 'RESOLVED'],
};

export function validateStatusTransition(params: {
  from: TicketStatus;
  to: TicketStatus;
  role: RoleCode;
  hasResolutionRemarks?: boolean;
  reopenReason?: string;
}): { allowed: boolean; error?: string } {
  const { from, to, role, hasResolutionRemarks, reopenReason } = params;

  if (from === to) {
    return { allowed: false, error: `Ticket is already in status ${from}.` };
  }

  if (from === 'NEW' && to === 'CLOSED') {
    return { allowed: false, error: 'A NEW ticket cannot be closed directly without investigation and resolution.' };
  }

  if (from === 'CLOSED') {
    if (!hasPermission(role, PERMISSIONS.TICKET_REOPEN_CLOSED)) {
      return { allowed: false, error: 'Closed tickets are read-only. Only management may reopen a closed ticket.' };
    }
    if (!reopenReason || reopenReason.trim().length < 5) {
      return { allowed: false, error: 'A recorded reason (at least 5 characters) is required to reopen a closed ticket.' };
    }
  }

  const permitted = ALLOWED_STATUS_TRANSITIONS[from] ?? [];
  if (!permitted.includes(to)) {
    return { allowed: false, error: `Transition from ${from} to ${to} is not permitted.` };
  }

  if (to === 'RESOLVED' && !hasResolutionRemarks) {
    return { allowed: false, error: 'Resolution category, description, and action taken are mandatory before resolving.' };
  }

  return { allowed: true };
}

export function hasPermission(role: RoleCode, permission: PermissionCode): boolean {
  const perms = ROLE_PERMISSIONS[role] ?? [];
  return perms.includes(permission);
}

export function isManagementRole(role: RoleCode): boolean {
  return role === ROLES.BRANCH_MANAGER || role === ROLES.SUPPORT_MANAGER || role === ROLES.SUPER_ADMIN;
}
