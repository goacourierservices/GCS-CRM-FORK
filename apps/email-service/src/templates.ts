import { sanitizeTextForHtml } from '@gcs/shared';

export function wrapEmailHtml(subject: string, plainTextBody: string): string {
  const safeSubject = sanitizeTextForHtml(subject);
  const safeBody = sanitizeTextForHtml(plainTextBody).replaceAll('\n', '<br />');

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>${safeSubject}</title></head>
<body style="margin:0;padding:24px;background:#f4f6f9;font-family:Segoe UI,Arial,sans-serif;color:#1e293b;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;margin:0 auto;background:#ffffff;border-radius:8px;overflow:hidden;border:1px solid #e2e8f0;">
    <tr>
      <td style="background:#0f2942;padding:20px 24px;color:#ffffff;">
        <div style="font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#93c5fd;">Goa Courier Services™</div>
        <div style="font-size:20px;font-weight:700;margin-top:4px;">GCS HELPDESK</div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;font-size:14px;line-height:1.6;">
        ${safeBody}
      </td>
    </tr>
    <tr>
      <td style="background:#f8fafc;padding:16px 24px;font-size:12px;color:#64748b;border-top:1px solid #e2e8f0;">
        Every Issue Matters. Every Ticket Tracked. &bull; Goa Courier Services™
      </td>
    </tr>
  </table>
</body>
</html>`;
}
