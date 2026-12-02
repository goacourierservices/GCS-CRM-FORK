import { PGlite, type PGliteInterface } from '@electric-sql/pglite';
import type { DbClient } from './types.js';

export class PGliteAdapter implements DbClient {
  private readonly db: PGliteInterface;

  private constructor(db: PGliteInterface) {
    this.db = db;
  }

  static async create(dataDir?: string): Promise<PGliteAdapter> {
    const instance = dataDir ? new PGlite(dataDir) : new PGlite();
    await instance.waitReady;
    return new PGliteAdapter(instance);
  }

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const res = await this.db.query<T>(sql, params);
    return res.rows;
  }

  async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows[0] ?? null;
  }

  async execute(sql: string, params: unknown[] = []): Promise<{ rowCount: number }> {
    const res = await this.db.query(sql, params);
    return { rowCount: res.affectedRows ?? 0 };
  }

  async execRaw(sql: string): Promise<void> {
    await this.db.exec(sql);
  }

  async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      const txClient: DbClient = {
        query: async <R = Record<string, unknown>>(sql: string, params: unknown[] = []) => {
          const res = await tx.query<R>(sql, params);
          return res.rows;
        },
        queryOne: async <R = Record<string, unknown>>(sql: string, params: unknown[] = []) => {
          const res = await tx.query<R>(sql, params);
          return res.rows[0] ?? null;
        },
        execute: async (sql: string, params: unknown[] = []) => {
          const res = await tx.query(sql, params);
          return { rowCount: res.affectedRows ?? 0 };
        },
        execRaw: async (sql: string) => {
          await tx.exec(sql);
        },
        transaction: async <R>(nestedFn: (innerTx: DbClient) => Promise<R>) => nestedFn(txClient),
      };
      return fn(txClient);
    });
  }

  async close(): Promise<void> {
    await this.db.close();
  }
}
