import { Pool } from '@neondatabase/serverless';
import type { DbClient } from './types.js';

/**
 * Serverless PostgreSQL adapter for Cloudflare Workers (Neon or Supabase pooler).
 */
export class NeonAdapter implements DbClient {
  private readonly connectionString: string;

  constructor(connectionString: string) {
    this.connectionString = connectionString;
  }

  private getPool(): Pool {
    return new Pool({ connectionString: this.connectionString });
  }

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const pool = this.getPool();
    try {
      const res = await pool.query(sql, params);
      return res.rows as T[];
    } finally {
      await pool.end();
    }
  }

  async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows[0] ?? null;
  }

  async execute(sql: string, params: unknown[] = []): Promise<{ rowCount: number }> {
    const pool = this.getPool();
    try {
      const res = await pool.query(sql, params);
      return { rowCount: res.rowCount ?? 0 };
    } finally {
      await pool.end();
    }
  }

  async execRaw(sql: string): Promise<void> {
    const pool = this.getPool();
    try {
      await pool.query(sql);
    } finally {
      await pool.end();
    }
  }

  async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    const pool = this.getPool();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const txClient: DbClient = {
        query: async <R = Record<string, unknown>>(sql: string, params: unknown[] = []) => {
          const res = await client.query(sql, params);
          return res.rows as R[];
        },
        queryOne: async <R = Record<string, unknown>>(sql: string, params: unknown[] = []) => {
          const res = await client.query(sql, params);
          return (res.rows[0] as R) ?? null;
        },
        execute: async (sql: string, params: unknown[] = []) => {
          const res = await client.query(sql, params);
          return { rowCount: res.rowCount ?? 0 };
        },
        execRaw: async (sql: string) => {
          await client.query(sql);
        },
        transaction: async <R>(nested: (inner: DbClient) => Promise<R>) => nested(txClient),
      };
      const out = await fn(txClient);
      await client.query('COMMIT');
      return out;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
      await pool.end();
    }
  }
}
