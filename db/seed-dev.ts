import { resolve } from 'node:path';
import { PGliteAdapter } from '../apps/api/src/db/pgliteAdapter.js';
import { PgAdapter } from '../apps/api/src/db/pgAdapter.js';
import { runMigrations } from '../apps/api/src/db/migrate.js';
import { seedDemoData } from '../apps/api/src/db/seedDemo.js';
import { loadEnvFiles } from '../apps/api/src/lib/loadEnv.js';
import { getEnvDefaults } from '../apps/api/src/lib/env.js';

async function main() {
  loadEnvFiles(process.cwd());
  const env = getEnvDefaults();
  const pgliteDir = env.PGLITE_DIR ? resolve(process.cwd(), env.PGLITE_DIR) : resolve(process.cwd(), 'data/pglite');
  const connectionUrl = env.DATABASE_URL_UNPOOLED || env.DATABASE_URL;
  const db = connectionUrl ? new PgAdapter(connectionUrl) : await PGliteAdapter.create(pgliteDir);

  try {
    await runMigrations(db);
    await seedDemoData(db);
    console.log('[GCS Seed] Migration and seed complete.');
  } finally {
    await db.close?.();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
