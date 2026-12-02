import pg from 'pg';
import bcrypt from 'bcryptjs';

const { Pool } = pg;

const globalForDb = globalThis;

export function isDatabaseConfigured() {
  return Boolean(process.env.DATABASE_URL || globalForDb.__htTestPool);
}

export function setTestPool(poolInstance) {
  globalForDb.__htTestPool = poolInstance;
}

export function getPool() {
  if (globalForDb.__htTestPool) {
    return globalForDb.__htTestPool;
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    const err = new Error(
      'Database connection is not configured. Set DATABASE_URL in environment variables.'
    );
    err.code = 'DB_NOT_CONFIGURED';
    throw err;
  }

  if (!globalForDb.__htPgPool) {
    const isLocal =
      databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1');
    globalForDb.__htPgPool = new Pool({
      connectionString: databaseUrl,
      max: 10,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 10000,
      ssl: isLocal ? false : { rejectUnauthorized: false },
    });
  }

  return globalForDb.__htPgPool;
}

export async function query(text, params = []) {
  const pool = getPool();
  return pool.query(text, params);
}

/**
 * Execute callback inside an ACID PostgreSQL transaction.
 */
export async function withTransaction(fn) {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback errors
    }
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Ensure an initial admin user exists when ADMIN_USERNAME and ADMIN_PASSWORD are provided.
 */
export async function ensureInitialAdminSeeded() {
  const existing = await query('SELECT COUNT(*)::int AS count FROM admin_users');
  if (existing.rows[0].count > 0) return;

  const username = (process.env.ADMIN_USERNAME || 'admin').trim();
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return;

  const hash = await bcrypt.hash(password, 12);
  await query(
    'INSERT INTO admin_users (username, password_hash, role, is_active) VALUES ($1, $2, $3, TRUE) ON CONFLICT (username) DO NOTHING',
    [username, hash, 'admin']
  );
}
