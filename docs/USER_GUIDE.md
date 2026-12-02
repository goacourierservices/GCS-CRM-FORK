# User Guide — GCS Helpdesk v1.0

## 1. Customer Guide
- **Raise a Complaint:** Visit `/raise-complaint`. Fill in your name, mobile number (with country code), email address, optional shipment tracking number, complaint category & subcategory, subject, description (10–5,000 chars), and optional supporting documents (JPG/PNG/PDF, max 5 files, 5 MB each). Submit to receive your unique ticket number (`GCS-YYYY-000001`).
- **Track Complaint:** Visit `/track`, enter your ticket number and registered email or mobile number, and verify with the 6-digit OTP sent to your email.
- **Reply, Upload Evidence, Reopen & Feedback:** After OTP verification, reply to information requests, attach additional documents, request reopening if a `RESOLVED` issue persists, and rate support (1–5 stars).

## 2. Support Executive & Branch Manager Guide
- **Sign In:** Go to `/staff/login` with your individual GCS employee credentials.
- **Dashboard & Queue:** Click any dashboard KPI card to filter tickets. Use search & 7 filters (status, priority, category, branch, department, assignee, date range).
- **Investigate & Communicate:**
  - Use **Public Comments** (`Update` or `Information Request`) for customer-visible messages.
  - Use **Internal Notes** for staff/partner-only notes (never visible to customers).
  - Log **Investigations** and set a **Next Follow-up Date**; mark follow-ups complete explicitly with an outcome.
  - Track external couriers under **Courier Partner** (`Pending` / `Responded` / `Resolved`).
  - Submit **Resolution** with mandatory Resolution Category, Description, and Action Taken.

## 3. Management & Administrator Guide
- **Management Portal (`/management`):** Monitor SLA breaches, category volumes, flagged negative feedback, branch/employee/partner reports (with priority-weighted workload scores), and export CSV, Excel (`.xlsx`), or PDF reports.
- **Administration (`/admin`):** Create employee accounts, deactivate/reactivate accounts (immediately revoking active sessions), configure branches, departments, categories, SLA policies, holidays, email templates, resend failed emails, and inspect security audit logs.
