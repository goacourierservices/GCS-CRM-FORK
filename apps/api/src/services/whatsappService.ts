import type { AppEnv } from '../lib/env.js';

export interface SendWhatsAppOtpInput {
  toPhone: string;
  customerName: string;
  ticketNumber: string;
  otpCode: string;
}

export interface SendWhatsAppOtpResult {
  sent: boolean;
  provider: 'meta-cloud' | 'twilio' | 'webhook' | 'dev-sink' | 'unconfigured';
  messageId?: string;
  error?: string;
}

export function normalizeWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

export function formatE164Phone(phone: string): string {
  const digits = normalizeWhatsAppDigits(phone);
  return digits ? `+${digits}` : phone.trim();
}

export function maskPhoneNumber(phone: string): string {
  const e164 = formatE164Phone(phone);
  const digits = e164.replace(/[^\d]/g, '');
  if (digits.length <= 4) return '****';
  const last4 = digits.slice(-4);
  if (e164.startsWith('+91') && digits.length >= 12) {
    return `+91 ******${last4}`;
  }
  const ccLen = Math.max(1, digits.length - 10);
  const cc = digits.slice(0, ccLen);
  const maskedLen = Math.max(4, digits.length - ccLen - 4);
  return `+${cc} ${'*'.repeat(maskedLen)}${last4}`;
}

export function hasWhatsAppProviderConfigured(env: AppEnv): boolean {
  return Boolean(
    (env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID) ||
      (env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_WHATSAPP_FROM) ||
      env.WHATSAPP_WEBHOOK_URL
  );
}

