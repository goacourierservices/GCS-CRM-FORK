# Test Plan & UAT Traceability Matrix — GCS Helpdesk v1.0

## Automated Test Suites
1. **Unit Tests (`packages/shared/src/__tests__/shared.test.ts`, `apps/email-service/src/__tests__/email.test.ts`):**
   - Ticket number formatting (`GCS-YYYY-000001`) and validation
   - Status transition rules (`NEW` -> `CLOSED` blocked, `RESOLVED` requires remarks, `CLOSED` read-only to executives)
   - SLA business-hours calculation (`Mon–Sat 9:30 AM–6:00 PM IST`, skipping Sundays and configured holidays)
   - Form validation (name spaces-only rejection, phone country code parsing, email normalization, magic-byte file verification for JPG/PNG/PDF vs spoofed `.jpg` text file)
   - Email HTML XSS escaping & Nodemailer service idempotency/auth
2. **Integration & Security Tests (`apps/api/src/__tests__/api.test.ts`):**
   - End-to-end complaint submission -> atomic unique ticket numbers -> duplicate warning -> confirmation
   - OTP verification & cross-customer isolation
   - Internal note & private attachment non-exposure on customer tracking API
   - Role escalation & unauthorized status change blocking (`403` + audit log)
   - Prompt deactivation access revocation (`401` on existing valid JWT after admin deactivates user)
   - Signed attachment download URL verification
   - Report generation & CSV/Excel/PDF export endpoints
3. **End-to-End Browser Test (`tests/e2e/helpdesk.spec.ts`):**
   - Full SRS Section 26.3 flow in real Chromium browser: Customer submits complaint -> Employee logs in -> Assigns & adds internal note -> Resolves -> Customer tracks via OTP -> Verifies internal note is hidden -> Submits feedback.

## UAT Acceptance Matrix (SRS Section 27)
| UAT ID | Scenario | Verified By |
| :--- | :--- | :--- |
| UAT-01..04 | Complaint creation, unique `GCS-YYYY-000001`, customer & staff email queued | Integration + E2E |
| UAT-05..07 | Employee login, assignment + notification, investigation activity history | Integration + E2E |
| UAT-08 | Internal note hidden from customer tracking view | Integration + E2E |
| UAT-09 | OTP verification required before customer ticket view | Integration + E2E |
| UAT-10..11 | Mandatory resolution remarks + customer resolution email queued | Integration + E2E |
| UAT-12 | SLA overdue detection & management alert queued | Integration |
| UAT-13 | Deactivated employee session immediately revoked | Integration |
| UAT-14 | Customer reopening request recorded & handled by policy | Integration |
| UAT-15 | Permission-filtered management reports & CSV/Excel/PDF exports | Integration |
