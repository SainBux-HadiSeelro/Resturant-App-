import "server-only";
import { Pool, type PoolClient } from "pg";

const g = globalThis as unknown as { __posPool?: Pool };

export const TZ = process.env.APP_TZ || "Asia/Karachi";

export function pool(): Pool {
  if (!g.__posPool) {
    if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL set nahi hai (.env dekhein)");
    g.__posPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 10,
      // Har connection par restaurant ka local waqt, taake "aaj" aur bill ki tareekh sahi hon
      options: `-c timezone=${TZ}`,
    });
  }
  return g.__posPool;
}

export async function q<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const r = await pool().query(sql, params);
  return r.rows as T[];
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  try {
    await c.query("BEGIN");
    const out = await fn(c);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
