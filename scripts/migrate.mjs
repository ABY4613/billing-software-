import fs from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import pg from 'pg';

const { Pool } = pg;

async function runMigration() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('ERROR: DATABASE_URL environment variable is required to run migrations.');
    process.exit(1);
  }

  const sslRequired =
    !databaseUrl.includes('localhost') && !databaseUrl.includes('127.0.0.1');

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: sslRequired ? { rejectUnauthorized: false } : false,
  });

  const migrationPath = path.resolve('supabase/migrations/001_initial_schema.sql');
  const sql = await fs.readFile(migrationPath, 'utf8');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(sql);

    const existingAdmins = await client.query('SELECT COUNT(*)::int AS count FROM admin_users');
    if (existingAdmins.rows[0].count === 0) {
      const username = (process.env.ADMIN_USERNAME || 'admin').trim();
      const password = process.env.ADMIN_PASSWORD;
      if (!password || password.length < 8) {
        throw new Error(
          'ADMIN_PASSWORD environment variable (min 8 chars) is required to seed the initial admin user.'
        );
      }
      const passwordHash = await bcrypt.hash(password, 12);
      await client.query(
        'INSERT INTO admin_users (username, password_hash, role, is_active) VALUES ($1, $2, $3, TRUE)',
        [username, passwordHash, 'admin']
      );
      console.log(`Seeded initial admin user "${username}".`);
    }

    await client.query('COMMIT');
    console.log('Database migration 001_initial_schema.sql applied successfully.');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', err.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();
