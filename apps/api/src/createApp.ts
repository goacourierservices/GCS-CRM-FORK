import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { DbClient } from './db/types.js';
import { isLocalhostUrl, type AppEnv } from './lib/env.js';
import type { AttachmentStorage } from './lib/storage.js';
import { RateLimiter } from './lib/rateLimit.js';
import type { HonoVariables } from './types.js';
import { publicRoutes } from './routes/public.js';
import { authRoutes } from './routes/auth.js';
import { staffRoutes } from './routes/staff.js';
import { managementRoutes } from './routes/management.js';
import { adminRoutes } from './routes/admin.js';
import { attachmentRoutes } from './routes/attachments.js';
import { runSlaAndLifecycleSweep } from './services/slaService.js';
import { processDueNotifications } from './services/notificationService.js';

export interface CreateAppOptions {
  getDb: (cEnv?: unknown) => DbClient | Promise<DbClient>;
  getEnv: (cEnv?: unknown) => AppEnv;
  getStorage: (cEnv?: unknown) => AttachmentStorage;
  rateLimiter?: RateLimiter;
}

function resolveEffectiveAppUrl(
  headers: (name: string) => string | undefined,
  configuredAppUrl: string
): string {
  if (!isLocalhostUrl(configuredAppUrl)) {
    return configuredAppUrl;
  }

  const forwardedHost = headers('x-forwarded-host')?.split(',')[0]?.trim();
  if (forwardedHost) {
    const proto = headers('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
    return `${proto}://${forwardedHost}`;
  }

  const originHeader = headers('origin')?.trim();
  if (originHeader) {
    try {
      const parsed = new URL(originHeader);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // ignore invalid Origin header
    }
  }

  const hostHeader = headers('host')?.split(',')[0]?.trim();
  if (hostHeader && (!isLocalhostUrl(`http://${hostHeader}`) || hostHeader.includes(':'))) {
    const proto = isLocalhostUrl(`http://${hostHeader}`) ? 'http' : 'https';
    return `${proto}://${hostHeader}`;
  }

  return configuredAppUrl;
}

export function createApiApp(options: CreateAppOptions) {
  const app = new Hono<{ Variables: HonoVariables }>();
  const sharedLimiter = options.rateLimiter ?? new RateLimiter();

  app.use('*', cors({
    origin: (origin, c) => {
      const env = options.getEnv(c.env);
      const allowedList = (env.CORS_ORIGIN || '')
        .split(',')
        .map((s) => s.trim().replace(/\/$/, ''))
        .filter(Boolean);

      let appOrigin: string | null = null;
      try {
        appOrigin = new URL(env.APP_URL).origin;
      } catch {
        appOrigin = null;
      }

      const requestHost = (c.req.header('x-forwarded-host') || c.req.header('host') || '')
        .split(',')[0]
        ?.trim();
      const requestProto =
        c.req.header('x-forwarded-proto')?.split(',')[0]?.trim() ||
        (env.APP_URL.startsWith('https://') ? 'https' : 'http');
      const requestOrigin = requestHost ? `${requestProto}://${requestHost}` : null;

      if (!origin) {
        return appOrigin || requestOrigin || null;
      }

      const cleanOrigin = origin.replace(/\/$/, '');
      let originHost: string | null = null;
      try {
        originHost = new URL(cleanOrigin).host;
      } catch {
        return null;
      }

      const matchesSelf =
        cleanOrigin === appOrigin ||
        cleanOrigin === requestOrigin ||
        Boolean(requestHost && originHost === requestHost);

      if (allowedList.length > 0) {
        return allowedList.includes(cleanOrigin) || matchesSelf ? origin : null;
      }

      if (env.APP_ENV === 'production') {
        return matchesSelf ? origin : null;
      }

      return origin;
    },
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  }));

  // Security headers + context injection
  app.use('*', async (c, next) => {
    const baseEnv = options.getEnv(c.env);
    const effectiveAppUrl = resolveEffectiveAppUrl((name) => c.req.header(name), baseEnv.APP_URL);
    const env = effectiveAppUrl === baseEnv.APP_URL ? baseEnv : { ...baseEnv, APP_URL: effectiveAppUrl };
    const db = await options.getDb(c.env);
    const storage = options.getStorage(c.env);
    const ip = c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

    c.set('env', env);
    c.set('db', db);
    c.set('storage', storage);
    c.set('rateLimiter', sharedLimiter);
    c.set('clientIp', ip);

    await next();

    c.header('X-Content-Type-Options', 'nosniff');
    if (c.req.path.startsWith('/api/')) {
      c.header('X-Frame-Options', 'DENY');
    }
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  });

  app.onError((err, c) => {
    console.error('[GCS API Error]', err);
    // Never expose stack traces or credentials in customer-facing errors (SRS Section 25)
    return c.json({ error: 'An unexpected error occurred while processing your request. Please try again.' }, 500);
  });

  app.get('/api/health', async (c) => {
    const env = c.get('env');
    try {
      await c.get('db').queryOne('SELECT 1 AS ok');
      return c.json({
        status: 'ok',
        service: 'gcs-helpdesk-api',
        env: env.APP_ENV,
        timezone: env.APP_TIMEZONE,
        database: env.DATABASE_URL ? 'postgresql' : 'embedded-pglite',
        storage:
          env.AWS_ENDPOINT_URL_S3 && env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY
            ? 'neon-object-storage'
            : 'local-fs',
        realtime: env.NEON_REALTIME_URL && env.NEON_REALTIME_SECRET ? 'enabled' : 'disabled',
        email: env.EMAIL_SERVICE_URL
          ? 'email-service-http'
          : env.GMAIL_SMTP_USER && env.GMAIL_SMTP_APP_PASSWORD
            ? 'gmail-smtp-direct'
            : 'local-audit-log',
      });
    } catch {
      return c.json({ status: 'degraded', error: 'Database unavailable' }, 503);
    }
  });

  app.get('/api/cron/sla-sweep', async (c) => {
    const env = c.get('env');
    if (env.CRON_SECRET) {
      const auth = c.req.header('Authorization') || '';
      if (auth !== `Bearer ${env.CRON_SECRET}`) {
        return c.json({ error: 'Unauthorized cron trigger.' }, 401);
      }
    }
    const db = c.get('db');
    const storage = c.get('storage');
    const sweep = await runSlaAndLifecycleSweep(db, env, { storage });
    const emailsProcessed = await processDueNotifications(db, env);
    return c.json({ ok: true, ...sweep, emailsProcessed });
  });

  app.route('/api/public', publicRoutes);
  app.route('/api/auth', authRoutes);
  app.route('/api/staff', staffRoutes);
  app.route('/api/management', managementRoutes);
  app.route('/api/admin', adminRoutes);
  app.route('/api/attachments', attachmentRoutes);

  return app;
}
