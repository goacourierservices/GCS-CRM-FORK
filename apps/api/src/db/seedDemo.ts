import type { DbClient } from './types.js';
import { hashPassword } from '../lib/crypto.js';
import { calculateSlaDeadlines } from '../services/slaService.js';

/**
 * Seeds idempotent development/UAT accounts across all 4 employee roles + sample tickets
 * so evaluators can test every portal and UAT scenario immediately.
 */
export async function seedDemoData(db: DbClient): Promise<void> {
  const existingUsers = await db.queryOne<{ cnt: string }>(`SELECT COUNT(*) AS cnt FROM profiles`);
  if (Number(existingUsers?.cnt ?? 0) > 0) return;

  const passwordHash = await hashPassword('GcsHelpdesk@2026');

  const roles = await db.query<{ id: string; code: string }>(`SELECT id, code FROM roles`);
  const roleMap = new Map(roles.map((r) => [r.code, r.id]));

  const branches = await db.query<{ id: string; name: string }>(`SELECT id, name FROM branches`);
  const branchMap = new Map(branches.map((b) => [b.name, b.id]));

  const depts = await db.query<{ id: string; name: string }>(`SELECT id, name FROM departments`);
  const deptMap = new Map(depts.map((d) => [d.name, d.id]));

  const users = [
    {
      employeeId: 'GCS-ADM-001',
      fullName: 'Aarav Naik (Super Admin)',
      email: 'admin@goacourierservices.com',
      phone: '+919822000001',
      roleCode: 'SUPER_ADMIN',
      branch: 'Margao',
      dept: 'Management',
      designation: 'System Administrator',
    },
    {
      employeeId: 'GCS-MGR-001',
      fullName: 'Priya Dessai (Support Manager)',
      email: 'manager@goacourierservices.com',
      phone: '+919822000002',
      roleCode: 'SUPPORT_MANAGER',
      branch: 'Porvorim',
      dept: 'Customer Support',
      designation: 'Head of Customer Support',
    },
    {
      employeeId: 'GCS-BM-001',
      fullName: 'Rohan Kamat (Margao Branch Manager)',
      email: 'margao.bm@goacourierservices.com',
      phone: '+919822000003',
      roleCode: 'BRANCH_MANAGER',
      branch: 'Margao',
      dept: 'Pickup & Delivery',
      designation: 'Branch Manager - Margao',
    },
    {
      employeeId: 'GCS-EXE-001',
      fullName: 'Sneha Fernandes (Support Executive)',
      email: 'sneha@goacourierservices.com',
      phone: '+919822000004',
      roleCode: 'SUPPORT_EXECUTIVE',
      branch: 'Margao',
      dept: 'Customer Support',
      designation: 'Customer Support Executive',
    },
    {
      employeeId: 'GCS-EXE-002',
      fullName: 'Vikram Sawant (Mumbai Executive)',
      email: 'vikram@goacourierservices.com',
      phone: '+919822000005',
      roleCode: 'SUPPORT_EXECUTIVE',
      branch: 'Mumbai',
      dept: 'Domestic Courier',
      designation: 'Operations Executive',
    },
  ];

  const insertedIds = new Map<string, string>();
  for (const u of users) {
    const row = await db.queryOne<{ id: string }>(
      `INSERT INTO profiles (employee_id, full_name, email, phone, password_hash, role_id, branch_id, department_id, designation)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (email) DO NOTHING
       RETURNING id`,
      [
        u.employeeId,
        u.fullName,
        u.email,
        u.phone,
        passwordHash,
        roleMap.get(u.roleCode),
        branchMap.get(u.branch) ?? null,
        deptMap.get(u.dept) ?? null,
        u.designation,
      ]
    );
    if (row) insertedIds.set(u.email, row.id);
  }

  // Seed 2 realistic sample tickets
  const catDelay = await db.queryOne<{ id: string }>(`SELECT id FROM categories WHERE name = 'Shipment Delay'`);
  const catDamage = await db.queryOne<{ id: string }>(`SELECT id FROM categories WHERE name = 'Damaged Shipment'`);
  if (!catDelay || !catDamage) return;

  const cust1 = await db.queryOne<{ id: string }>(
    `INSERT INTO customers (full_name, phone_country_code, phone_number, full_phone, email)
     VALUES ('Nikhil Shirodkar', '+91', '9823112233', '+919823112233', 'nikhil.customer@example.com')
     ON CONFLICT (email, full_phone) DO UPDATE SET full_name = EXCLUDED.full_name
     RETURNING id`
  );

  const deadlines1 = await calculateSlaDeadlines(db, 'HIGH', new Date());
  await db.execute(`INSERT INTO ticket_sequences (year, last_seq) VALUES (2026, 2) ON CONFLICT (year) DO UPDATE SET last_seq = GREATEST(ticket_sequences.last_seq, 2)`);

  const snehaId = insertedIds.get('sneha@goacourierservices.com') ?? null;
  const margaoId = branchMap.get('Margao') ?? null;
  const mumbaiId = branchMap.get('Mumbai') ?? null;

  const t1 = await db.queryOne<{ id: string }>(
    `INSERT INTO tickets (
       ticket_number, customer_id, tracking_number, category_id, subject, description,
       priority, status, branch_id, department_id, assigned_to, first_response_due_at, due_at
     ) VALUES (
       'GCS-2026-000001', $1, 'BD-99887766', $2,
       'Urgent documents delayed between Margao and Mumbai',
       'Booked legal documents on Monday from Margao branch. Tracking has not moved past Pune hub for 48 hours.',
       'HIGH', 'IN_PROGRESS', $3, $4, $5, $6, $7
     ) ON CONFLICT (ticket_number) DO NOTHING RETURNING id`,
    [cust1!.id, catDelay.id, margaoId, deptMap.get('Domestic Courier'), snehaId, deadlines1.firstResponseDueAt.toISOString(), deadlines1.dueAt.toISOString()]
  );

  if (t1) {
    await db.execute(
      `INSERT INTO status_history (ticket_id, from_status, to_status, changed_by_type, changed_by_name, reason)
       VALUES ($1, NULL, 'NEW', 'CUSTOMER', 'Nikhil Shirodkar', 'Complaint submitted'),
              ($1, 'NEW', 'IN_PROGRESS', 'EMPLOYEE', 'Priya Dessai (Support Manager)', 'Assigned to Margao hub')`,
      [t1.id]
    );
    await db.execute(
      `INSERT INTO internal_notes (ticket_id, author_id, note) VALUES ($1, $2, 'Internal check: Blue Dart manifest delayed due to highway diversion.')`,
      [t1.id, snehaId]
    );
  }

  const deadlines2 = await calculateSlaDeadlines(db, 'NORMAL', new Date());
  await db.queryOne(
    `INSERT INTO tickets (
       ticket_number, customer_id, tracking_number, category_id, subject, description,
       priority, status, branch_id, first_response_due_at, due_at
     ) VALUES (
       'GCS-2026-000002', $1, 'GCS-TRK-4455', $2,
       'Outer carton crushed on arrival at Mumbai',
       'The outer packaging box arrived wet and crushed. Please inspect POD and advise next steps.',
       'NORMAL', 'NEW', $3, $4, $5
     ) ON CONFLICT (ticket_number) DO NOTHING`,
    [cust1!.id, catDamage.id, mumbaiId, deadlines2.firstResponseDueAt.toISOString(), deadlines2.dueAt.toISOString()]
  );

  console.log('[GCS Seed] Demo staff accounts and sample tickets ready.');
}
