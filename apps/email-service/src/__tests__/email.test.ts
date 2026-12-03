import { describe, expect, it } from 'vitest';
import { createEmailServiceApp } from '../index.js';
import { wrapEmailHtml } from '../templates.js';

describe('Email Microservice (SRS Section 5 & 23.1)', () => {
  it('escapes HTML in email body to prevent XSS in emails', () => {
    const html = wrapEmailHtml('Test <script>alert(1)</script>', 'Hello <b>Customer</b>');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&lt;b&gt;Customer&lt;/b&gt;');
  });

  it('converts escaped newlines into HTML paragraphs, detail tables, and clickable links', () => {
    const body =
      'Dear Aarav,\\n\\nTicket Number: GCS-2026-000001\\nSubject: Delay\\n\\nTrack here: https://helpdesk.goacourierservices.com/track?ticket=GCS-2026-000001';
    const html = wrapEmailHtml('Registered', body);
    expect(html).not.toContain('\\n');
    expect(html).toContain('<table');
    expect(html).toContain('>Ticket Number<');
    expect(html).toContain('href="https://helpdesk.goacourierservices.com/track?ticket=GCS-2026-000001"');
  });

  it('rejects unauthorized requests and deduplicates idempotent sends', async () => {
    const app = createEmailServiceApp({
      secret: 'test-secret-123',
      smtpHost: 'smtp.gmail.com',
      smtpPort: 587,
      senderName: 'GCS Helpdesk',
    });

    const unauth = await app.request('/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: 'a@b.com', subject: 'Hi', text: 'Test' }),
    });
    expect(unauth.status).toBe(401);

    const first = await app.request('/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Email-Service-Secret': 'test-secret-123',
        'X-Idempotency-Key': 'idem-key-1',
      },
      body: JSON.stringify({ to: 'cust@example.com', subject: 'Registered', text: 'Ticket GCS-2026-000001' }),
    });
    expect(first.status).toBe(200);
    const firstBody = (await first.json()) as { ok: boolean; deduplicated?: boolean };
    expect(firstBody.ok).toBe(true);
    expect(firstBody.deduplicated).toBeUndefined();

    const retry = await app.request('/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Email-Service-Secret': 'test-secret-123',
        'X-Idempotency-Key': 'idem-key-1',
      },
      body: JSON.stringify({ to: 'cust@example.com', subject: 'Registered', text: 'Ticket GCS-2026-000001' }),
    });
    expect(retry.status).toBe(200);
    const retryBody = (await retry.json()) as { deduplicated?: boolean };
    expect(retryBody.deduplicated).toBe(true);
  });

  it('accepts Base64 PDF attachments on /send', async () => {
    const app = createEmailServiceApp({
      secret: 'test-secret-123',
      smtpHost: 'smtp.gmail.com',
      smtpPort: 587,
      senderName: 'GCS Helpdesk',
    });

    const pdfBase64 = Buffer.from('%PDF-1.4\n%closure\n').toString('base64');
    const res = await app.request('/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Email-Service-Secret': 'test-secret-123',
        'X-Idempotency-Key': 'idem-pdf-1',
      },
      body: JSON.stringify({
        to: 'cust@example.com',
        toName: 'Sameer Desai',
        subject: 'Your Complaint Has Been Closed – GCS-2026-000001',
        text: 'Your complaint is now closed. Please see the attached closure PDF.',
        attachments: [
          {
            filename: 'GCS-2026-000001-closure-summary.pdf',
            contentBase64: pdfBase64,
            contentType: 'application/pdf',
          },
        ],
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; messageId?: string };
    expect(body.ok).toBe(true);
    expect(body.messageId).toBeTruthy();
  });
});
