# Deployment, Backup & Recovery Guide — GCS Helpdesk v1.0

## 1. Free-Tier Production Deployment Architecture (SRS Section 24)

| Component | Recommended Free-Tier Host |
| :--- | :--- |
| **Source Code** | Private GitHub Repository (owned by Goa Courier Services™) |
| **Frontend (`apps/web`)** | **Cloudflare Pages** (Free tier) — Build cmd: `npm run build --workspace=@gcs/web`, Output: `apps/web/dist` |
| **Backend API (`apps/api`)** | **Cloudflare Workers** (Free tier + Cron Trigger `*/10 * * * *`) — `wrangler deploy` |
| **Database** | **Neon PostgreSQL** or **Supabase PostgreSQL** (Free tier) |
| **Email Service (`apps/email-service`)** | **Render** / **Fly.io** / **Railway** Node.js host supporting outbound TCP port 587 STARTTLS to `smtp.gmail.com` |
| **Private File Storage** | **Cloudflare R2** (10 GB/month Free tier) |

## 2. Deployment Sequence
1. Provision a Neon or Supabase PostgreSQL database (`DATABASE_URL`).
2. Apply reviewed SQL migrations in order:
   - `db/migrations/001_initial_schema.sql`
   - `db/migrations/002_seed_data.sql`
3. Create the first Super Administrator securely via SQL or `db/seed-dev.ts` (replacing default dev passwords immediately in staging/production).
4. Deploy `apps/email-service` to a Node.js host with outbound SMTP enabled; configure `EMAIL_SERVICE_SECRET`, `GMAIL_SMTP_HOST=smtp.gmail.com`, `GMAIL_SMTP_PORT=587`, `GMAIL_SMTP_USER`, and `GMAIL_SMTP_APP_PASSWORD` (Google 2-Step Verification + App Password).
5. Configure Cloudflare Workers secrets (`wrangler secret put ...`):
   `DATABASE_URL`, `JWT_SECRET`, `ATTACHMENT_SIGNING_SECRET`, `EMAIL_SERVICE_URL`, `EMAIL_SERVICE_SECRET`, `GCS_SUPPORT_EMAIL`, `GCS_MANAGEMENT_EMAIL`.
6. Deploy `apps/api` via `npx wrangler deploy` inside `apps/api`.
7. Deploy `apps/web` to Cloudflare Pages with `VITE_API_URL=https://api-helpdesk.goacourierservices.com`.
8. Run smoke tests: submit a test complaint, verify `GCS-YYYY-000001` creation, verify both customer & internal Gmail SMTP emails, verify employee login, OTP tracking, and RBAC checks.

## 3. Backup & Recovery Policy (SRS Section 24.5)
- **Proposed RPO:** 24 hours or better | **Proposed RTO:** 8 business hours or better.
- **Daily Independent Database Backup:** Run automated encrypted `pg_dump` via GitHub Actions (free tier) or an independent backup runner to encrypted off-provider storage (e.g., encrypted S3/R2/B2 bucket):
  ```bash
  pg_dump "$DATABASE_URL" --format=custom --no-owner | gpg --symmetric --cipher-algo AES256 -o "gcs-helpdesk-$(date +%F).dump.gpg"
  ```
- **Weekly Restoration Verification:** Restore the latest encrypted `.dump.gpg` into an isolated staging PostgreSQL instance every week and verify row counts on `tickets`, `customers`, `audit_logs`, and `ticket_sequences`.
- **Configuration & Source Control:** Track all migrations and code in the GCS-owned GitHub repository.
