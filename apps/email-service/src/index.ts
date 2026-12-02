import { timingSafeEqual } from 'node:crypto';
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import nodemailer from 'nodemailer';
import { wrapEmailHtml } from './templates.js';

export interface EmailServiceConfig {
  secret: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser?: string;
  smtpAppPassword?: string;
  senderName: string;
}

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function createEmailServiceApp(config: EmailServiceConfig) {
  const app = new Hono();
  const sentIdempotency = new Map<string, { messageId: string; sentAt: string }>();

  const useRealSmtp = Boolean(config.smtpUser && config.smtpAppPassword);
  const transporter = useRealSmtp
    ? nodemailer.createTransport({
        host: config.smtpHost,
        port: config.smtpPort,
        secure: false, // STARTTLS on port 587 per SRS Section 5.1
        requireTLS: true,
        auth: {
          user: config.smtpUser,
          pass: config.smtpAppPassword,
        },
      })
    : nodemailer.createTransport({ jsonTransport: true });

  app.get('/health', (c) => {
    return c.json({
      status: 'ok',
      service: 'gcs-email-service',
      mode: useRealSmtp ? 'gmail-smtp-starttls' : 'local-json-transport',
    });
  });

  app.post('/send', async (c) => {
    const providedSecret = c.req.header('X-Email-Service-Secret') || '';
    if (!config.secret || !safeCompare(providedSecret, config.secret)) {
      return c.json({ error: 'Unauthorized service request.' }, 401);
    }

    const body = (await c.req.json().catch(() => null)) as {
      to?: string;
      toName?: string;
      subject?: string;
      text?: string;
      idempotencyKey?: string;
    } | null;

    if (!body?.to || !body?.subject || !body?.text) {
      return c.json({ error: 'Missing required fields: to, subject, text.' }, 400);
    }

    const idemKey = c.req.header('X-Idempotency-Key') || body.idempotencyKey;
    if (idemKey && sentIdempotency.has(idemKey)) {
      return c.json({ ok: true, deduplicated: true, ...sentIdempotency.get(idemKey) });
    }

    const fromAddress = config.smtpUser || 'no-reply@goacourierservices.com';
    const info = await transporter.sendMail({
      from: `"${config.senderName}" <${fromAddress}>`,
      to: body.toName ? `"${body.toName}" <${body.to}>` : body.to,
      subject: body.subject,
      text: body.text,
      html: wrapEmailHtml(body.subject, body.text),
    });

    const result = {
      messageId: info.messageId || `msg-${Date.now()}`,
      sentAt: new Date().toISOString(),
    };

    if (idemKey) {
      sentIdempotency.set(idemKey, result);
      if (sentIdempotency.size > 5000) {
        const oldest = sentIdempotency.keys().next().value;
        if (oldest) sentIdempotency.delete(oldest);
      }
    }

    if (!useRealSmtp) {
      console.log(`[GCS Email Dev Sink] To: ${body.to} | Subject: ${body.subject} | MessageId: ${result.messageId}`);
    }

    return c.json({ ok: true, ...result });
  });

  return app;
}

// Start HTTP server only when executed directly
if (process.argv[1]?.endsWith('index.ts') || process.argv[1]?.endsWith('index.js')) {
  const port = Number(process.env.EMAIL_SERVICE_PORT || 8788);
  const app = createEmailServiceApp({
    secret: process.env.EMAIL_SERVICE_SECRET || 'dev-email-service-secret',
    smtpHost: process.env.GMAIL_SMTP_HOST || 'smtp.gmail.com',
    smtpPort: Number(process.env.GMAIL_SMTP_PORT || 587),
    smtpUser: process.env.GMAIL_SMTP_USER || undefined,
    smtpAppPassword: process.env.GMAIL_SMTP_APP_PASSWORD || undefined,
    senderName: 'GCS Helpdesk',
  });

  serve({ fetch: app.fetch, port }, (info) => {
    console.log(`[GCS Email Service] Listening on http://localhost:${info.port}`);
  });
}
