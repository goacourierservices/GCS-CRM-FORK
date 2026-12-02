import { resolve } from 'node:path';
import { PGliteAdapter } from '../apps/api/src/db/pgliteAdapter.js';
import { PgAdapter } from '../apps/api/src/db/pgAdapter.js';
import { runMigrations } from '../apps/api/src/db/migrate.js';
import { seedDemoData } from '../apps/api/src/db/seedDemo.js';

async function main() {
  const dbUrl = process.env.DATABASE_URL;
  const db = dbUrl ? new PgAdapter(dbUrl) : await PGliteAdapter.create(resolve(process.cwd(), 'data/pglite'));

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
