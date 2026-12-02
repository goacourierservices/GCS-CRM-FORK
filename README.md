# GCS Helpdesk — Goa Courier Services™ (Version 1.0)

> **Every Issue Matters. Every Ticket Tracked.**  
> Centralized Customer Complaint Management & Resolution System built 100% with free & open-source tools and free-tier-ready cloud infrastructure.
>
> **Live Deployment:** https://gcs-crm-fork.vercel.app/

---

## Architecture (Free Tools Stack)

| Layer | Technology | Free Local / Free-Tier Cloud |
| :--- | :--- | :--- |
| **Frontend** | React + Vite + TypeScript + Tailwind CSS + Lucide | Cloudflare Pages (Free) / Vite dev |
| **Backend API** | Hono + TypeScript (Worker + Node dual runtime) | Cloudflare Workers (Free) / Node 24 |
| **Database** | PostgreSQL 15+ (24-table relational schema) | Embedded **PGlite** locally; **Neon** or **Supabase** PostgreSQL (Free tier) in staging/prod |
| **Email Service** | Separate Node.js + **Nodemailer** (`smtp.gmail.com:587` STARTTLS) | Gmail App Password + Render / Fly.io / Railway / VPS |
| **File Storage** | Private object storage with HMAC-signed URLs & magic-byte validation | Local `./data/uploads` locally; **Cloudflare R2** (10 GB Free) or Supabase Storage in prod |
| **Exports** | Excel (`.xlsx` via ExcelJS), CSV, PDF (`jsPDF`) | Built-in open source |
| **Testing** | Vitest + Playwright | Built-in open source |

---

## Quick Start (Zero-Cost Local Run)

1. **Install dependencies**
   ```bash
   npm install
   ```
2. **Configure environment (optional for local run)**
   Copy `.env.example` to `.env` if you want to customize Gmail SMTP or `DATABASE_URL`.  
   Out of the box, leaving `DATABASE_URL` empty starts embedded PostgreSQL (**PGlite**) automatically in `./data/pglite`, runs all migrations & seed data, and uses Nodemailer's local transport for safe email testing.
3. **Start API, Email Service, and Web UI**
   ```bash
   npm run dev
   ```
   - Customer Portal: http://localhost:5173
   - Staff / Management / Admin Portal: http://localhost:5173/staff/login
   - Backend API: http://localhost:8787/api/health
   - Email Microservice: http://localhost:8788/health

### Development Demo Staff Accounts
All seeded dev accounts use password **`GcsHelpdesk@2026`**:
- **Super Administrator:** `admin@goacourierservices.com`
- **Support Manager:** `manager@goacourierservices.com`
- **Branch Manager (Margao):** `margao.bm@goacourierservices.com`
- **Support Executive (Margao):** `sneha@goacourierservices.com`

---

## Testing

```bash
# Run Unit, Integration & Security Tests (Vitest)
npm test

# Run End-to-End Browser Tests (Playwright)
npm run test:e2e

# Typecheck & Production Build
npm run typecheck
npm run build
```

---

## Documentation Deliverables (SRS Section 29)
- [API and Database Documentation](docs/API_AND_DATABASE.md)
- [Deployment, Backup & Recovery Guide](docs/DEPLOYMENT_AND_BACKUP.md)
- [Administrator, Employee & Customer User Guide](docs/USER_GUIDE.md)
- [Test Plan & UAT Traceability Matrix](docs/TEST_PLAN.md)
