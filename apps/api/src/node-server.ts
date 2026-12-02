import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { createApiApp } from './app.js';
import { PGliteAdapter } from './db/pgliteAdapter.js';
import { PgAdapter } from './db/pgAdapter.js';
import { runMigrations } from './db/migrate.js';
import { getEnvDefaults } from './lib/env.js';
import { LocalFileStorage } from './lib/storage.js';
import { runSlaAndLifecycleSweep } from './services/slaService.js';
import { processDueNotifications } from './services/notificationService.js';
import type { DbClient } from './db/types.js';
import { seedDemoData } from './db/seedDemo.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '../../..');
const env = getEnvDefaults();

async function initDb(): Promise<DbClient> {
  if (env.DATABASE_URL) {
    console.log('[GCS API] Connecting to PostgreSQL via DATABASE_URL...');
    const pg = new PgAdapter(env.DATABASE_URL);
    await runMigrations(pg);
    return pg;
  }

  const pgliteDir = resolve(ROOT_DIR, 'data/pglite');
  mkdirSync(pgliteDir, { recursive: true });
  console.log(`[GCS API] Starting embedded PostgreSQL (PGlite) at ${pgliteDir}...`);
  const pglite = await PGliteAdapter.create(pgliteDir);
  await runMigrations(pglite);
  return pglite;
}

async function main() {
  const db = await initDb();
  if (env.APP_ENV === 'development') {
    await seedDemoData(db);
  }

  const uploadsDir = resolve(ROOT_DIR, 'data/uploads');
  mkdirSync(uploadsDir, { recursive: true });
  const storage = new LocalFileStorage(uploadsDir);

  const app = createApiApp({
    getDb: () => db,
    getEnv: () => env,
    getStorage: () => storage,
  });

  const port = Number(process.env.PORT || 8787);
  serve({ fetch: app.fetch, port }, (info) => {
    console.log(`[GCS API] Listening on http://localhost:${info.port}`);
  });

  // Periodic background SLA sweep & notification retry worker (every 60s in Node mode)
  setInterval(() => {
    runSlaAndLifecycleSweep(db, env)
      .then(() => processDueNotifications(db, env))
      .catch((err) => console.error('[GCS API Scheduler]', err));
  }, 60_000);
}

main().catch((err) => {
  console.error('[GCS API Fatal]', err);
  process.exit(1);
});
