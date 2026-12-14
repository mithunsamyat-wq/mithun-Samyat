import { existsSync } from 'fs';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const TRANSIENT_DB_CODES = new Set([
  'ENOENT',
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EPIPE',
  '57P03',
  '57P01',
  '08006',
  '08001',
]);

export function isTransientDbConnectionError(err: unknown, depth = 0): boolean {
  if (!err || depth > 4) return false;
  if (typeof err === 'object') {
    const record = err as { code?: unknown; errno?: unknown; message?: unknown; cause?: unknown };
    if (typeof record.code === 'string' && TRANSIENT_DB_CODES.has(record.code)) {
      return true;
    }
    if (typeof record.errno === 'string' && TRANSIENT_DB_CODES.has(record.errno)) {
      return true;
    }
    if (
      typeof record.message === 'string' &&
      /connect ENOENT|ECONNREFUSED|ECONNRESET|database system is starting up|Connection terminated unexpectedly/i.test(
        record.message
      )
    ) {
      return true;
    }
    if (record.cause && isTransientDbConnectionError(record.cause, depth + 1)) {
      return true;
    }
  }
  const str = String(err ?? '');
  return /connect ENOENT|ECONNREFUSED|ECONNRESET|database system is starting up/i.test(str);
}

async function waitForUnixSocketIfConfigured(maxWaitMs = 2500): Promise<void> {
  const host = (process.env.SQL_HOST || '').trim();
  if (!host.startsWith('/')) return;
  const socketPath = `${host.replace(/\/+$/, '')}/.s.PGSQL.5432`;
  if (existsSync(socketPath)) return;
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    await new Promise<void>((resolve) => setTimeout(resolve, 250));
    if (existsSync(socketPath)) return;
  }
}

export async function withDbRetry<T>(
  operation: () => Promise<T>,
  label = 'dbQuery',
  maxAttempts = 4
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      return await operation();
    } catch (err) {
      lastErr = err;
      if (!isTransientDbConnectionError(err) || attempt >= maxAttempts - 1) {
        throw err;
      }
      await waitForUnixSocketIfConfigured(2000);
      const jitterMs = 250 + attempt * 350 + Math.floor(Math.random() * 150);
      console.warn(
        `[DB] Transient connection error during ${label} (attempt ${attempt + 1}/${maxAttempts}); retrying in ${jitterMs}ms...`
      );
      await new Promise<void>((resolve) => setTimeout(resolve, jitterMs));
    }
  }
  throw lastErr;
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 10,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });

