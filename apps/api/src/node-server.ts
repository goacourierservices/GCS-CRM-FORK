import { exec } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createApiApp } from './createApp.js';
import { PGliteAdapter } from './db/pgliteAdapter.js';
import { PgAdapter } from './db/pgAdapter.js';
import { runMigrations } from './db/migrate.js';
import { getEnvDefaults } from './lib/env.js';
import { loadEnvFiles } from './lib/loadEnv.js';
import { LocalFileStorage, NeonObjectStorage, type AttachmentStorage } from './lib/storage.js';
import { runSlaAndLifecycleSweep } from './services/slaService.js';
import { processDueNotifications } from './services/notificationService.js';
import type { DbClient } from './db/types.js';
import { seedDemoData } from './db/seedDemo.js';

const execAsync = promisify(exec);
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '../../..');
const loadedEnvFiles = loadEnvFiles(ROOT_DIR);
const env = getEnvDefaults();

function shouldSeedDemo(): boolean {
  if (env.SEED_DEMO_DATA !== undefined) {
    return env.SEED_DEMO_DATA.toLowerCase() === 'true';
  }
  return env.APP_ENV === 'development';
}

async function initDb(): Promise<DbClient> {
  let db: DbClient;
  if (env.DATABASE_URL) {
    try {
      const migrationUrl = env.DATABASE_URL_UNPOOLED || env.DATABASE_URL;
      console.log(
        `[GCS API] Connecting to PostgreSQL (${env.DATABASE_URL_UNPOOLED ? 'direct unpooled for migrations, pooled for queries' : 'DATABASE_URL'})...`
      );
      const migrationClient = new PgAdapter(migrationUrl);
      try {
        await runMigrations(migrationClient);
      } finally {
        if (migrationUrl !== env.DATABASE_URL) {
          await migrationClient.close();
        }
      }

      db = migrationUrl === env.DATABASE_URL ? migrationClient : new PgAdapter(env.DATABASE_URL);
      if (shouldSeedDemo()) {
        await seedDemoData(db);
      }
      return db;
    } catch (err) {
      console.warn(
        '[GCS API] External PostgreSQL unavailable — falling back to embedded PGlite:',
        err instanceof Error ? err.message : err
      );
    }
  }

  try {
    const pgliteDir = env.PGLITE_DIR ? resolve(ROOT_DIR, env.PGLITE_DIR) : resolve(ROOT_DIR, 'data/pglite');
    mkdirSync(pgliteDir, { recursive: true });
    console.log(`[GCS API] Starting embedded PostgreSQL (PGlite) at ${pgliteDir}...`);
    const pglite = await PGliteAdapter.create(pgliteDir);
    await runMigrations(pglite);
    db = pglite;
  } catch (err) {
    console.warn(
      '[GCS API] Disk PGlite failed — falling back to in-memory PGlite:',
      err instanceof Error ? err.message : err
    );
    const pglite = await PGliteAdapter.create();
    await runMigrations(pglite);
    db = pglite;
  }

  if (shouldSeedDemo()) {
    await seedDemoData(db);
  }
  return db;
}

async function ensureWebDist(indexHtmlPath: string): Promise<void> {
  if (existsSync(indexHtmlPath)) return;
  console.log('[GCS Web] Building frontend bundle...');
  await execAsync('npm run build --workspace=@gcs/web', { cwd: ROOT_DIR });
  console.log('[GCS Web] Frontend bundle ready.');
}

function createStorage(): AttachmentStorage {
  if (env.AWS_ENDPOINT_URL_S3 && env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY) {
    return new NeonObjectStorage(env.NEON_OBJECT_BUCKET);
  }
  const uploadsDir = env.UPLOADS_DIR ? resolve(ROOT_DIR, env.UPLOADS_DIR) : resolve(ROOT_DIR, 'data/uploads');
  mkdirSync(uploadsDir, { recursive: true });
  return new LocalFileStorage(uploadsDir);
}

function logEnvSummary(): void {
  const emailMode = env.EMAIL_SERVICE_URL
    ? 'email-service-http'
    : env.GMAIL_SMTP_USER && env.GMAIL_SMTP_APP_PASSWORD
      ? 'gmail-smtp-direct'
      : 'local-audit-log';
  const storageMode =
    env.AWS_ENDPOINT_URL_S3 && env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY
      ? `neon-object-storage(${env.NEON_OBJECT_BUCKET})`
      : 'local-fs';
  const realtimeMode = env.NEON_REALTIME_URL && env.NEON_REALTIME_SECRET ? 'enabled' : 'disabled';

  console.log(
    `[GCS Env] env=${env.APP_ENV} tz=${env.APP_TIMEZONE} db=${env.DATABASE_URL ? 'postgresql' : 'embedded-pglite'} storage=${storageMode} realtime=${realtimeMode} email=${emailMode}${
      loadedEnvFiles.length > 0 ? ` loaded=${loadedEnvFiles.join(',')}` : ''
    }`
  );

  if (env.APP_ENV === 'production') {
    if (!env.HAS_EXPLICIT_JWT_SECRET) {
      console.warn('[GCS Security] JWT_SECRET is not set; using an ephemeral per-process key.');
    }
    if (!env.HAS_EXPLICIT_ATTACHMENT_SECRET) {
      console.warn('[GCS Security] ATTACHMENT_SIGNING_SECRET is not set; using an ephemeral per-process key.');
    }
    if (!env.DATABASE_URL) {
      console.warn('[GCS Storage] DATABASE_URL is not set; running with embedded PGlite.');
    }
  }
}

function main() {
  logEnvSummary();

  const storage = createStorage();

  const dbPromise = initDb();
  dbPromise.catch((err) => {
    console.error('[GCS API Fatal DB Init]', err);
    process.exit(1);
  });

  const webDistDir = resolve(ROOT_DIR, 'apps/web/dist');
  const indexHtmlPath = resolve(webDistDir, 'index.html');
  const webBuildPromise = ensureWebDist(indexHtmlPath).catch((err) => {
    console.error('[GCS Web Build Error]', err);
  });

  const app = createApiApp({
    getDb: () => dbPromise,
    getEnv: () => env,
    getStorage: () => storage,
  });

  const relativeDistRoot = relative(process.cwd(), webDistDir) || '.';
  app.use('/*', async (c, next) => {
    if (c.req.path.startsWith('/api/')) return next();
    await webBuildPromise;
    return next();
  });
  app.use('/*', serveStatic({ root: relativeDistRoot }));
  app.get('*', async (c) => {
    if (c.req.path.startsWith('/api/')) {
      return c.json({ error: 'Not found' }, 404);
    }
    await webBuildPromise;
    if (!existsSync(indexHtmlPath)) {
      return c.text('Frontend build unavailable.', 503);
    }
    return c.html(readFileSync(indexHtmlPath, 'utf-8'));
  });

  const port = env.APP_PORT;
  serve({ fetch: app.fetch, port, hostname: '0.0.0.0' }, (info) => {
    console.log(`[GCS API] Listening on http://0.0.0.0:${info.port}`);
  });

  // Periodic background SLA sweep & notification retry worker (every 60s in Node mode)
  setInterval(() => {
    dbPromise
      .then((db) =>
        runSlaAndLifecycleSweep(db, env, { storage }).then(() => processDueNotifications(db, env))
      )
      .catch((err) => console.error('[GCS API Scheduler]', err));
  }, 60_000);
}

main();
