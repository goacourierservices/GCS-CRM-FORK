import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createApiApp } from '../createApp.js';
import { PGliteAdapter } from '../db/pgliteAdapter.js';
import { runMigrations } from '../db/migrate.js';
import { getEnvDefaults } from '../lib/env.js';
import { loadEnvFiles, parseEnvContent } from '../lib/loadEnv.js';
import { MemoryStorage } from '../lib/storage.js';

describe('Deployment environment variable support', () => {
  const createdDirs: string[] = [];
  const envBackup: Record<string, string | undefined> = {};
  const trackedKeys = [
    'APP_ENV',
    'APP_PORT',
    'PORT',
    'APP_URL',
    'RENDER_EXTERNAL_URL',
    'VERCEL',
    'VERCEL_PROJECT_PRODUCTION_URL',
    'CORS_ORIGIN',
    'GCS_SUPPORT_EMAIL',
    'GCS_SUPPORT_PHONE',
    'GMAIL_SMTP_PORT',
    'JWT_SECRET',
  ];

  for (const key of trackedKeys) {
    envBackup[key] = process.env[key];
  }

  afterEach(() => {
    for (const key of trackedKeys) {
      if (envBackup[key] === undefined) delete process.env[key];
      else process.env[key] = envBackup[key];
    }
    while (createdDirs.length > 0) {
      const dir = createdDirs.pop()!;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('parses dotenv syntax including quotes, comments, and export prefix', () => {
    const parsed = parseEnvContent(`
      # comment
      APP_ENV=production
      export APP_URL="https://helpdesk.example.com"
      GCS_SUPPORT_PHONE='+91 832 274 5600'
      GMAIL_SMTP_PORT=587 # STARTTLS
    `);

    expect(parsed).toEqual({
      APP_ENV: 'production',
      APP_URL: 'https://helpdesk.example.com',
      GCS_SUPPORT_PHONE: '+91 832 274 5600',
      GMAIL_SMTP_PORT: '587',
    });
  });

  it('loads .env then .env.local while preserving host-injected process.env values', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gcs-env-'));
    createdDirs.push(dir);

    writeFileSync(
      join(dir, '.env'),
      'APP_ENV=staging\nAPP_PORT=4000\nGCS_SUPPORT_EMAIL=env@example.com\n'
    );
    writeFileSync(
      join(dir, '.env.local'),
      'APP_PORT=4100\nGCS_SUPPORT_EMAIL=local@example.com\n'
    );

    delete process.env.APP_PORT;
    delete process.env.GCS_SUPPORT_EMAIL;
    process.env.APP_ENV = 'production';

    const loaded = loadEnvFiles(dir);
    expect(loaded).toEqual(['.env', '.env.local']);
    expect(process.env.APP_ENV).toBe('production');
    expect(process.env.APP_PORT).toBe('4100');
    expect(process.env.GCS_SUPPORT_EMAIL).toBe('local@example.com');
  });

  it('generates ephemeral production secrets when unset and applies CORS/support overrides', async () => {
    const db = await PGliteAdapter.create();
    await runMigrations(db);

    try {
      const prodEnv = getEnvDefaults({
        APP_ENV: 'production',
        APP_URL: 'https://helpdesk.goacourierservices.com/',
        CORS_ORIGIN: 'https://portal.goacourierservices.com',
        GCS_SUPPORT_EMAIL: 'care@goacourierservices.com',
        GCS_SUPPORT_PHONE: '+91 832 274 9999',
      });

      expect(prodEnv.APP_URL).toBe('https://helpdesk.goacourierservices.com');
      expect(prodEnv.JWT_SECRET).not.toContain('dev-only');
      expect(prodEnv.JWT_SECRET.length).toBeGreaterThanOrEqual(32);
      expect(prodEnv.HAS_EXPLICIT_JWT_SECRET).toBe(false);

      const app = createApiApp({
        getDb: () => db,
        getEnv: () => prodEnv,
        getStorage: () => new MemoryStorage(),
      });

      const healthRes = await app.request('/api/health');
      expect(healthRes.status).toBe(200);
      const health = (await healthRes.json()) as {
        status: string;
        env: string;
        database: string;
        email: string;
      };
      expect(health.status).toBe('ok');
      expect(health.env).toBe('production');
      expect(health.database).toBe('embedded-pglite');
      expect(health.email).toBe('local-audit-log');

      const cfgRes = await app.request('/api/public/config', {
        headers: { Origin: 'https://portal.goacourierservices.com' },
      });
      expect(cfgRes.status).toBe(200);
      expect(cfgRes.headers.get('access-control-allow-origin')).toBe(
        'https://portal.goacourierservices.com'
      );
      const cfg = (await cfgRes.json()) as {
        branding: { supportEmail?: string; supportPhone?: string };
      };
      expect(cfg.branding.supportEmail).toBe('care@goacourierservices.com');
      expect(cfg.branding.supportPhone).toBe('+91 832 274 9999');

      const disallowedRes = await app.request('/api/public/config', {
        headers: { Origin: 'https://untrusted.example.org' },
      });
      expect(disallowedRes.headers.get('access-control-allow-origin')).toBeNull();
    } finally {
      await db.close();
    }
  });

  it('honors platform-injected PORT and RENDER_EXTERNAL_URL when APP_PORT/APP_URL are unset', () => {
    delete process.env.APP_PORT;
    delete process.env.APP_URL;
    process.env.PORT = '10000';
    process.env.RENDER_EXTERNAL_URL = 'https://gcs-helpdesk.onrender.com';

    const env = getEnvDefaults();
    expect(env.APP_PORT).toBe(10000);
    expect(env.APP_URL).toBe('https://gcs-helpdesk.onrender.com');
  });

  it('prefers VERCEL_PROJECT_PRODUCTION_URL over localhost APP_URL and infers production on Vercel deployments', () => {
    delete process.env.APP_ENV;
    process.env.VERCEL = '1';
    process.env.APP_URL = 'http://localhost:8787';
    process.env.VERCEL_PROJECT_PRODUCTION_URL = 'gcs-crm-fork.vercel.app';

    const env = getEnvDefaults();
    expect(env.APP_ENV).toBe('production');
    expect(env.APP_URL).toBe('https://gcs-crm-fork.vercel.app');
  });

  it('defaults production APP_URL to https://gcs-crm-fork.vercel.app when unset or localhost', () => {
    process.env.APP_ENV = 'production';
    process.env.APP_URL = 'http://localhost:8787';
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    delete process.env.VERCEL_URL;
    delete process.env.RENDER_EXTERNAL_URL;

    const env = getEnvDefaults();
    expect(env.APP_URL).toBe('https://gcs-crm-fork.vercel.app');
  });
});
