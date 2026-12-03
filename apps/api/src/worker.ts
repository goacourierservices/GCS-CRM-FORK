import { createApiApp } from './createApp.js';
import { NeonAdapter } from './db/neonAdapter.js';
import { getEnvDefaults } from './lib/env.js';
import { MemoryStorage, R2BucketStorage, type R2BucketLike } from './lib/storage.js';
import { runSlaAndLifecycleSweep } from './services/slaService.js';
import { processDueNotifications } from './services/notificationService.js';

interface WorkerBindings {
  APP_URL?: string;
  APP_ENV?: string;
  APP_TIMEZONE?: string;
  CORS_ORIGIN?: string;
  DATABASE_URL?: string;
  JWT_SECRET?: string;
  ATTACHMENT_SIGNING_SECRET?: string;
  EMAIL_SERVICE_URL?: string;
  EMAIL_SERVICE_SECRET?: string;
  GCS_SUPPORT_EMAIL?: string;
  GCS_SUPPORT_PHONE?: string;
  GCS_MANAGEMENT_EMAIL?: string;
  ATTACHMENTS_BUCKET?: R2BucketLike;
}

const fallbackMemStorage = new MemoryStorage();

const app = createApiApp({
  getEnv: (bindings) => getEnvDefaults(bindings as WorkerBindings),
  getDb: (bindings) => {
    const b = bindings as WorkerBindings;
    if (!b.DATABASE_URL) {
      throw new Error('DATABASE_URL secret must be configured in Cloudflare Workers.');
    }
    return new NeonAdapter(b.DATABASE_URL);
  },
  getStorage: (bindings) => {
    const b = bindings as WorkerBindings;
    return b.ATTACHMENTS_BUCKET ? new R2BucketStorage(b.ATTACHMENTS_BUCKET) : fallbackMemStorage;
  },
});

export default {
  fetch: app.fetch,
  async scheduled(_event: unknown, bindings: WorkerBindings, ctx: { waitUntil(promise: Promise<unknown>): void }) {
    if (!bindings.DATABASE_URL) return;
    const db = new NeonAdapter(bindings.DATABASE_URL);
    const env = getEnvDefaults(bindings);
    const storage = bindings.ATTACHMENTS_BUCKET ? new R2BucketStorage(bindings.ATTACHMENTS_BUCKET) : fallbackMemStorage;
    ctx.waitUntil(
      (async () => {
        await runSlaAndLifecycleSweep(db, env, { storage });
        await processDueNotifications(db, env);
      })()
    );
  },
};
