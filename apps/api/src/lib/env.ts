export interface AppEnv {
  APP_URL: string;
  APP_ENV: string;
  APP_TIMEZONE: string;
  APP_PORT: number;
  DATABASE_URL?: string;
  DATABASE_URL_UNPOOLED?: string;
  PGLITE_DIR?: string;
  UPLOADS_DIR?: string;
  AWS_ENDPOINT_URL_S3?: string;
  AWS_ACCESS_KEY_ID?: string;
  AWS_SECRET_ACCESS_KEY?: string;
  AWS_REGION?: string;
  NEON_OBJECT_BUCKET: string;
  NEON_REALTIME_URL?: string;
  NEON_REALTIME_SECRET?: string;
  SEED_DEMO_DATA?: string;
  CORS_ORIGIN?: string;
  CRON_SECRET?: string;
  JWT_SECRET: string;
  ATTACHMENT_SIGNING_SECRET: string;
  EMAIL_SERVICE_URL?: string;
  EMAIL_SERVICE_SECRET?: string;
  GMAIL_SMTP_HOST: string;
  GMAIL_SMTP_PORT: number;
  GMAIL_SMTP_USER?: string;
  GMAIL_SMTP_APP_PASSWORD?: string;
  WHATSAPP_ACCESS_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_OTP_TEMPLATE_NAME?: string;
  WHATSAPP_TEMPLATE_LANG: string;
  WHATSAPP_API_VERSION: string;
  TWILIO_ACCOUNT_SID?: string;
  TWILIO_AUTH_TOKEN?: string;
  TWILIO_WHATSAPP_FROM?: string;
  WHATSAPP_WEBHOOK_URL?: string;
  WHATSAPP_WEBHOOK_SECRET?: string;
  GCS_SUPPORT_EMAIL: string;
  GCS_SUPPORT_EMAIL_EXPLICIT?: boolean;
  GCS_SUPPORT_PHONE?: string;
  GCS_MANAGEMENT_EMAIL: string;
  GCS_MANAGEMENT_EMAIL_EXPLICIT?: boolean;
  HAS_EXPLICIT_JWT_SECRET?: boolean;
  HAS_EXPLICIT_ATTACHMENT_SECRET?: boolean;
}

export type AppEnvInput = Partial<{
  [K in keyof AppEnv]: AppEnv[K] | string;
}>;

let ephemeralJwtSecret: string | undefined;
let ephemeralAttachmentSecret: string | undefined;

