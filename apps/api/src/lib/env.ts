export interface AppEnv {
  APP_URL: string;
  APP_ENV: string;
  APP_TIMEZONE: string;
  DATABASE_URL?: string;
  JWT_SECRET: string;
  ATTACHMENT_SIGNING_SECRET: string;
  EMAIL_SERVICE_URL?: string;
  EMAIL_SERVICE_SECRET?: string;
  GCS_SUPPORT_EMAIL: string;
  GCS_MANAGEMENT_EMAIL: string;
}

export function getEnvDefaults(raw?: Partial<AppEnv>): AppEnv {
  return {
    APP_URL: raw?.APP_URL || process.env.APP_URL || 'http://localhost:5173',
    APP_ENV: raw?.APP_ENV || process.env.APP_ENV || 'development',
    APP_TIMEZONE: raw?.APP_TIMEZONE || process.env.APP_TIMEZONE || 'Asia/Kolkata',
    DATABASE_URL: raw?.DATABASE_URL || process.env.DATABASE_URL || undefined,
    JWT_SECRET: raw?.JWT_SECRET || process.env.JWT_SECRET || 'dev-only-jwt-secret-change-in-production-32chars',
    ATTACHMENT_SIGNING_SECRET:
      raw?.ATTACHMENT_SIGNING_SECRET ||
      process.env.ATTACHMENT_SIGNING_SECRET ||
      'dev-only-attachment-secret-change-in-prod-32c',
    EMAIL_SERVICE_URL: raw?.EMAIL_SERVICE_URL || process.env.EMAIL_SERVICE_URL || undefined,
    EMAIL_SERVICE_SECRET: raw?.EMAIL_SERVICE_SECRET || process.env.EMAIL_SERVICE_SECRET || 'dev-email-service-secret',
    GCS_SUPPORT_EMAIL: raw?.GCS_SUPPORT_EMAIL || process.env.GCS_SUPPORT_EMAIL || 'support@goacourierservices.com',
    GCS_MANAGEMENT_EMAIL:
      raw?.GCS_MANAGEMENT_EMAIL || process.env.GCS_MANAGEMENT_EMAIL || 'management@goacourierservices.com',
  };
}
