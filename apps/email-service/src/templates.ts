import { wrapHelpdeskEmailHtml } from '@gcs/shared';

export function wrapEmailHtml(subject: string, plainTextBody: string): string {
  return wrapHelpdeskEmailHtml(subject, plainTextBody);
}
