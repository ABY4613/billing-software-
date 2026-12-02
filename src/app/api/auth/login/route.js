import { NextResponse } from 'next/server';
import {
  SESSION_COOKIE_NAME,
  checkRateLimit,
  createSessionToken,
  getClientIp,
  verifyPassword,
} from '../../../../lib/server/auth.js';
import { ensureInitialAdminSeeded, query } from '../../../../lib/server/db.js';
import { handleApiError, jsonError } from '../../../../lib/server/http.js';
import { recordAuditLog } from '../../../../lib/server/audit.js';

export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`login:${ip}`, { maxRequests: 10, windowMs: 60_000 });
    if (!rate.allowed) {
      return jsonError('Too many login attempts. Please wait 1 minute and try again.', 429);
    }

    const body = await request.json();
    const username = String(body?.username || '').trim();
    const password = String(body?.password || '');

    if (!username || !password) {
      return jsonError('Username and password are required.', 400);
    }

    await ensureInitialAdminSeeded();

    const userRes = await query(
      'SELECT id, username, password_hash, role, is_active FROM admin_users WHERE LOWER(username) = LOWER($1) LIMIT 1',
      [username]
    );
    const user = userRes.rows[0];

    if (!user || !user.is_active) {
      await recordAuditLog(null, {
        actorUsername: username,
        action: 'LOGIN_FAILED',
        entityType: 'auth',
        details: { reason: 'unknown_or_inactive_user' },
        ipAddress: ip,
      });
      return jsonError('Invalid username or password.', 401);
    }

    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) {
      await recordAuditLog(null, {
        actorUserId: user.id,
        actorUsername: user.username,
        action: 'LOGIN_FAILED',
        entityType: 'auth',
        details: { reason: 'bad_password' },
        ipAddress: ip,
      });
      return jsonError('Invalid username or password.', 401);
    }

    const token = await createSessionToken(user);
    await recordAuditLog(null, {
      actorUserId: user.id,
      actorUsername: user.username,
      action: 'LOGIN_SUCCESS',
      entityType: 'auth',
      entityId: user.id,
      ipAddress: ip,
    });

    const response = NextResponse.json({
      user: { id: user.id, username: user.username, role: user.role },
    });

    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: token,
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 12,
    });

    return response;
  } catch (err) {
    return handleApiError(err, 'Login failed.');
  }
}
