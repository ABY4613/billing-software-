import { NextResponse } from 'next/server';
import {
  SESSION_COOKIE_NAME,
  checkRateLimit,
  createSessionToken,
  getClientIp,
  hashPassword,
} from '../../../../lib/server/auth.js';
import { appendAuditLog } from '../../../../lib/server/audit.js';
import { getStore } from '../../../../lib/server/store.js';
import { handleApiError, jsonError } from '../../../../lib/server/http.js';

/**
 * One-time initial admin account setup (only allowed when admin_users is empty).
 */
export async function POST(request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`setup:${ip}`, { maxRequests: 5, windowMs: 60_000 });
    if (!rate.allowed) {
      return jsonError('Too many setup attempts. Please wait a minute.', 429);
    }

    const body = await request.json();
    const username = String(body?.username || '').trim();
    const password = String(body?.password || '');

    if (username.length < 3) {
      return jsonError('Admin username must be at least 3 characters.', 400);
    }
    if (password.length < 8) {
      return jsonError('Admin password must be at least 8 characters.', 400);
    }

    const passwordHash = await hashPassword(password);
    const store = getStore();

    const createdUser = await store.mutate(async (state) => {
      if ((state.admin_users || []).length > 0) {
        const err = new Error('Initial admin account already exists. Please sign in.');
        err.statusCode = 409;
        throw err;
      }

      const id = store.nextId(state, 'admin_users');
      const now = new Date().toISOString();
      const user = {
        id,
        username,
        password_hash: passwordHash,
        role: 'admin',
        is_active: true,
        created_at: now,
        updated_at: now,
      };
      state.admin_users = [user];

      appendAuditLog(store, state, {
        actorUserId: id,
        actorUsername: username,
        action: 'INITIAL_ADMIN_CREATED',
        entityType: 'admin_user',
        entityId: id,
        ipAddress: ip,
      });

      return user;
    });

    const token = await createSessionToken(createdUser);
    const response = NextResponse.json(
      { user: { id: createdUser.id, username: createdUser.username, role: createdUser.role } },
      { status: 201 }
    );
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
    return handleApiError(err, 'Failed to create initial admin account.');
  }
}
