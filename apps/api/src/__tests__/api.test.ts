import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApiApp } from '../createApp.js';
import { PGliteAdapter } from '../db/pgliteAdapter.js';
import { runMigrations } from '../db/migrate.js';
import { seedDemoData } from '../db/seedDemo.js';
import { getEnvDefaults } from '../lib/env.js';
import { MemoryStorage } from '../lib/storage.js';
import { getResolvedRetentionCutoff, runSlaAndLifecycleSweep } from '../services/slaService.js';
import { generateNextTicketNumber } from '../services/ticketNumberService.js';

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

    // Valid email OTP request & verify (OTP MUST NOT be returned in HTTP response)
    const otpReq = await app.request('/api/public/track/request-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticketNumber, contact: 'sameer@example.com' }),
    });
    expect(otpReq.status).toBe(200);
    const emailOtpRes = (await otpReq.json()) as Record<string, unknown>;
    const challengeId = emailOtpRes.challengeId as string;
    expect(emailOtpRes.channel).toBe('EMAIL');
    expect('devOtpPreview' in emailOtpRes).toBe(false);

    const emailNotif = await db.queryOne<{
      recipient_email: string;
      status: string;
      payload: { otpCode?: string; renderedBody?: string };
    }>(`SELECT recipient_email, status, payload FROM notifications WHERE idempotency_key = $1`, [
      `otp-${challengeId}`,
    ]);
    expect(emailNotif?.recipient_email).toBe('sameer@example.com');
    expect(emailNotif?.status).toBe('SENT');
    const emailOtpCode = emailNotif?.payload?.otpCode || '';
    expect(emailOtpCode).toMatch(/^\d{6}$/);
    expect(emailNotif?.payload?.renderedBody).toContain(emailOtpCode);

    // Valid mobile OTP request routes to WhatsApp without leaking OTP in HTTP payload
    const waLogSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    let waOtpCode = '';
    let waPayload: { challengeId: string; channel: string; maskedDestination: string };
    try {
      const waOtpReq = await app.request('/api/public/track/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticketNumber, contact: '9822112233' }),
      });
      expect(waOtpReq.status).toBe(200);
      const waRaw = (await waOtpReq.json()) as Record<string, unknown>;
      expect('devOtpPreview' in waRaw).toBe(false);
      waPayload = waRaw as { challengeId: string; channel: string; maskedDestination: string };
      expect(waPayload.channel).toBe('WHATSAPP');
      expect(waPayload.maskedDestination).toBe('+91 ******2233');

      const waCall = waLogSpy.mock.calls.find((args) =>
        String(args[0] ?? '').includes('[GCS WhatsApp Dev Sink]')
      );
      const match = String(waCall?.[0] ?? '').match(/OTP:\s*(\d{6})/);
      waOtpCode = match?.[1] ?? '';
      expect(waOtpCode).toMatch(/^\d{6}$/);
    } finally {
      waLogSpy.mockRestore();
    }

    const waVerify = await app.request('/api/public/track/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeId: waPayload.challengeId, otp: waOtpCode }),
    });
    expect(waVerify.status).toBe(200);

    const otpVerify = await app.request('/api/public/track/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeId, otp: emailOtpCode }),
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

  it('supports staff self-profile update and rejects duplicate email', async () => {
    const execToken = await loginAs('sneha@goacourierservices.com');
    const dirRes = await app.request('/api/staff/directory', { headers: { Authorization: `Bearer ${execToken}` } });
    const dir = (await dirRes.json()) as { departments: Array<{ id: string; name: string }> };
    const dept = dir.departments[0];

    const dupEmailRes = await app.request('/api/auth/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${execToken}` },
      body: JSON.stringify({ email: 'manager@goacourierservices.com' }),
    });
    expect(dupEmailRes.status).toBe(400);

    const updateRes = await app.request('/api/auth/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${execToken}` },
      body: JSON.stringify({
        fullName: 'Sneha Fernandes Updated',
        phone: '+91 98230 99887',
        designation: 'Senior Resolution Specialist',
        departmentId: dept.id,
      }),
    });
    expect(updateRes.status).toBe(200);
    const updatedBody = (await updateRes.json()) as {
      user: { fullName: string; phone: string | null; designation: string | null; departmentId: string | null };
    };
    expect(updatedBody.user.fullName).toBe('Sneha Fernandes Updated');
    expect(updatedBody.user.phone).toBe('+91 98230 99887');
    expect(updatedBody.user.designation).toBe('Senior Resolution Specialist');
    expect(updatedBody.user.departmentId).toBe(dept.id);

    const meRes = await app.request('/api/auth/me', { headers: { Authorization: `Bearer ${execToken}` } });
    expect(meRes.status).toBe(200);
    const meBody = (await meRes.json()) as { user: { fullName: string; designation: string } };
    expect(meBody.user.fullName).toBe('Sneha Fernandes Updated');
    expect(meBody.user.designation).toBe('Senior Resolution Specialist');

    // Restore original name cleanly
    await app.request('/api/auth/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${execToken}` },
      body: JSON.stringify({ fullName: 'Sneha Fernandes' }),
    });
  });

  it('downloads closure PDF, deletes resolved tickets manually, and auto-deletes prior-month resolved tickets after the 2nd with closure PDF', async () => {
    const mgrToken = await loginAs('manager@goacourierservices.com');
    const cfg = (await (await app.request('/api/public/config')).json()) as { categories: Array<{ id: string }> };

    // Verify calendar cutoff boundary in Asia/Kolkata:
    // March 2026 tickets remain on 2 Apr 2026 IST, and expire on 3 Apr 2026 IST.
    const april2 = new Date('2026-04-02T12:00:00+05:30');
    const april3 = new Date('2026-04-03T00:05:00+05:30');
    const marchTicket = new Date('2026-03-31T23:55:00+05:30');
    expect(marchTicket.getTime()).toBeGreaterThanOrEqual(getResolvedRetentionCutoff(april2, 'Asia/Kolkata').getTime());
    expect(marchTicket.getTime()).toBeLessThan(getResolvedRetentionCutoff(april3, 'Asia/Kolkata').getTime());

    // Year boundary: Dec 2026 ticket stays on 2 Jan 2027 IST and expires on 3 Jan 2027 IST.
    const decTicket = new Date('2026-12-20T15:00:00+05:30');
    expect(decTicket.getTime()).toBeGreaterThanOrEqual(
      getResolvedRetentionCutoff(new Date('2027-01-02T23:00:00+05:30'), 'Asia/Kolkata').getTime()
    );
    expect(decTicket.getTime()).toBeLessThan(
      getResolvedRetentionCutoff(new Date('2027-01-03T01:00:00+05:30'), 'Asia/Kolkata').getTime()
    );

    const createTicket = async (customerEmail: string, subject: string) => {
      const res = await app.request('/api/public/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: 'Kavita Kamat',
          phoneCountryCode: '+91',
          phone: '9822445566',
          email: customerEmail,
          categoryId: cfg.categories[0].id,
          subject,
          description: 'Testing manual deletion and monthly archival closure PDF flow.',
        }),
      });
      expect(res.status).toBe(201);
      return (await res.json()) as { ticketId: string; ticketNumber: string };
    };

    // 1. Unresolved ticket cannot be deleted via staff route
    const manual = await createTicket('kavita.manual@example.com', 'Manual delete test');
    const earlyDel = await app.request(`/api/staff/tickets/${manual.ticketId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${mgrToken}` },
    });
    expect(earlyDel.status).toBe(400);

    // Assign & resolve manual ticket
    const dir = (await (await app.request('/api/staff/directory', { headers: { Authorization: `Bearer ${mgrToken}` } })).json()) as {
      employees: Array<{ id: string; full_name: string }>;
    };
    const sneha = dir.employees.find((e) => e.full_name.includes('Sneha'))!;
    await app.request(`/api/staff/tickets/${manual.ticketId}/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${mgrToken}` },
      body: JSON.stringify({ assignedTo: sneha.id }),
    });
    const resolveManual = await app.request(`/api/staff/tickets/${manual.ticketId}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${mgrToken}` },
      body: JSON.stringify({
        resolutionCategory: 'Shipment delivered',
        resolutionDescription: 'Delivered and signed at Margao desk.',
        actionTaken: 'Confirmed recipient signature.',
      }),
    });
    expect(resolveManual.status).toBe(200);

    // Download closure PDF directly
    const pdfRes = await app.request(`/api/staff/tickets/${manual.ticketId}/closure-pdf`, {
      headers: { Authorization: `Bearer ${mgrToken}` },
    });
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get('content-type')).toContain('application/pdf');
    const pdfTextHead = new TextDecoder().decode((await pdfRes.arrayBuffer()).slice(0, 8));
    expect(pdfTextHead.startsWith('%PDF-')).toBe(true);

    // Delete resolved ticket manually -> sends closure PDF & removes ticket
    const manualDel = await app.request(`/api/staff/tickets/${manual.ticketId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${mgrToken}` },
    });
    expect(manualDel.status).toBe(200);
    const manualDelBody = (await manualDel.json()) as { ok: boolean; closurePdfSent: boolean };
    expect(manualDelBody.ok).toBe(true);
    expect(manualDelBody.closurePdfSent).toBe(true);

    const afterManualGet = await app.request(`/api/staff/tickets/${manual.ticketId}`, {
      headers: { Authorization: `Bearer ${mgrToken}` },
    });
    expect(afterManualGet.status).toBe(404);

    const manualClosureNotif = await db.queryOne<{
      status: string;
      payload: { attachments?: Array<{ filename: string; contentBase64: string }> };
    }>(
      `SELECT status, payload FROM notifications WHERE idempotency_key = $1`,
      [`close-pdf-${manual.ticketId}`]
    );
    expect(manualClosureNotif?.status).toBe('SENT');
    expect(manualClosureNotif?.payload?.attachments?.[0]?.filename).toBe(`${manual.ticketNumber}-closure-summary.pdf`);

    // 2. Auto-delete March resolved ticket on 3 Apr 2026 while preserving April resolved ticket
    const marchResolved = await createTicket('kavita.march@example.com', 'March resolved ticket');
    const aprilResolved = await createTicket('kavita.april@example.com', 'April resolved ticket');
    for (const id of [marchResolved.ticketId, aprilResolved.ticketId]) {
      await app.request(`/api/staff/tickets/${id}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${mgrToken}` },
        body: JSON.stringify({ assignedTo: sneha.id }),
      });
      await app.request(`/api/staff/tickets/${id}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${mgrToken}` },
        body: JSON.stringify({
          resolutionCategory: 'Issue clarified',
          resolutionDescription: 'Verified and closed out cleanly.',
          actionTaken: 'Updated shipment status.',
        }),
      });
    }

    await db.execute(`UPDATE tickets SET resolved_at = $2::timestamptz WHERE id = $1`, [
      marchResolved.ticketId,
      '2026-03-18T10:00:00+05:30',
    ]);
    await db.execute(`UPDATE tickets SET resolved_at = $2::timestamptz WHERE id = $1`, [
      aprilResolved.ticketId,
      '2026-04-01T11:00:00+05:30',
    ]);

    const env = getEnvDefaults({ APP_ENV: 'test', JWT_SECRET: 'test-jwt-secret-min-32-characters-long' });
    const sweepOnApril2 = await runSlaAndLifecycleSweep(db, env, {
      now: new Date('2026-04-02T18:00:00+05:30'),
    });
    expect(sweepOnApril2.autoDeleted).toBe(0);

    const sweepOnApril3 = await runSlaAndLifecycleSweep(db, env, {
      now: new Date('2026-04-03T09:30:00+05:30'),
    });
    expect(sweepOnApril3.autoDeleted).toBeGreaterThanOrEqual(1);

    const marchStillThere = await db.queryOne(`SELECT id FROM tickets WHERE id = $1`, [marchResolved.ticketId]);
    const aprilStillThere = await db.queryOne(`SELECT id FROM tickets WHERE id = $1`, [aprilResolved.ticketId]);
    expect(marchStillThere).toBeNull();
    expect(aprilStillThere).not.toBeNull();

    const marchPdfNotif = await db.queryOne<{
      status: string;
      payload: { attachments?: Array<{ filename: string; contentBase64: string }> };
    }>(
      `SELECT status, payload FROM notifications WHERE idempotency_key = $1`,
      [`close-pdf-${marchResolved.ticketId}`]
    );
    expect(marchPdfNotif?.status).toBe('SENT');
    expect(marchPdfNotif?.payload?.attachments?.[0]?.filename).toBe(
      `${marchResolved.ticketNumber}-closure-summary.pdf`
    );
  });

  it('sends direct WhatsApp and Email updates with Reference PDF and validates signed PDF link', async () => {
    const mgrToken = await loginAs('manager@goacourierservices.com');
    const cfg = (await (await app.request('/api/public/config')).json()) as { categories: Array<{ id: string }> };

    const createRes = await app.request('/api/public/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Nisha Naik',
        phoneCountryCode: '+91',
        phone: '9822998877',
        email: 'nisha.naik@example.com',
        trackingNumber: 'AWB-991122',
        categoryId: cfg.categories[0].id,
        subject: 'Out for delivery confirmation',
        description: 'Please share updated courier reference PDF.',
      }),
    });
    expect(createRes.status).toBe(201);
    const { ticketId, ticketNumber } = (await createRes.json()) as { ticketId: string; ticketNumber: string };

    // Add internal note to verify it is excluded from reference PDF
    await app.request(`/api/staff/tickets/${ticketId}/internal-notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${mgrToken}` },
      body: JSON.stringify({ note: 'INTERNAL_ONLY_DO_NOT_LEAK' }),
    });

    // Staff can download Reference PDF for open ticket
    const staffPdfRes = await app.request(`/api/staff/tickets/${ticketId}/reference-pdf`, {
      headers: { Authorization: `Bearer ${mgrToken}` },
    });
    expect(staffPdfRes.status).toBe(200);
    expect(staffPdfRes.headers.get('content-type')).toContain('application/pdf');
    const staffPdfBytes = new Uint8Array(await staffPdfRes.arrayBuffer());
    expect(new TextDecoder().decode(staffPdfBytes.slice(0, 5))).toBe('%PDF-');

    // Direct contact via BOTH Email + WhatsApp with PDF included
    const contactRes = await app.request(`/api/staff/tickets/${ticketId}/contact-customer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${mgrToken}` },
      body: JSON.stringify({
        channel: 'BOTH',
        subject: `Reference Summary for ${ticketNumber}`,
        message: 'Your parcel is out for delivery today. Please check the attached summary.',
        includePdf: true,
        recordInConversation: true,
      }),
    });
    expect(contactRes.status).toBe(200);
    const contactBody = (await contactRes.json()) as {
      ok: boolean;
      email: { queued: boolean; recipient: string; pdfAttached: boolean };
      whatsapp: { sent: boolean; provider: string; whatsappUrl: string; pdfUrl: string };
      pdfFilename: string;
      pdfUrl: string;
    };
    expect(contactBody.ok).toBe(true);
    expect(contactBody.email.queued).toBe(true);
    expect(contactBody.email.recipient).toBe('nisha.naik@example.com');
    expect(contactBody.email.pdfAttached).toBe(true);
    expect(contactBody.pdfFilename).toBe(`${ticketNumber}-reference-summary.pdf`);
    expect(contactBody.whatsapp.whatsappUrl).toContain('https://wa.me/919822998877?text=');

    // Verify notification record has PDF attached
    const directNotif = await db.queryOne<{
      event_type: string;
      status: string;
      payload: { attachments?: Array<{ filename: string }> };
    }>(
      `SELECT event_type, status, payload FROM notifications WHERE ticket_id = $1 AND event_type = 'DIRECT_CUSTOMER_EMAIL'`,
      [ticketId]
    );
    expect(directNotif?.status).toBe('SENT');
    expect(directNotif?.payload?.attachments?.[0]?.filename).toBe(`${ticketNumber}-reference-summary.pdf`);

    // Signed public PDF link works & invalid token is rejected
    const signedPath = new URL(contactBody.pdfUrl).pathname + new URL(contactBody.pdfUrl).search;
    const publicPdfRes = await app.request(signedPath);
    expect(publicPdfRes.status).toBe(200);
    expect(publicPdfRes.headers.get('content-type')).toContain('application/pdf');

    const badPublicPdfRes = await app.request(`/api/public/tickets/${ticketId}/reference-pdf?exp=9999999999&token=bad`);
    expect(badPublicPdfRes.status).toBe(403);
  });

  it('newly created employee sees all tickets across company just like Super Admin', async () => {
    const adminToken = await loginAs('admin@goacourierservices.com');
    const [cfg, dir] = await Promise.all([
      (await app.request('/api/public/config')).json() as Promise<{ categories: Array<{ id: string }> }>,
      (await app.request('/api/staff/directory', { headers: { Authorization: `Bearer ${adminToken}` } })).json() as Promise<{
        branches: Array<{ id: string; name: string }>;
      }>,
    ]);

    // Create an unassigned ticket
    const unassignedRes = await app.request('/api/public/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Rohan Shirodkar',
        phoneCountryCode: '+91',
        phone: '9822334455',
        email: 'rohan.shirodkar@example.com',
        categoryId: cfg.categories[0].id,
        subject: 'Unassigned customer inquiry',
        description: 'Checking that every employee can inspect unassigned complaints.',
      }),
    });
    expect(unassignedRes.status).toBe(201);
    const { ticketId: unassignedTicketId } = (await unassignedRes.json()) as { ticketId: string };

    // Create a brand-new employee account (default role SUPPORT_EXECUTIVE, assigned to a single branch)
    const createEmpRes = await app.request('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        employeeId: 'GCS-NEW-EMP-99',
        fullName: 'Priya Sawant',
        email: 'priya.sawant@goacourierservices.com',
        phone: '+919822556677',
        designation: 'Support Executive',
        branchId: dir.branches[0]?.id ?? null,
        password: 'EmployeePass@2026',
      }),
    });
    expect(createEmpRes.status).toBe(201);

    const empToken = await loginAs('priya.sawant@goacourierservices.com', 'EmployeePass@2026');

    const [adminDashRes, empDashRes, adminListRes, empListRes, empDetailRes] = await Promise.all([
      app.request('/api/staff/dashboard', { headers: { Authorization: `Bearer ${adminToken}` } }),
      app.request('/api/staff/dashboard', { headers: { Authorization: `Bearer ${empToken}` } }),
      app.request('/api/staff/tickets', { headers: { Authorization: `Bearer ${adminToken}` } }),
      app.request('/api/staff/tickets', { headers: { Authorization: `Bearer ${empToken}` } }),
      app.request(`/api/staff/tickets/${unassignedTicketId}`, { headers: { Authorization: `Bearer ${empToken}` } }),
    ]);

    expect(adminDashRes.status).toBe(200);
    expect(empDashRes.status).toBe(200);
    expect(adminListRes.status).toBe(200);
    expect(empListRes.status).toBe(200);
    expect(empDetailRes.status).toBe(200);

    const adminDash = (await adminDashRes.json()) as { counts: { total: number; new: number } };
    const empDash = (await empDashRes.json()) as { counts: { total: number; new: number } };
    expect(empDash.counts.total).toBe(adminDash.counts.total);
    expect(empDash.counts.new).toBe(adminDash.counts.new);

    const adminList = (await adminListRes.json()) as { tickets: Array<{ id: string }> };
    const empList = (await empListRes.json()) as { tickets: Array<{ id: string }> };
    expect(empList.tickets.map((t) => t.id)).toEqual(adminList.tickets.map((t) => t.id));
    expect(empList.tickets.some((t) => t.id === unassignedTicketId)).toBe(true);

    const detailBody = (await empDetailRes.json()) as { ticket: { id: string; customer_name: string } };
    expect(detailBody.ticket.id).toBe(unassignedTicketId);
    expect(detailBody.ticket.customer_name).toBe('Rohan Shirodkar');
  });

  it('rejects email OTP in production when no email delivery provider is configured', async () => {
    const prodEnv = getEnvDefaults({
      APP_ENV: 'production',
      JWT_SECRET: 'prod-jwt-secret-min-32-characters-long',
      ATTACHMENT_SIGNING_SECRET: 'prod-att-secret-min-32-characters-long',
    });
    const prodApp = createApiApp({
      getDb: () => db,
      getEnv: () => prodEnv,
      getStorage: () => new MemoryStorage(),
    });

    const cfg = (await (await prodApp.request('/api/public/config')).json()) as { categories: Array<{ id: string }> };
    const ticketRes = await prodApp.request('/api/public/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Prod Check Customer',
        phoneCountryCode: '+91',
        phone: '9822001122',
        email: 'prod.check@example.com',
        categoryId: cfg.categories[0].id,
        subject: 'Production OTP email check',
        description: 'Testing production OTP email requirement when SMTP is absent.',
      }),
    });
    expect(ticketRes.status).toBe(201);
    const { ticketNumber } = (await ticketRes.json()) as { ticketNumber: string };

    const otpRes = await prodApp.request('/api/public/track/request-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticketNumber, contact: 'prod.check@example.com' }),
    });
    expect(otpRes.status).toBe(503);
    const errBody = (await otpRes.json()) as Record<string, unknown>;
    expect('devOtpPreview' in errBody).toBe(false);
    expect(String(errBody.error)).toContain('Email verification service is not configured');
  });

  it('allows Super Admin to configure ticket start sequence with permission and collision checks', async () => {
    const adminToken = await loginAs('admin@goacourierservices.com');
    const execToken = await loginAs('sneha@goacourierservices.com');

    // Non-admin cannot change ticket sequence
    const forbiddenRes = await app.request('/api/admin/ticket-sequence', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${execToken}` },
      body: JSON.stringify({ nextSequence: 500 }),
    });
    expect(forbiddenRes.status).toBe(403);

    // Super Admin can inspect current ticket sequence info
    const cfgBeforeRes = await app.request('/api/admin/config', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(cfgBeforeRes.status).toBe(200);
    const cfgBefore = (await cfgBeforeRes.json()) as {
      categories: Array<{ id: string }>;
      ticketSequence: { year: number; prefix: string; nextSeq: number; maxExistingSeq: number };
    };
    expect(cfgBefore.ticketSequence.maxExistingSeq).toBeGreaterThanOrEqual(1);

    // Setting a sequence <= maxExistingSeq must be rejected to prevent duplicate ticket numbers
    const collisionRes = await app.request('/api/admin/ticket-sequence', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        year: cfgBefore.ticketSequence.year,
        nextSequence: cfgBefore.ticketSequence.maxExistingSeq,
      }),
    });
    expect(collisionRes.status).toBe(400);

    // Configure starting sequence to 500 and apply to future years
    const updateRes = await app.request('/api/admin/ticket-sequence', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        year: cfgBefore.ticketSequence.year,
        prefix: 'GCS',
        nextSequence: 500,
        applyToFutureYears: true,
      }),
    });
    expect(updateRes.status).toBe(200);
    const updated = (await updateRes.json()) as { nextSeq: number; nextTicketPreview: string };
    expect(updated.nextSeq).toBe(500);
    expect(updated.nextTicketPreview).toBe(`GCS-${cfgBefore.ticketSequence.year}-000500`);

    // Next two customer complaints must start at 000500 and increment sequentially
    const t1Res = await app.request('/api/public/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Sequence Customer One',
        phoneCountryCode: '+91',
        phone: '9822990011',
        email: 'seq1@example.com',
        categoryId: cfgBefore.categories[0].id,
        subject: 'Start sequence verification one',
        description: 'Testing custom starting sequence number generation.',
      }),
    });
    expect(t1Res.status).toBe(201);
    const t1 = (await t1Res.json()) as { ticketNumber: string };
    expect(t1.ticketNumber).toBe(`GCS-${cfgBefore.ticketSequence.year}-000500`);

    const t2Res = await app.request('/api/public/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Sequence Customer Two',
        phoneCountryCode: '+91',
        phone: '9822990022',
        email: 'seq2@example.com',
        categoryId: cfgBefore.categories[0].id,
        subject: 'Start sequence verification two',
        description: 'Testing sequential increment after custom start sequence.',
      }),
    });
    expect(t2Res.status).toBe(201);
    const t2 = (await t2Res.json()) as { ticketNumber: string };
    expect(t2.ticketNumber).toBe(`GCS-${cfgBefore.ticketSequence.year}-000501`);

    // A future year with no row yet also starts at 500 when applyToFutureYears is enabled
    const futureTicketNum = await generateNextTicketNumber(db, new Date('2028-06-15T10:00:00Z'), 'Asia/Kolkata');
    expect(futureTicketNum).toBe('GCS-2028-000500');
  });
});
