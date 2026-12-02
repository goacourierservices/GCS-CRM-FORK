import { detectAllowedFileType } from '@gcs/shared';
import type { DbClient } from '../db/types.js';
import type { AttachmentStorage } from '../lib/storage.js';
import { sha256Hex, signAttachmentToken } from '../lib/crypto.js';

export interface UploadedFileInput {
  filename: string;
  bytes: Uint8Array;
}

export async function getAttachmentConfig(db: DbClient): Promise<{
  maxFiles: number;
  maxSizeBytes: number;
  allowedMimeTypes: string[];
}> {
  const row = await db.queryOne<{
    value: { maxFiles?: number; maxSizeBytes?: number; allowedMimeTypes?: string[] };
  }>(`SELECT value FROM system_settings WHERE key = 'attachments'`);

  return {
    maxFiles: row?.value?.maxFiles ?? 5,
    maxSizeBytes: row?.value?.maxSizeBytes ?? 5 * 1024 * 1024,
    allowedMimeTypes: row?.value?.allowedMimeTypes ?? ['image/jpeg', 'image/png', 'application/pdf'],
  };
}

export async function validateAttachments(
  db: DbClient,
  files: UploadedFileInput[]
): Promise<{ valid: boolean; error?: string; detectedTypes?: Array<'image/jpeg' | 'image/png' | 'application/pdf'> }> {
  const cfg = await getAttachmentConfig(db);
  if (files.length > cfg.maxFiles) {
    return { valid: false, error: `Maximum ${cfg.maxFiles} supporting documents are allowed.` };
  }

  const detectedTypes: Array<'image/jpeg' | 'image/png' | 'application/pdf'> = [];
  for (const file of files) {
    if (file.bytes.byteLength === 0) {
      return { valid: false, error: `File "${file.filename}" is empty.` };
    }
    if (file.bytes.byteLength > cfg.maxSizeBytes) {
      const mb = Math.round(cfg.maxSizeBytes / (1024 * 1024));
      return { valid: false, error: `File "${file.filename}" exceeds the ${mb} MB limit.` };
    }
    const detected = detectAllowedFileType(file.bytes);
    if (!detected || !cfg.allowedMimeTypes.includes(detected)) {
      return {
        valid: false,
        error: `File "${file.filename}" has unsupported or mismatched content. Only valid JPG, JPEG, PNG, and PDF files are permitted.`,
      };
    }
    detectedTypes.push(detected);
  }

  return { valid: true, detectedTypes };
}

export async function saveValidatedAttachments(params: {
  tx: DbClient;
  storage: AttachmentStorage;
  ticketId: string;
  commentId?: string | null;
  investigationId?: string | null;
  uploadedByType: 'CUSTOMER' | 'EMPLOYEE';
  uploadedByProfileId?: string | null;
  isPrivate?: boolean;
  files: UploadedFileInput[];
  detectedTypes: Array<'image/jpeg' | 'image/png' | 'application/pdf'>;
}): Promise<Array<{ id: string; originalFilename: string; mimeType: string; sizeBytes: number }>> {
  const saved: Array<{ id: string; originalFilename: string; mimeType: string; sizeBytes: number }> = [];

  for (let i = 0; i < params.files.length; i++) {
    const file = params.files[i];
    const mimeType = params.detectedTypes[i];
    const hash = await sha256Hex(file.bytes);
    const safeName = file.filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'document';
    const storageKey = `tickets/${params.ticketId}/${crypto.randomUUID()}-${safeName}`;

    await params.storage.put(storageKey, file.bytes, mimeType);

    const row = await params.tx.queryOne<{ id: string }>(
      `INSERT INTO attachments (
         ticket_id, comment_id, investigation_id, uploaded_by_type, uploaded_by_profile_id,
         is_private, original_filename, storage_key, mime_type, size_bytes, sha256_hash
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING id`,
      [
        params.ticketId,
        params.commentId ?? null,
        params.investigationId ?? null,
        params.uploadedByType,
        params.uploadedByProfileId ?? null,
        Boolean(params.isPrivate),
        file.filename.slice(0, 255),
        storageKey,
        mimeType,
        file.bytes.byteLength,
        hash,
      ]
    );

    if (row) {
      saved.push({
        id: row.id,
        originalFilename: file.filename.slice(0, 255),
        mimeType,
        sizeBytes: file.bytes.byteLength,
      });
    }
  }

  return saved;
}

export async function createSignedDownloadPath(attachmentId: string, secret: string): Promise<string> {
  const { token, exp } = await signAttachmentToken(attachmentId, secret, 600);
  return `/api/attachments/${attachmentId}/download?exp=${exp}&token=${encodeURIComponent(token)}`;
}
