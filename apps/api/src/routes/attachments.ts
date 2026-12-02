import { Hono } from 'hono';
import type { HonoVariables } from '../types.js';
import { verifyAttachmentToken } from '../lib/crypto.js';

export const attachmentRoutes = new Hono<{ Variables: HonoVariables }>();

attachmentRoutes.get('/:id/download', async (c) => {
  const id = c.req.param('id');
  const token = c.req.query('token') || '';
  const exp = Number(c.req.query('exp') || '0');
  const env = c.get('env');
  const db = c.get('db');
  const storage = c.get('storage');

  const valid = await verifyAttachmentToken(id, exp, token, env.ATTACHMENT_SIGNING_SECRET);
  if (!valid) {
    return c.json({ error: 'Attachment download link is invalid or expired.' }, 403);
  }

  const row = await db.queryOne<{
    original_filename: string;
    storage_key: string;
    mime_type: string;
  }>(`SELECT original_filename, storage_key, mime_type FROM attachments WHERE id = $1`, [id]);

  if (!row) {
    return c.json({ error: 'Attachment not found.' }, 404);
  }

  const bytes = await storage.get(row.storage_key);
  if (!bytes) {
    return c.json({ error: 'Attachment binary missing from storage.' }, 404);
  }

  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      'Content-Type': row.mime_type,
      'Content-Disposition': `attachment; filename="${row.original_filename.replaceAll('"', '')}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
});
