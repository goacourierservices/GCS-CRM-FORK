import { Pool, type PoolClient } from 'pg';
import type { DbClient } from './types.js';

function createClientWrapper(client: PoolClient | Pool): DbClient {
  return {
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const res = await client.query(sql, params);
      return res.rows as T[];
    },
    async queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
      const res = await client.query(sql, params);
      return (res.rows[0] as T) ?? null;
    },
    async execute(sql: string, params: unknown[] = []): Promise<{ rowCount: number }> {
      const res = await client.query(sql, params);
      return { rowCount: res.rowCount ?? 0 };
    },
    async execRaw(sql: string): Promise<void> {
      await client.query(sql);
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      if (client instanceof Pool) {
        const conn = await client.connect();
        try {
          await conn.query('BEGIN');
          const txWrapper = createClientWrapper(conn);
          const result = await fn(txWrapper);
          await conn.query('COMMIT');
          return result;
        } catch (err) {
          await conn.query('ROLLBACK');
          throw err;
        } finally {
          conn.release();
        }
      }
      return fn(createClientWrapper(client));
    },
  };
}

export class PgAdapter implements DbClient {
  private readonly pool: Pool;
  private readonly wrapper: DbClient;

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString });
    this.wrapper = createClientWrapper(this.pool);
  }

  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]> {
    return this.wrapper.query<T>(sql, params);
  }
  queryOne<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null> {
    return this.wrapper.queryOne<T>(sql, params);
  }
  execute(sql: string, params?: unknown[]): Promise<{ rowCount: number }> {
    return this.wrapper.execute(sql, params);
  }
  execRaw(sql: string): Promise<void> {
    return this.wrapper.execRaw(sql);
  }
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    return this.wrapper.transaction(fn);
  }
  async close(): Promise<void> {
    await this.pool.end();
  }
}
