import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { Files } from 'files-sdk';
import { neon } from 'files-sdk/neon';

export interface AttachmentStorage {
  put(key: string, bytes: Uint8Array, mimeType: string): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  delete?(key: string): Promise<void>;
}

export class LocalFileStorage implements AttachmentStorage {
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = resolve(baseDir);
  }

  private resolveSafe(key: string): string {
    const cleaned = key.replace(/^\/+/, '');
    const target = resolve(this.baseDir, cleaned);
    if (!target.startsWith(this.baseDir)) {
      throw new Error('Invalid storage key path traversal attempt');
    }
    return target;
  }

  async put(key: string, bytes: Uint8Array): Promise<void> {
    const fullPath = this.resolveSafe(key);
    await mkdir(dirname(fullPath), { recursive: true });
    await writeFile(fullPath, bytes);
  }

  async get(key: string): Promise<Uint8Array | null> {
    try {
      const fullPath = this.resolveSafe(key);
      const buf = await readFile(fullPath);
      return new Uint8Array(buf);
    } catch {
      return null;
    }
  }

  async delete(key: string): Promise<void> {
    try {
      const fullPath = this.resolveSafe(key);
      await unlink(fullPath);
    } catch {
      // Ignore missing files during retention/ticket cleanup
    }
  }
}

export class MemoryStorage implements AttachmentStorage {
  private readonly store = new Map<string, Uint8Array>();

  async put(key: string, bytes: Uint8Array): Promise<void> {
    this.store.set(key, new Uint8Array(bytes));
  }

  async get(key: string): Promise<Uint8Array | null> {
    return this.store.get(key) ?? null;
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }
}

export interface R2BucketLike {
  put(key: string, value: Uint8Array, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
  delete?(key: string): Promise<unknown>;
}

export class R2BucketStorage implements AttachmentStorage {
  private readonly bucket: R2BucketLike;

  constructor(bucket: R2BucketLike) {
    this.bucket = bucket;
  }

  async put(key: string, bytes: Uint8Array, mimeType: string): Promise<void> {
    await this.bucket.put(key, bytes, { httpMetadata: { contentType: mimeType } });
  }

  async get(key: string): Promise<Uint8Array | null> {
    const obj = await this.bucket.get(key);
    if (!obj) return null;
    return new Uint8Array(await obj.arrayBuffer());
  }

  async delete(key: string): Promise<void> {
    if (this.bucket.delete) {
      await this.bucket.delete(key).catch(() => undefined);
    }
  }
}

/**
 * Neon Object Storage adapter backed by Files SDK (`files-sdk/neon`).
 * Reads AWS_ENDPOINT_URL_S3, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, and AWS_REGION from env.
 */
export class NeonObjectStorage implements AttachmentStorage {
  private readonly files: Files;

  constructor(bucket = 'uploads') {
    this.files = new Files({ adapter: neon({ bucket }) });
  }

  async put(key: string, bytes: Uint8Array, mimeType: string): Promise<void> {
    await this.files.upload(key, bytes, { contentType: mimeType });
  }

  async get(key: string): Promise<Uint8Array | null> {
    try {
      const file = await this.files.download(key);
      return new Uint8Array(await file.arrayBuffer());
    } catch {
      return null;
    }
  }
}
