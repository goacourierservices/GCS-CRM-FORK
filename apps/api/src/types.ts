import type { RoleCode } from '@gcs/shared';
import type { DbClient } from './db/types.js';
import type { AppEnv } from './lib/env.js';
import type { AttachmentStorage } from './lib/storage.js';
import type { RateLimiter } from './lib/rateLimit.js';

export interface AuthEmployee {
  id: string;
  employeeId: string;
  fullName: string;
  email: string;
  roleCode: RoleCode;
  roleName: string;
  branchId: string | null;
  departmentId: string | null;
}

export interface CustomerTrackSession {
  customerId: string;
  ticketId: string;
  ticketNumber: string;
}

export interface HonoVariables {
  db: DbClient;
  env: AppEnv;
  storage: AttachmentStorage;
  rateLimiter: RateLimiter;
  employee?: AuthEmployee;
  customerSession?: CustomerTrackSession;
  clientIp: string;
}
