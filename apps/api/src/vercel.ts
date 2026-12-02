import { handle } from 'hono/vercel';
import { createApiApp } from './app.js';
import { PgAdapter } from './db/pgAdapter.js';
import { getEnvDefaults } from './lib/env.js';
import { MemoryStorage, NeonObjectStorage, type AttachmentStorage } from './lib/storage.js';

let cachedDb: PgAdapter | undefined;
let cachedStorage: AttachmentStorage | undefined;

function getDb() {
  const env = getEnvDefaults();
  if (!env.DATABASE_URL) {
    throw new Error('DATABASE_URL environment variable must be configured on Vercel.');
  }
  if (!cachedDb) {
    cachedDb = new PgAdapter(env.DATABASE_URL);
  }
  return cachedDb;
}

function getStorage(): AttachmentStorage {
  const env = getEnvDefaults();
  if (!cachedStorage) {
    cachedStorage =
      env.AWS_ENDPOINT_URL_S3 && env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY
        ? new NeonObjectStorage(env.NEON_OBJECT_BUCKET)
        : new MemoryStorage();
  }
  return cachedStorage;
}

const app = createApiApp({
  getDb,
  getEnv: () => getEnvDefaults(),
  getStorage,
});

export default handle(app);
