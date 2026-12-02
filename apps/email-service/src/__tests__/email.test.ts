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
});
