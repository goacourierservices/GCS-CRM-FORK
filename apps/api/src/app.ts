import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { DbClient } from './db/types.js';
import type { AppEnv } from './lib/env.js';
import type { AttachmentStorage } from './lib/storage.js';
import { RateLimiter } from './lib/rateLimit.js';
import type { HonoVariables } from './types.js';
import { publicRoutes } from './routes/public.js';
import { authRoutes } from './routes/auth.js';
import { staffRoutes } from './routes/staff.js';
import { managementRoutes } from './routes/management.js';
import { adminRoutes } from './routes/admin.js';
import { attachmentRoutes } from './routes/attachments.js';

export interface CreateAppOptions {
  getDb: (cEnv?: unknown) => DbClient | Promise<DbClient>;
  getEnv: (cEnv?: unknown) => AppEnv;
  getStorage: (cEnv?: unknown) => AttachmentStorage;
  rateLimiter?: RateLimiter;
}

export function createApiApp(options: CreateAppOptions) {
  const app = new Hono<{ Variables: HonoVariables }>();
  const sharedLimiter = options.rateLimiter ?? new RateLimiter();

  app.use('*', cors({
    origin: (origin) => origin || '*',
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  }));

  // Security headers + context injection
  app.use('*', async (c, next) => {
    const env = options.getEnv(c.env);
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
    c.header('X-Frame-Options', 'DENY');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  });

  app.onError((err, c) => {
    console.error('[GCS API Error]', err);
    // Never expose stack traces or credentials in customer-facing errors (SRS Section 25)
    return c.json({ error: 'An unexpected error occurred while processing your request. Please try again.' }, 500);
  });

  app.get('/api/health', async (c) => {
    try {
      await c.get('db').queryOne('SELECT 1 AS ok');
      return c.json({ status: 'ok', service: 'gcs-helpdesk-api', timezone: c.get('env').APP_TIMEZONE });
    } catch {
      return c.json({ status: 'degraded', error: 'Database unavailable' }, 503);
    }
  });

  app.route('/api/public', publicRoutes);
  app.route('/api/auth', authRoutes);
  app.route('/api/staff', staffRoutes);
  app.route('/api/management', managementRoutes);
  app.route('/api/admin', adminRoutes);
  app.route('/api/attachments', attachmentRoutes);

  return app;
}
