# Deployment, Backup & Recovery Guide — GCS Helpdesk v1.0

## Option A: Free Single-Service Deployment on Render (Recommended — Free Env Vars + Direct Gmail SMTP)

Unlike serverless platforms that restrict environment variables or outbound SMTP TCP connections, **Render Free Web Services** support unlimited free environment variables, Node.js 22+, and outbound STARTTLS (`smtp.gmail.com:587`) out of the box.

1. **Free Database (Neon or Supabase PostgreSQL):**
   - Create a free project on [Neon](https://neon.tech) or [Supabase](https://supabase.com) and copy your `DATABASE_URL` (`postgresql://...?sslmode=require`).
   - *(Note: On initial boot, `node-server.ts` automatically runs `001_initial_schema.sql` and `002_seed_data.sql` against `DATABASE_URL`!)*
2. **Deploy via Blueprint (`render.yaml`):**
   - Sign in to [Render](https://dashboard.render.com) with GitHub.
   - Click **New + → Blueprint**, select `vancyferns/GCS-HR`, and apply [render.yaml](../../render.yaml).
   - Render automatically generates `JWT_SECRET` and `ATTACHMENT_SIGNING_SECRET`, binds `PORT` and `RENDER_EXTERNAL_URL`, and prompts you for:
     - `DATABASE_URL` (your Neon/Supabase Postgres URL)
     - `GMAIL_SMTP_USER` (your Gmail address)
     - `GMAIL_SMTP_APP_PASSWORD` (16-char Google App Password)
     - `GCS_SUPPORT_EMAIL` & `GCS_MANAGEMENT_EMAIL`
3. **Verify Live App:**
   - Open `https://<your-service>.onrender.com/api/health` and confirm `database: "postgresql"` and `email: "gmail-smtp-direct"`.
   - Set `SEED_DEMO_DATA=false` after initial setup and change default demo passwords immediately.

---

## Option B: Free Docker Hosting (Koyeb Free Tier / Fly.io / Hugging Face Spaces)

The included [Dockerfile](../../Dockerfile) packages the API + built React frontend into a single container listening on `PORT` (default `8787`), supporting all environment variables from `.env.example`.

---

## Option C: Cloudflare Pages + Cloudflare Workers + Separate Node Email Service (SRS Section 24)

| Component | Free-Tier Host |
| :--- | :--- |
| **Frontend (`apps/web`)** | **Cloudflare Pages** — Build cmd: `npm run build --workspace=@gcs/web`, Output: `apps/web/dist` |
| **Backend API (`apps/api`)** | **Cloudflare Workers** (`apps/api/wrangler.toml`) + Cron Trigger `*/10 * * * *` |
| **Database** | **Neon PostgreSQL** or **Supabase PostgreSQL** |
| **Email Service (`apps/email-service`)** | **Render** / **Koyeb** Node.js host supporting outbound TCP port 587 STARTTLS to `smtp.gmail.com` |
| **Private File Storage** | **Cloudflare R2** (10 GB/month Free tier) |

---

## Backup & Recovery Policy (SRS Section 24.5)
- **Proposed RPO:** 24 hours or better | **Proposed RTO:** 8 business hours or better.
- **Daily Independent Database Backup:** Run automated encrypted `pg_dump` via GitHub Actions to encrypted off-provider storage:
  ```bash
  pg_dump "$DATABASE_URL" --format=custom --no-owner | gpg --symmetric --cipher-algo AES256 -o "gcs-helpdesk-$(date +%F).dump.gpg"
  ```
- **Weekly Restoration Verification:** Restore the latest encrypted `.dump.gpg` into an isolated staging PostgreSQL instance every week and verify row counts on `tickets`, `customers`, `audit_logs`, and `ticket_sequences`.
