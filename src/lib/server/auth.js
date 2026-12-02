import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import { getStore, isDatabaseConfigured } from './store.js';

export const SESSION_COOKIE_NAME = 'ht_admin_session';

const globalForRate = globalThis;
if (!globalForRate.__htRateBuckets) {
  globalForRate.__htRateBuckets = new Map();
}

function getAuthSecretKey() {
  const envSecret = process.env.AUTH_SECRET;
  if (envSecret && envSecret.length >= 16) {
    return new TextEncoder().encode(envSecret);
  }

  if (process.env.VERCEL === '1') {
    const err = new Error('AUTH_SECRET environment variable (min 16 chars) is not configured.');
    err.code = 'AUTH_NOT_CONFIGURED';
    throw err;
  }

  // Locally generate and persist a random 32-byte secret in gitignored data/.auth-secret
  if (!globalForRate.__htLocalSecret) {
    const secretFile = path.resolve(process.cwd(), 'data', '.auth-secret');
    if (fs.existsSync(secretFile)) {
      globalForRate.__htLocalSecret = fs.readFileSync(secretFile, 'utf8').trim();
    } else {
      fs.mkdirSync(path.dirname(secretFile), { recursive: true });
      const generated = crypto.randomBytes(32).toString('hex');
      fs.writeFileSync(secretFile, generated, 'utf8');
      globalForRate.__htLocalSecret = generated;
    }
  }
  return new TextEncoder().encode(globalForRate.__htLocalSecret);
}

export async function hashPassword(plain) {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(plain, hash) {
  return bcrypt.compare(plain, hash);
}

export async function createSessionToken(user) {
  const secretKey = getAuthSecretKey();
  return new SignJWT({
    sub: String(user.id),
    username: user.username,
    role: user.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('12h')
    .sign(secretKey);
}

export async function verifySessionToken(token) {
  if (!token) return null;
  try {
    const secretKey = getAuthSecretKey();
    const { payload } = await jwtVerify(token, secretKey);
    return {
      userId: Number(payload.sub),
      username: String(payload.username || ''),
      role: String(payload.role || 'staff'),
    };
  } catch {
    return null;
  }
}

export function extractCookie(request, cookieName) {
  const cookieHeader = request.headers.get('cookie') || '';
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const [k, ...rest] = part.trim().split('=');
    if (k === cookieName) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return null;
}

export async function getSessionFromRequest(request) {
  const token = extractCookie(request, SESSION_COOKIE_NAME);
  return verifySessionToken(token);
}

export async function requireAdmin(request, allowedRoles = ['admin', 'staff']) {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return { ok: false, status: 401, error: 'Authentication required.' };
  }
  if (!allowedRoles.includes(session.role)) {
    return { ok: false, status: 403, error: 'Insufficient permissions.' };
  }
  return { ok: true, session };
}

export function getClientIp(request) {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return request.headers.get('x-real-ip') || 'unknown';
}

export function checkRateLimit(bucketKey, { maxRequests = 20, windowMs = 60_000 } = {}) {
  const now = Date.now();
  const buckets = globalForRate.__htRateBuckets;
  const entry = buckets.get(bucketKey) || [];
  const valid = entry.filter((ts) => now - ts < windowMs);
  if (valid.length >= maxRequests) {
    buckets.set(bucketKey, valid);
    return { allowed: false, retryAfterSec: Math.ceil(windowMs / 1000) };
  }
  valid.push(now);
  buckets.set(bucketKey, valid);
  return { allowed: true };
}

export async function ensureInitialAdminSeeded() {
  if (!isDatabaseConfigured()) return { hasAdmin: false };
  const store = getStore();
  const state = await store.readState();
  if ((state.admin_users || []).length > 0) {
    return { hasAdmin: true };
  }

  const username = (process.env.ADMIN_USERNAME || 'admin').trim();
  const password = process.env.ADMIN_PASSWORD;
  if (!password) {
    return { hasAdmin: false };
  }

  const hash = await hashPassword(password);
  await store.mutate(async (draft) => {
    if ((draft.admin_users || []).length > 0) return;
    const id = store.nextId(draft, 'admin_users');
    const now = new Date().toISOString();
    draft.admin_users.push({
      id,
      username,
      password_hash: hash,
      role: 'admin',
      is_active: true,
      created_at: now,
      updated_at: now,
    });
  });

  return { hasAdmin: true };
}