export async function sendWhatsAppOtp(
  env: AppEnv,
  input: SendWhatsAppOtpInput
): Promise<SendWhatsAppOtpResult> {
  const digits = normalizeWhatsAppDigits(input.toPhone);
  const e164 = `+${digits}`;
  const messageText =
    `Goa Courier Services™ Helpdesk: Your verification code for ticket ${input.ticketNumber} is ${input.otpCode}. ` +
    `Valid for 10 minutes. Do not share this code with anyone.`;

  // 1. Meta WhatsApp Business Cloud API
  if (env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID) {
    const version = env.WHATSAPP_API_VERSION || 'v21.0';
    const url = `https://graph.facebook.com/${encodeURIComponent(version)}/${encodeURIComponent(
      env.WHATSAPP_PHONE_NUMBER_ID
    )}/messages`;

    const payload = env.WHATSAPP_OTP_TEMPLATE_NAME
      ? {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: digits,
          type: 'template',
          template: {
            name: env.WHATSAPP_OTP_TEMPLATE_NAME,
            language: { code: env.WHATSAPP_TEMPLATE_LANG || 'en' },
            components: [
              {
                type: 'body',
                parameters: [{ type: 'text', text: input.otpCode }],
              },
            ],
          },
        }
      : {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: digits,
          type: 'text',
          text: {
            preview_url: false,
            body: messageText,
          },
        };

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errBody = await response.text();
        return {
          sent: false,
          provider: 'meta-cloud',
          error: `Meta WhatsApp API HTTP ${response.status}: ${errBody.slice(0, 240)}`,
        };
      }

      const data = (await response.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
      };
      return {
        sent: true,
        provider: 'meta-cloud',
        messageId: data.messages?.[0]?.id,
      };
    } catch (err) {
      return {
        sent: false,
        provider: 'meta-cloud',
        error: err instanceof Error ? err.message : 'Meta WhatsApp network error',
      };
    }
  }

  // 2. Twilio WhatsApp API
  if (env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_WHATSAPP_FROM) {
    const fromVal = env.TWILIO_WHATSAPP_FROM.startsWith('whatsapp:')
      ? env.TWILIO_WHATSAPP_FROM
      : `whatsapp:${env.TWILIO_WHATSAPP_FROM}`;
    const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(
      env.TWILIO_ACCOUNT_SID
    )}/Messages.json`;

    const form = new URLSearchParams({
      From: fromVal,
      To: `whatsapp:${e164}`,
      Body: messageText,
    });

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`)}`,
        },
        body: form.toString(),
      });

      if (!response.ok) {
        const errBody = await response.text();
        return {
          sent: false,
          provider: 'twilio',
          error: `Twilio WhatsApp HTTP ${response.status}: ${errBody.slice(0, 240)}`,
        };
      }

      const data = (await response.json().catch(() => ({}))) as { sid?: string };
      return {
        sent: true,
        provider: 'twilio',
        messageId: data.sid,
      };
    } catch (err) {
      return {
        sent: false,
        provider: 'twilio',
        error: err instanceof Error ? err.message : 'Twilio WhatsApp network error',
      };
    }
  }

  // 3. Generic WhatsApp Provider Webhook
  if (env.WHATSAPP_WEBHOOK_URL) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(env.WHATSAPP_WEBHOOK_URL);
    } catch {
      return {
        sent: false,
        provider: 'webhook',
        error: 'Invalid WHATSAPP_WEBHOOK_URL configured on server.',
      };
    }

    const allowedProtocol =
      env.APP_ENV === 'production'
        ? parsedUrl.protocol === 'https:'
        : parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:';
    if (!allowedProtocol) {
      return {
        sent: false,
        provider: 'webhook',
        error: 'Unsupported WHATSAPP_WEBHOOK_URL protocol.',
      };
    }

    try {
      const response = await fetch(parsedUrl.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(env.WHATSAPP_WEBHOOK_SECRET
            ? { 'X-Webhook-Secret': env.WHATSAPP_WEBHOOK_SECRET }
            : {}),
        },
        body: JSON.stringify({
          channel: 'WHATSAPP',
          to: e164,
          digits,
          customerName: input.customerName,
          ticketNumber: input.ticketNumber,
          otpCode: input.otpCode,
          message: messageText,
        }),
      });

      if (!response.ok) {
        const errBody = await response.text();
        return {
          sent: false,
          provider: 'webhook',
          error: `WhatsApp webhook HTTP ${response.status}: ${errBody.slice(0, 240)}`,
        };
      }

      const data = (await response.json().catch(() => ({}))) as { messageId?: string; id?: string };
      return {
        sent: true,
        provider: 'webhook',
        messageId: data.messageId || data.id,
      };
    } catch (err) {
      return {
        sent: false,
        provider: 'webhook',
        error: err instanceof Error ? err.message : 'WhatsApp webhook network error',
      };
    }
  }

  // 4. Development / Test local sink
  if (env.APP_ENV === 'development' || env.APP_ENV === 'test') {
    console.info(`[GCS WhatsApp Dev Sink] To: ${e164} | Ticket: ${input.ticketNumber} | OTP: ${input.otpCode}`);
    return {
      sent: true,
      provider: 'dev-sink',
      messageId: `dev-wa-${Date.now()}`,
    };
  }

  return {
    sent: false,
    provider: 'unconfigured',
    error: 'WhatsApp OTP provider is not configured on the server.',
  };
}

export function buildWhatsAppClickToChatUrl(phone: string, text: string): string {
  const digits = normalizeWhatsAppDigits(phone);
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export interface SendWhatsAppCustomerMessageInput {
  toPhone: string;
  customerName: string;
  ticketNumber: string;
  message: string;
  pdfUrl?: string;
  pdfFilename?: string;
  pdfBase64?: string;
}

function isPublicHttpsUrl(url?: string): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname !== 'localhost' &&
      parsed.hostname !== '127.0.0.1'
    );
  } catch {
    return false;
  }
}

export async function sendWhatsAppCustomerMessage(
  env: AppEnv,
  input: SendWhatsAppCustomerMessageInput
): Promise<SendWhatsAppOtpResult> {
  const digits = normalizeWhatsAppDigits(input.toPhone);
  const e164 = `+${digits}`;

  // 1. Meta WhatsApp Business Cloud API
  if (env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID) {
    const version = env.WHATSAPP_API_VERSION || 'v21.0';
    const url = `https://graph.facebook.com/${encodeURIComponent(version)}/${encodeURIComponent(
      env.WHATSAPP_PHONE_NUMBER_ID
    )}/messages`;

    try {
      const textRes = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: digits,
          type: 'text',
          text: {
            preview_url: true,
            body: input.message,
          },
        }),
      });

      if (!textRes.ok) {
        const errBody = await textRes.text();
        return {
          sent: false,
          provider: 'meta-cloud',
          error: `Meta WhatsApp API HTTP ${textRes.status}: ${errBody.slice(0, 240)}`,
        };
      }

      const data = (await textRes.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
      };

      // Send PDF as a native WhatsApp document message when publicly reachable over HTTPS
      if (isPublicHttpsUrl(input.pdfUrl)) {
        await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: digits,
            type: 'document',
            document: {
              link: input.pdfUrl,
              filename: input.pdfFilename || `${input.ticketNumber}-reference-summary.pdf`,
              caption: `Ticket ${input.ticketNumber} Reference Summary`,
            },
          }),
        }).catch(() => undefined);
      }

      return {
        sent: true,
        provider: 'meta-cloud',
        messageId: data.messages?.[0]?.id,
      };
    } catch (err) {
      return {
        sent: false,
        provider: 'meta-cloud',
        error: err instanceof Error ? err.message : 'Meta WhatsApp network error',
      };
    }
  }

  // 2. Twilio WhatsApp API
  if (env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_WHATSAPP_FROM) {
    const fromVal = env.TWILIO_WHATSAPP_FROM.startsWith('whatsapp:')
      ? env.TWILIO_WHATSAPP_FROM
      : `whatsapp:${env.TWILIO_WHATSAPP_FROM}`;
    const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(
      env.TWILIO_ACCOUNT_SID
    )}/Messages.json`;

    const form = new URLSearchParams({
      From: fromVal,
      To: `whatsapp:${e164}`,
      Body: input.message,
    });
    if (isPublicHttpsUrl(input.pdfUrl)) {
      form.set('MediaUrl', input.pdfUrl);
    }

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`)}`,
        },
        body: form.toString(),
      });

      if (!response.ok) {
        const errBody = await response.text();
        return {
          sent: false,
          provider: 'twilio',
          error: `Twilio WhatsApp HTTP ${response.status}: ${errBody.slice(0, 240)}`,
        };
      }

      const data = (await response.json().catch(() => ({}))) as { sid?: string };
      return {
        sent: true,
        provider: 'twilio',
        messageId: data.sid,
      };
    } catch (err) {
      return {
        sent: false,
        provider: 'twilio',
        error: err instanceof Error ? err.message : 'Twilio WhatsApp network error',
      };
    }
  }

  // 3. Generic WhatsApp Provider Webhook
  if (env.WHATSAPP_WEBHOOK_URL) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(env.WHATSAPP_WEBHOOK_URL);
    } catch {
      return {
        sent: false,
        provider: 'webhook',
        error: 'Invalid WHATSAPP_WEBHOOK_URL configured on server.',
      };
    }

    const allowedProtocol =
      env.APP_ENV === 'production'
        ? parsedUrl.protocol === 'https:'
        : parsedUrl.protocol === 'https:' || parsedUrl.protocol === 'http:';
    if (!allowedProtocol) {
      return {
        sent: false,
        provider: 'webhook',
        error: 'Unsupported WHATSAPP_WEBHOOK_URL protocol.',
      };
    }

    try {
      const response = await fetch(parsedUrl.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(env.WHATSAPP_WEBHOOK_SECRET
            ? { 'X-Webhook-Secret': env.WHATSAPP_WEBHOOK_SECRET }
            : {}),
        },
        body: JSON.stringify({
          channel: 'WHATSAPP',
          type: 'CUSTOMER_DIRECT_MESSAGE',
          to: e164,
          digits,
          customerName: input.customerName,
          ticketNumber: input.ticketNumber,
          message: input.message,
          pdfUrl: input.pdfUrl,
          pdfFilename: input.pdfFilename,
          pdfBase64: input.pdfBase64,
        }),
      });

      if (!response.ok) {
        const errBody = await response.text();
        return {
          sent: false,
          provider: 'webhook',
          error: `WhatsApp webhook HTTP ${response.status}: ${errBody.slice(0, 240)}`,
        };
      }

      const data = (await response.json().catch(() => ({}))) as { messageId?: string; id?: string };
      return {
        sent: true,
        provider: 'webhook',
        messageId: data.messageId || data.id,
      };
    } catch (err) {
      return {
        sent: false,
        provider: 'webhook',
        error: err instanceof Error ? err.message : 'WhatsApp webhook network error',
      };
    }
  }

  // 4. Development / Test local sink
  if (env.APP_ENV === 'development' || env.APP_ENV === 'test') {
    console.info(
      `[GCS WhatsApp Direct Dev Sink] To: ${e164} | Ticket: ${input.ticketNumber} | PDF: ${input.pdfFilename || 'none'}`
    );
    return {
      sent: true,
      provider: 'dev-sink',
      messageId: `dev-wa-direct-${Date.now()}`,
    };
  }

  return {
    sent: false,
    provider: 'unconfigured',
    error: 'WhatsApp provider is not configured on the server. Use the Open WhatsApp link to send directly.',
  };
}
