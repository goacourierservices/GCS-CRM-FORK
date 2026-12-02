import { createApiApp } from './app.js';
import { NeonAdapter } from './db/neonAdapter.js';
import { getEnvDefaults } from './lib/env.js';
import { MemoryStorage, R2BucketStorage } from './lib/storage.js';
import { runSlaAndLifecycleSweep } from './services/slaService.js';
import { processDueNotifications } from './services/notificationService.js';

interface WorkerBindings {
  APP_URL?: string;
  APP_ENV?: string;
  APP_TIMEZONE?: string;
  DATABASE_URL?: string;
  JWT_SECRET?: string;
  ATTACHMENT_SIGNING_SECRET?: string;
  EMAIL_SERVICE_URL?: string;
  EMAIL_SERVICE_SECRET?: string;
  GCS_SUPPORT_EMAIL?: string;
  GCS_MANAGEMENT_EMAIL?: string;
  ATTACHMENTS_BUCKET?: R2Bucket;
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
  async scheduled(_event: ScheduledEvent, bindings: WorkerBindings, ctx: ExecutionContext) {
    if (!bindings.DATABASE_URL) return;
    const db = new NeonAdapter(bindings.DATABASE_URL);
    const env = getEnvDefaults(bindings);
    ctx.waitUntil(
      (async () => {
        await runSlaAndLifecycleSweep(db, env);
        await processDueNotifications(db, env);
      })()
    );
  },
};
