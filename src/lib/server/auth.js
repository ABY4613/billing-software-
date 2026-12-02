import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';

export const SESSION_COOKIE_NAME = 'ht_admin_session';

const globalForRate = globalThis;
if (!globalForRate.__htRateBuckets) {
  globalForRate.__htRateBuckets = new Map();
}

function getAuthSecretKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    const err = new Error('AUTH_SECRET environment variable (min 16 chars) is not configured.');
    err.code = 'AUTH_NOT_CONFIGURED';
    throw err;
  }
  return new TextEncoder().encode(secret);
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

/**
 * Simple in-memory sliding-window rate limiter per IP + bucket key.
 */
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
