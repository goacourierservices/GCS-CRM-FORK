import { timingSafeEqual } from 'node:crypto';
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import nodemailer from 'nodemailer';
import { normalizeEmailLineBreaks } from '@gcs/shared';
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

function readEnvConfig(): EmailServiceConfig {
  return {
    secret: process.env.EMAIL_SERVICE_SECRET || 'dev-email-service-secret',
    smtpHost: process.env.GMAIL_SMTP_HOST || 'smtp.gmail.com',
    smtpPort: Number(process.env.GMAIL_SMTP_PORT || 587),
    smtpUser: process.env.GMAIL_SMTP_USER || undefined,
    smtpAppPassword: process.env.GMAIL_SMTP_APP_PASSWORD || undefined,
    senderName: 'GCS Helpdesk',
  };
}

export function createEmailServiceApp(configOrGetter: EmailServiceConfig | (() => EmailServiceConfig)) {
  const app = new Hono();
  const sentIdempotency = new Map<string, { messageId: string; sentAt: string }>();
  const getConfig = typeof configOrGetter === 'function' ? configOrGetter : () => configOrGetter;

  const transporterCache = new Map<string, ReturnType<typeof nodemailer.createTransport>>();
  const getTransporter = (config: EmailServiceConfig) => {
    const useRealSmtp = Boolean(config.smtpUser && config.smtpAppPassword);
    const key = useRealSmtp ? `${config.smtpHost}:${config.smtpPort}:${config.smtpUser}` : 'json-sink';
    const cached = transporterCache.get(key);
    if (cached) return { transporter: cached, useRealSmtp };

    const transporter = useRealSmtp
      ? nodemailer.createTransport({
          host: config.smtpHost,
          port: config.smtpPort,
          secure: config.smtpPort === 465, // STARTTLS on port 587 per SRS Section 5.1
          requireTLS: config.smtpPort !== 465,
          auth: {
            user: config.smtpUser,
            pass: config.smtpAppPassword,
          },
        })
      : nodemailer.createTransport({ jsonTransport: true });

    transporterCache.set(key, transporter);
    return { transporter, useRealSmtp };
  };

  app.get('/health', (c) => {
    const config = getConfig();
    const useRealSmtp = Boolean(config.smtpUser && config.smtpAppPassword);
    return c.json({
      status: 'ok',
      service: 'gcs-email-service',
      mode: useRealSmtp ? 'gmail-smtp-starttls' : 'local-json-transport',
    });
  });

  app.post('/send', async (c) => {
    const config = getConfig();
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
      attachments?: Array<{
        filename: string;
        contentBase64: string;
        contentType?: string;
      }>;
    } | null;

    if (!body?.to || !body?.subject || !body?.text) {
      return c.json({ error: 'Missing required fields: to, subject, text.' }, 400);
    }

    const idemKey = c.req.header('X-Idempotency-Key') || body.idempotencyKey;
    if (idemKey && sentIdempotency.has(idemKey)) {
      return c.json({ ok: true, deduplicated: true, ...sentIdempotency.get(idemKey) });
    }

    const { transporter, useRealSmtp } = getTransporter(config);
    const isProdRuntime =
      (process.env.APP_ENV || '').trim() === 'production' ||
      (Boolean(process.env.VERCEL) && process.env.NODE_ENV !== 'test');
    if (!useRealSmtp && isProdRuntime) {
      return c.json(
        { error: 'Email SMTP credentials are not configured on the email service.' },
        503
      );
    }

    const fromAddress = config.smtpUser || 'no-reply@goacourierservices.com';
    const normalizedText = normalizeEmailLineBreaks(body.text);
    const mailAttachments = Array.isArray(body.attachments)
      ? body.attachments
          .filter((att) => att?.filename && att?.contentBase64)
          .map((att) => ({
            filename: att.filename,
            content: Buffer.from(att.contentBase64, 'base64'),
            contentType: att.contentType || 'application/pdf',
          }))
      : undefined;

    const info = await transporter.sendMail({
      from: `"${config.senderName}" <${fromAddress}>`,
      to: body.toName ? `"${body.toName}" <${body.to}>` : body.to,
      subject: body.subject,
      text: normalizedText,
      html: wrapEmailHtml(body.subject, normalizedText),
      ...(mailAttachments && mailAttachments.length > 0 ? { attachments: mailAttachments } : {}),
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
      console.log(
        `[GCS Email Dev Sink] To: ${body.to} | Subject: ${body.subject} | Attachments: ${mailAttachments?.length ?? 0} | MessageId: ${result.messageId}`
      );
    }

    return c.json({ ok: true, ...result });
  });

  return app;
}

const defaultApp = createEmailServiceApp(readEnvConfig);
export default defaultApp;

// Start HTTP server only when executed directly in local/standalone Node mode
if (process.argv[1]?.endsWith('index.ts') || process.argv[1]?.endsWith('index.js')) {
  const port = Number(process.env.PORT || process.env.EMAIL_SERVICE_PORT || 8788);
  serve({ fetch: defaultApp.fetch, port }, (info) => {
    console.log(`[GCS Email Service] Listening on http://localhost:${info.port}`);
  });
}
