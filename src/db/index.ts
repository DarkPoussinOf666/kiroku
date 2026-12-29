import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export function hasDatabaseConfig(): boolean {
  return Boolean(
    process.env.DATABASE_URL ||
      process.env.SQL_INSTANCE_CONNECTION_NAME ||
      process.env.SQL_HOST
  );
}

export const createPool = () => {
  if (!global._postgresPool) {
    if (process.env.DATABASE_URL) {
      global._postgresPool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: process.env.SQL_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
        max: 10,
        connectionTimeoutMillis: 15000,
      });
    } else {
      const host = process.env.SQL_INSTANCE_CONNECTION_NAME
        ? `/cloudsql/${process.env.SQL_INSTANCE_CONNECTION_NAME}`
        : process.env.SQL_HOST;
      const isUnixSocket = Boolean(host && host.startsWith('/'));

      global._postgresPool = new Pool({
        host,
        port: isUnixSocket
          ? undefined
          : process.env.SQL_PORT
          ? Number(process.env.SQL_PORT)
          : 5432,
        user: process.env.SQL_USER,
        password: process.env.SQL_PASSWORD,
        database: process.env.SQL_DB_NAME,
        ssl:
          !isUnixSocket && process.env.SQL_SSL === 'true'
            ? { rejectUnauthorized: false }
            : undefined,
        max: 10,
        connectionTimeoutMillis: 15000,
      });
    }

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();

export const db = drizzle(pool, { schema });