function generateEphemeralHexSecret(): string {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function getEphemeralJwtSecret(): string {
  if (!ephemeralJwtSecret) {
    ephemeralJwtSecret = generateEphemeralHexSecret();
  }
  return ephemeralJwtSecret;
}

function getEphemeralAttachmentSecret(): string {
  if (!ephemeralAttachmentSecret) {
    ephemeralAttachmentSecret = generateEphemeralHexSecret();
  }
  return ephemeralAttachmentSecret;
}

function readProcEnv(): Record<string, string | undefined> {
  return typeof process !== 'undefined' && process.env ? process.env : {};
}

function parsePort(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(String(value ?? '').trim());
  return Number.isInteger(n) && n >= 1 && n <= 65535 ? n : fallback;
}

function nonEmpty(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export const DEFAULT_PRODUCTION_APP_URL = 'https://gcs-crm-fork.vercel.app';

export function isLocalhostUrl(url: string | undefined): boolean {
  return Boolean(url && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url.replace(/\/$/, '')));
}

export function getEnvDefaults(raw?: AppEnvInput): AppEnv {
  const proc = readProcEnv();
  const inferredProd = Boolean(nonEmpty(proc.VERCEL)) || nonEmpty(proc.NODE_ENV) === 'production';
  const appEnv =
    nonEmpty(raw?.APP_ENV) || nonEmpty(proc.APP_ENV) || (inferredProd ? 'production' : 'development');
  const isProd = appEnv === 'production';

  const explicitJwt = nonEmpty(raw?.JWT_SECRET) || nonEmpty(proc.JWT_SECRET);
  const explicitAttachment =
    nonEmpty(raw?.ATTACHMENT_SIGNING_SECRET) || nonEmpty(proc.ATTACHMENT_SIGNING_SECRET);

  const explicitAppUrl = nonEmpty(raw?.APP_URL) || nonEmpty(proc.APP_URL);
  const hostedUrl =
    (nonEmpty(proc.VERCEL_PROJECT_PRODUCTION_URL)
      ? `https://${nonEmpty(proc.VERCEL_PROJECT_PRODUCTION_URL)}`
      : undefined) ||
    (nonEmpty(proc.VERCEL_URL) ? `https://${nonEmpty(proc.VERCEL_URL)}` : undefined) ||
    nonEmpty(proc.RENDER_EXTERNAL_URL);
  const preferHosted = Boolean(nonEmpty(proc.VERCEL) || isProd);

  const rawAppUrl =
    (explicitAppUrl && !(preferHosted && isLocalhostUrl(explicitAppUrl))
      ? explicitAppUrl
      : undefined) ||
    nonEmpty(proc.API_URL) ||
    hostedUrl ||
    (preferHosted ? DEFAULT_PRODUCTION_APP_URL : explicitAppUrl) ||
    'http://localhost:3000';

  const explicitSupportEmail =
    nonEmpty(raw?.GCS_SUPPORT_EMAIL) || nonEmpty(proc.GCS_SUPPORT_EMAIL);
  const explicitManagementEmail =
    nonEmpty(raw?.GCS_MANAGEMENT_EMAIL) || nonEmpty(proc.GCS_MANAGEMENT_EMAIL);

  return {
    APP_URL: rawAppUrl.replace(/\/$/, ''),
    APP_ENV: appEnv,
    APP_TIMEZONE: nonEmpty(raw?.APP_TIMEZONE) || nonEmpty(proc.APP_TIMEZONE) || 'Asia/Kolkata',
    APP_PORT: parsePort(raw?.APP_PORT ?? proc.APP_PORT ?? proc.PORT, 3000),
    DATABASE_URL: nonEmpty(raw?.DATABASE_URL) || nonEmpty(proc.DATABASE_URL),
    DATABASE_URL_UNPOOLED: nonEmpty(raw?.DATABASE_URL_UNPOOLED) || nonEmpty(proc.DATABASE_URL_UNPOOLED),
    PGLITE_DIR: nonEmpty(raw?.PGLITE_DIR) || nonEmpty(proc.PGLITE_DIR),
    UPLOADS_DIR: nonEmpty(raw?.UPLOADS_DIR) || nonEmpty(proc.UPLOADS_DIR),
    AWS_ENDPOINT_URL_S3: nonEmpty(raw?.AWS_ENDPOINT_URL_S3) || nonEmpty(proc.AWS_ENDPOINT_URL_S3),
    AWS_ACCESS_KEY_ID: nonEmpty(raw?.AWS_ACCESS_KEY_ID) || nonEmpty(proc.AWS_ACCESS_KEY_ID),
    AWS_SECRET_ACCESS_KEY: nonEmpty(raw?.AWS_SECRET_ACCESS_KEY) || nonEmpty(proc.AWS_SECRET_ACCESS_KEY),
    AWS_REGION: nonEmpty(raw?.AWS_REGION) || nonEmpty(proc.AWS_REGION),
    NEON_OBJECT_BUCKET: nonEmpty(raw?.NEON_OBJECT_BUCKET) || nonEmpty(proc.NEON_OBJECT_BUCKET) || 'uploads',
    NEON_REALTIME_URL: nonEmpty(raw?.NEON_REALTIME_URL) || nonEmpty(proc.NEON_REALTIME_URL),
    NEON_REALTIME_SECRET: nonEmpty(raw?.NEON_REALTIME_SECRET) || nonEmpty(proc.NEON_REALTIME_SECRET),
    SEED_DEMO_DATA: nonEmpty(raw?.SEED_DEMO_DATA) || nonEmpty(proc.SEED_DEMO_DATA),
    CORS_ORIGIN: nonEmpty(raw?.CORS_ORIGIN) || nonEmpty(proc.CORS_ORIGIN),
    CRON_SECRET: nonEmpty(raw?.CRON_SECRET) || nonEmpty(proc.CRON_SECRET),
    JWT_SECRET:
      explicitJwt ||
      (isProd
        ? getEphemeralJwtSecret()
        : 'dev-only-jwt-secret-change-in-production-32chars'),
    ATTACHMENT_SIGNING_SECRET:
      explicitAttachment ||
      (isProd
        ? getEphemeralAttachmentSecret()
        : 'dev-only-attachment-secret-change-in-prod-32c'),
    EMAIL_SERVICE_URL: nonEmpty(raw?.EMAIL_SERVICE_URL) || nonEmpty(proc.EMAIL_SERVICE_URL),
    EMAIL_SERVICE_SECRET:
      nonEmpty(raw?.EMAIL_SERVICE_SECRET) ||
      nonEmpty(proc.EMAIL_SERVICE_SECRET) ||
      'dev-email-service-secret',
    GMAIL_SMTP_HOST:
      nonEmpty(raw?.GMAIL_SMTP_HOST) || nonEmpty(proc.GMAIL_SMTP_HOST) || 'smtp.gmail.com',
    GMAIL_SMTP_PORT: parsePort(raw?.GMAIL_SMTP_PORT ?? proc.GMAIL_SMTP_PORT, 587),
    GMAIL_SMTP_USER: nonEmpty(raw?.GMAIL_SMTP_USER) || nonEmpty(proc.GMAIL_SMTP_USER),
    GMAIL_SMTP_APP_PASSWORD:
      nonEmpty(raw?.GMAIL_SMTP_APP_PASSWORD) || nonEmpty(proc.GMAIL_SMTP_APP_PASSWORD),
    WHATSAPP_ACCESS_TOKEN:
      nonEmpty(raw?.WHATSAPP_ACCESS_TOKEN) || nonEmpty(proc.WHATSAPP_ACCESS_TOKEN),
    WHATSAPP_PHONE_NUMBER_ID:
      nonEmpty(raw?.WHATSAPP_PHONE_NUMBER_ID) || nonEmpty(proc.WHATSAPP_PHONE_NUMBER_ID),
    WHATSAPP_OTP_TEMPLATE_NAME:
      nonEmpty(raw?.WHATSAPP_OTP_TEMPLATE_NAME) || nonEmpty(proc.WHATSAPP_OTP_TEMPLATE_NAME),
    WHATSAPP_TEMPLATE_LANG:
      nonEmpty(raw?.WHATSAPP_TEMPLATE_LANG) || nonEmpty(proc.WHATSAPP_TEMPLATE_LANG) || 'en',
    WHATSAPP_API_VERSION:
      nonEmpty(raw?.WHATSAPP_API_VERSION) || nonEmpty(proc.WHATSAPP_API_VERSION) || 'v21.0',
    TWILIO_ACCOUNT_SID:
      nonEmpty(raw?.TWILIO_ACCOUNT_SID) || nonEmpty(proc.TWILIO_ACCOUNT_SID),
    TWILIO_AUTH_TOKEN:
      nonEmpty(raw?.TWILIO_AUTH_TOKEN) || nonEmpty(proc.TWILIO_AUTH_TOKEN),
    TWILIO_WHATSAPP_FROM:
      nonEmpty(raw?.TWILIO_WHATSAPP_FROM) || nonEmpty(proc.TWILIO_WHATSAPP_FROM),
    WHATSAPP_WEBHOOK_URL:
      nonEmpty(raw?.WHATSAPP_WEBHOOK_URL) || nonEmpty(proc.WHATSAPP_WEBHOOK_URL),
    WHATSAPP_WEBHOOK_SECRET:
      nonEmpty(raw?.WHATSAPP_WEBHOOK_SECRET) || nonEmpty(proc.WHATSAPP_WEBHOOK_SECRET),
    GCS_SUPPORT_EMAIL: explicitSupportEmail || 'support@goacourierservices.com',
    GCS_SUPPORT_EMAIL_EXPLICIT: Boolean(explicitSupportEmail),
    GCS_SUPPORT_PHONE: nonEmpty(raw?.GCS_SUPPORT_PHONE) || nonEmpty(proc.GCS_SUPPORT_PHONE),
    GCS_MANAGEMENT_EMAIL: explicitManagementEmail || 'management@goacourierservices.com',
    GCS_MANAGEMENT_EMAIL_EXPLICIT: Boolean(explicitManagementEmail),
    HAS_EXPLICIT_JWT_SECRET: Boolean(explicitJwt),
    HAS_EXPLICIT_ATTACHMENT_SECRET: Boolean(explicitAttachment),
  };
}
