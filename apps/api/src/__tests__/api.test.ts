import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiApp } from '../createApp.js';
import { PGliteAdapter } from '../db/pgliteAdapter.js';
import { runMigrations } from '../db/migrate.js';
import { seedDemoData } from '../db/seedDemo.js';
import { getEnvDefaults } from '../lib/env.js';
import { MemoryStorage } from '../lib/storage.js';

describe('GCS Helpdesk API Integration & Security Tests (SRS 26.2, 26.4 & 27)', () => {
  let db: PGliteAdapter;
  let app: ReturnType<typeof createApiApp>;

  beforeAll(async () => {
    db = await PGliteAdapter.create(); // in-memory embedded PostgreSQL
    await runMigrations(db);
    await seedDemoData(db);
    const env = getEnvDefaults({ APP_ENV: 'test', JWT_SECRET: 'test-jwt-secret-min-32-characters-long' });
    const storage = new MemoryStorage();
    app = createApiApp({
      getDb: () => db,
      getEnv: () => env,
      getStorage: () => storage,
    });
  });

  afterAll(async () => {
    await db.close();
  });

  async function loginAs(email: string, password = 'GcsHelpdesk@2026'): Promise<string> {
    const res = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { token: string };
    return body.token;
  }

  it('UAT-01..04 & Attachments: submits complaint with valid PDF, generates unique ticket number, queues emails, rejects spoofed file', async () => {
    const cfgRes = await app.request('/api/public/config');
    expect(cfgRes.status).toBe(200);
    const cfg = (await cfgRes.json()) as { categories: Array<{ id: string; name: string }> };
    const categoryId = cfg.categories[0].id;

    // 1. Spoofed attachment (text pretending to be .jpg) must be rejected
    const badForm = new FormData();
    badForm.append('customerName', 'Rhea Gonsalves');
    badForm.append('phoneCountryCode', '+91');
    badForm.append('phone', '9823445566');
    badForm.append('email', 'rhea@example.com');
    badForm.append('categoryId', categoryId);
    badForm.append('subject', 'Delayed parcel from Panjim');
    badForm.append('description', 'My urgent courier has not arrived for 3 days.');
    badForm.append('attachments', new File([new TextEncoder().encode('NOT_A_REAL_JPG')], 'fake.jpg', { type: 'image/jpeg' }));

    const badRes = await app.request('/api/public/tickets', { method: 'POST', body: badForm });
    expect(badRes.status).toBe(400);

    // 2. Valid PDF submission succeeds
    const goodForm = new FormData();
    goodForm.append('customerName', 'Rhea Gonsalves');
    goodForm.append('phoneCountryCode', '+91');
    goodForm.append('phone', '9823445566');
    goodForm.append('email', 'rhea@example.com');
    goodForm.append('trackingNumber', 'AWB-776655');
    goodForm.append('categoryId', categoryId);
    goodForm.append('subject', 'Delayed parcel from Panjim');
    goodForm.append('description', 'My urgent courier has not arrived for 3 days.');
    goodForm.append('attachments', new File([new TextEncoder().encode('%PDF-1.4\n%test')], 'receipt.pdf', { type: 'application/pdf' }));

    const res = await app.request('/api/public/tickets', { method: 'POST', body: goodForm });
    expect(res.status).toBe(201);
    const created = (await res.json()) as { ticketId: string; ticketNumber: string; attachments: Array<{ id: string }> };
    expect(created.ticketNumber).toMatch(/^GCS-2026-\d{6}$/);
    expect(created.attachments).toHaveLength(1);

    // Verify customer acknowledgement & internal new-ticket notifications queued
    const notifs = await db.query<{ event_type: string; recipient_email: string }>(
      `SELECT event_type, recipient_email FROM notifications WHERE ticket_id = $1`,
      [created.ticketId]
    );
    expect(notifs.some((n) => n.recipient_email === 'rhea@example.com')).toBe(true);
    expect(notifs.some((n) => n.recipient_email === 'support@goacourierservices.com')).toBe(true);
  });

  it('UAT-05..11 & Security: employee workflow, internal note isolation, OTP tracking, resolution & feedback', async () => {
    const mgrToken = await loginAs('manager@goacourierservices.com');
    const execToken = await loginAs('sneha@goacourierservices.com');

    // Create fresh ticket via JSON
    const cfg = (await (await app.request('/api/public/config')).json()) as { categories: Array<{ id: string }> };
    const createRes = await app.request('/api/public/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Sameer Desai',
        phoneCountryCode: '+91',
        phone: '9822112233',
        email: 'sameer@example.com',
        categoryId: cfg.categories[0].id,
        subject: 'Missing POD document',
        description: 'Need proof of delivery for shipment delivered yesterday.',
      }),
    });
    expect(createRes.status).toBe(201);
    const { ticketId, ticketNumber } = (await createRes.json()) as { ticketId: string; ticketNumber: string };

    // Security: Executive cannot assign tickets or access admin users
    const execAssignAttempt = await app.request(`/api/staff/tickets/${ticketId}/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${execToken}` },
      body: JSON.stringify({ assignedTo: '00000000-0000-0000-0000-000000000000' }),
    });
    expect(execAssignAttempt.status).toBe(403);

    const execAdminAttempt = await app.request('/api/admin/users', {
      headers: { Authorization: `Bearer ${execToken}` },
    });
    expect(execAdminAttempt.status).toBe(403);

    // Manager assigns ticket to Sneha (Support Executive)
    const dirRes = await app.request('/api/staff/directory', { headers: { Authorization: `Bearer ${mgrToken}` } });
    const dir = (await dirRes.json()) as { employees: Array<{ id: string; full_name: string }> };
    const sneha = dir.employees.find((e) => e.full_name.includes('Sneha'))!;

    const assignRes = await app.request(`/api/staff/tickets/${ticketId}/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${mgrToken}` },
      body: JSON.stringify({ assignedTo: sneha.id, remarks: 'Check Margao POD' }),
    });
    expect(assignRes.status).toBe(200);

    // Executive adds internal note (MUST NEVER be visible to customer) + public update + investigation
    const noteRes = await app.request(`/api/staff/tickets/${ticketId}/internal-notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${execToken}` },
      body: JSON.stringify({ note: 'SECRET_INTERNAL_PARTNER_ISSUE: Driver misplaced slip' }),
    });
    expect(noteRes.status).toBe(200);

    // Security: Executive cannot jump directly to CLOSED without resolution
    const illegalClose = await app.request(`/api/staff/tickets/${ticketId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${execToken}` },
      body: JSON.stringify({ status: 'CLOSED' }),
    });
    expect(illegalClose.status).toBe(403);

    // Executive resolves ticket
    const resolveRes = await app.request(`/api/staff/tickets/${ticketId}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${execToken}` },
      body: JSON.stringify({
        resolutionCategory: 'Shipment delivered',
        resolutionDescription: 'POD retrieved and shared with customer.',
        actionTaken: 'Obtained signed POD copy from Margao hub.',
      }),
    });
    expect(resolveRes.status).toBe(200);

    // Customer tracks via OTP (Wrong contact rejected)
    const badOtpReq = await app.request('/api/public/track/request-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticketNumber, contact: 'attacker@example.com' }),
    });
    expect(badOtpReq.status).toBe(404);

    // Valid email OTP request & verify
    const otpReq = await app.request('/api/public/track/request-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticketNumber, contact: 'sameer@example.com' }),
    });
    expect(otpReq.status).toBe(200);
    const { challengeId, channel: emailChannel, devOtpPreview } = (await otpReq.json()) as {
      challengeId: string;
      channel: string;
      devOtpPreview: string;
    };
    expect(emailChannel).toBe('EMAIL');

    // Valid mobile OTP request routes to WhatsApp
    const waOtpReq = await app.request('/api/public/track/request-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticketNumber, contact: '9822112233' }),
    });
    expect(waOtpReq.status).toBe(200);
    const waPayload = (await waOtpReq.json()) as {
      challengeId: string;
      channel: string;
      maskedDestination: string;
      devOtpPreview: string;
    };
    expect(waPayload.channel).toBe('WHATSAPP');
    expect(waPayload.maskedDestination).toBe('+91 ******2233');

    const waVerify = await app.request('/api/public/track/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeId: waPayload.challengeId, otp: waPayload.devOtpPreview }),
    });
    expect(waVerify.status).toBe(200);

    const otpVerify = await app.request('/api/public/track/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeId, otp: devOtpPreview }),
    });
    expect(otpVerify.status).toBe(200);
    const { token: custToken } = (await otpVerify.json()) as { token: string };

    const trackView = await app.request('/api/public/track/ticket', {
      headers: { Authorization: `Bearer ${custToken}` },
    });
    expect(trackView.status).toBe(200);
    const rawText = await trackView.text();
    // Internal note MUST NOT appear in customer response (UAT-08)
    expect(rawText).not.toContain('SECRET_INTERNAL_PARTNER_ISSUE');
    expect(rawText).toContain('POD retrieved and shared with customer.');

    // Customer submits feedback
    const fbRes = await app.request('/api/public/track/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${custToken}` },
      body: JSON.stringify({ resolvedConfirmed: true, rating: 5, comments: 'Quick turnaround' }),
    });
    expect(fbRes.status).toBe(200);
  });

  it('UAT-13 & UAT-15: prompt revocation on employee deactivation and management CSV/Excel/PDF exports', async () => {
    const adminToken = await loginAs('admin@goacourierservices.com');
    const execToken = await loginAs('vikram@goacourierservices.com');

    // Verify exec works before deactivation
    const beforeMe = await app.request('/api/auth/me', { headers: { Authorization: `Bearer ${execToken}` } });
    expect(beforeMe.status).toBe(200);
    const { user } = (await beforeMe.json()) as { user: { id: string } };

    // Admin deactivates Vikram
    const deactRes = await app.request(`/api/admin/users/${user.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ accountStatus: 'DEACTIVATED' }),
    });
    expect(deactRes.status).toBe(200);

    // Existing JWT is immediately revoked! (SRS Section 2.2)
    const afterMe = await app.request('/api/auth/me', { headers: { Authorization: `Bearer ${execToken}` } });
    expect(afterMe.status).toBe(401);

    // Management exports (CSV, XLSX, PDF)
    for (const fmt of ['csv', 'xlsx', 'pdf']) {
      const expRes = await app.request(`/api/management/reports/export?type=branches&format=${fmt}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(expRes.status).toBe(200);
      const buf = await expRes.arrayBuffer();
      expect(buf.byteLength).toBeGreaterThan(50);
    }
  });

  it('Admin Portal: edits employee email/password, deletes user, and cleans up dummy data keeping 1 ticket', async () => {
    const adminToken = await loginAs('admin@goacourierservices.com');

    const usersRes = await app.request('/api/admin/users', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(usersRes.status).toBe(200);
    // 1. Create a real employee account (without passing roleId)
    const createRes = await app.request('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        employeeId: 'GCS-REAL-001',
        fullName: 'Real Employee',
        email: 'real.staff@goacourierservices.com',
        phone: '+919822998877',
        designation: 'Desk Lead',
        password: 'InitialPassword@2026',
      }),
    });
    expect(createRes.status).toBe(201);
    const { id: createdUserId } = (await createRes.json()) as { id: string };

    // 2. Super Admin adjusts email, name & resets password
    const patchRes = await app.request(`/api/admin/users/${createdUserId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        email: 'updated.staff@goacourierservices.com',
        fullName: 'Updated Real Employee',
        newPassword: 'UpdatedPassword@2026',
      }),
    });
    expect(patchRes.status).toBe(200);

    // Verify new credentials sign in cleanly
    const newLoginToken = await loginAs('updated.staff@goacourierservices.com', 'UpdatedPassword@2026');
    expect(newLoginToken.length).toBeGreaterThan(20);

    // 3. Delete created user
    const delUserRes = await app.request(`/api/admin/users/${createdUserId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(delUserRes.status).toBe(200);

    // 4. Clean up dummy data keeping 1 sample ticket
    const cleanupRes = await app.request('/api/admin/cleanup-dummy-data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ keepOneTicket: true, removeDemoStaff: false }),
    });
    expect(cleanupRes.status).toBe(200);

    const remainingRes = await app.request('/api/admin/tickets', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(remainingRes.status).toBe(200);
    const { tickets } = (await remainingRes.json()) as { tickets: Array<{ id: string }> };
    expect(tickets).toHaveLength(1);
  });
});
