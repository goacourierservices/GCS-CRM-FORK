import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DbClient } from './types.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = resolve(__dirname, '../../../../db/migrations');

export async function runMigrations(db: DbClient): Promise<void> {
  const schemaSql = readFileSync(resolve(MIGRATIONS_DIR, '001_initial_schema.sql'), 'utf-8');
  const seedSql = readFileSync(resolve(MIGRATIONS_DIR, '002_seed_data.sql'), 'utf-8');

  await db.execRaw(schemaSql);
  await db.execRaw(seedSql);
  await db.execute(
    `UPDATE email_templates
     SET body_template = replace(body_template, E'\\\\n', E'\\n'),
         updated_at = NOW()
     WHERE position(E'\\\\n' IN body_template) > 0`
  );
  await db.execute(
    `UPDATE system_settings
     SET value = jsonb_set(value, '{supportPhone}', '"+91 98220 33760"'::jsonb),
         updated_at = NOW()
     WHERE key = 'branding'
       AND COALESCE(value->>'supportPhone', '+91 832 270 0000') = '+91 832 270 0000'`
  );
}
