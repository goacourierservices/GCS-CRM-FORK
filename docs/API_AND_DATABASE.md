# API & Database Documentation — GCS Helpdesk v1.0

## 1. Database Schema (`db/migrations/001_initial_schema.sql`)

All timestamps are stored in UTC (`TIMESTAMPTZ`) and formatted in `Asia/Kolkata` (`IST`) at display/notification time.

### Core Tables (24 SRS Tables + Supporting System Tables)
1. `profiles` — Employee accounts, PBKDF2 password hashes, `account_status` (`ACTIVE`/`DEACTIVATED`), `token_version` for immediate session revocation.
2. `customers` — Normalized customer email + split phone (`phone_country_code`, `phone_number`, `full_phone`).
3. `branches` — Configurable GCS branches (Margao, Agassaim, Porvorim, Mapusa, Marcel, Navelim, Canacona, Benaulim, Sanvordem, Mumbai, Aurangabad).
4. `departments` — Configurable GCS departments.
5. `roles` — `CUSTOMER`, `SUPPORT_EXECUTIVE`, `BRANCH_MANAGER`, `SUPPORT_MANAGER`, `SUPER_ADMIN`.
6. `permissions` & `role_permissions` — Granular RBAC permissions.
7. `categories` & `subcategories` — Configurable complaint classification.
8. `tickets` — Main complaint records with SLA deadlines (`first_response_due_at`, `due_at`), `waiting_minutes` tracked separately from total ticket age, resolution summary, and reopen count.
9. `ticket_sequences` — Atomic per-year counter guaranteeing unique, non-reusable `GCS-YYYY-000001` IDs.
10. `assignments` — Immutable assignment/reassignment log.
11. `ticket_comments` — Public customer-visible communications.
12. `internal_notes` — Private staff-only notes & escalation discussions (never exposed to customer endpoints).
13. `attachments` — Private metadata + SHA-256 hash; served strictly via HMAC-signed short-lived download URLs.
14. `status_history` — Server-validated status transition audit trail.
15. `investigations` — Investigation logs with explicit `followup_completed_at` & `followup_outcome`.
16. `courier_partners` & `partner_followups` — Configurable courier partner directory & investigation tracking.
17. `notifications` & `notification_logs` — Idempotent email queue, attempt counts, backoff timestamps, and delivery history.
18. `sla_policies` & `holidays` — Configurable SLA targets & holiday calendar.
19. `feedback` — Customer 1–5 rating, resolution confirmation, and auto-flagging for negative reviews.
20. `audit_logs` — Append-only security & activity trail (never deleted on archive).
21. `system_settings` & `email_templates` — Editable application configuration & email templates.
22. `otp_challenges` — Hashed 6-digit OTP verification records for customer ticket tracking.

---

## 2. REST API Endpoints

### Public & Customer Tracking (`/api/public`)
- `GET /api/public/config` — Public branding, categories/subcategories, country codes, attachment limits.
- `POST /api/public/tickets/check-duplicate` — Non-blocking recent duplicate warning check.
- `POST /api/public/tickets` — Submit complaint (`multipart/form-data` or JSON), validates fields & file magic bytes, creates ticket atomically.
- `POST /api/public/track/request-otp` — Request 6-digit OTP to registered email for `ticketNumber` + email/phone match.
- `POST /api/public/track/verify-otp` — Verify OTP and issue short-lived ticket-scoped JWT.
- `GET /api/public/track/ticket` — Customer-safe ticket view (excludes all internal notes, partner private data, private attachments, staff contacts).
- `POST /api/public/track/reply` — Customer reply + optional evidence upload.
- `POST /api/public/track/reopen` — Reopen `RESOLVED` ticket within configurable window.
- `POST /api/public/track/feedback` — Submit 1–5 satisfaction feedback.

### Authentication (`/api/auth`)
- `POST /api/auth/login` — Individual employee login (public registration disabled).
- `GET /api/auth/me` — Current authenticated employee profile & permissions.
- `POST /api/auth/change-password` — Update own password.

### Staff Portal (`/api/staff`)
- `GET /api/staff/dashboard` — Role-scoped ticket counts & upcoming/overdue follow-up reminders.
- `GET /api/staff/tickets` — Search & multi-filter ticket queue.
- `GET /api/staff/tickets/:id` — Full ticket workspace payload.
- `POST /api/staff/tickets/:id/assign` — Assign/reassign ticket (`ticket:assign`).
- `PATCH /api/staff/tickets/:id/priority` — Update priority & recalculate SLA (`ticket:priority_update`).
- `PATCH /api/staff/tickets/:id/status` — Server-validated status transition (`ticket:status_update`).
- `POST /api/staff/tickets/:id/comments` — Public update or `INFO_REQUEST`.
- `POST /api/staff/tickets/:id/internal-notes` — Staff-only internal note.
- `POST /api/staff/tickets/:id/attachments` — Upload staff/private evidence.
- `POST /api/staff/tickets/:id/investigations` — Record investigation & follow-up date.
- `POST /api/staff/investigations/:invId/complete-followup` — Explicitly mark follow-up complete with outcome.
- `POST /api/staff/tickets/:id/partner-followups` / `PATCH /api/staff/partner-followups/:pfId` — Courier partner tracking.
- `POST /api/staff/tickets/:id/resolve` — Mandatory resolution category, description & action taken.

### Management & Reporting (`/api/management`)
- `GET /api/management/overview` — KPIs, category breakdown, flagged feedback.
- `GET /api/management/reports/branches|employees|partners|sla` — Detailed reports.
- `GET /api/management/reports/export?type=...&format=csv|xlsx|pdf` — Authorized exports.
- `POST /api/management/sla-sweep` — Run SLA breach detection, auto-escalation, auto-closure & queue dispatch.

### Administration (`/api/admin`)
- `GET/POST/PATCH /api/admin/users` — Create, edit, deactivate, reactivate employees.
- `GET /api/admin/config`, `POST /branches`, `/departments`, `/categories`, `/subcategories`, `/partners`, `PUT /sla-policies/:priority`, `POST/DELETE /holidays`, `PUT /email-templates/:key`, `PUT /settings/:key`.
- `GET /api/admin/audit-logs` — Security & activity audit trail.
- `GET /api/admin/notifications`, `POST /notifications/:id/resend`, `POST /notifications/process-queue`.
