import { getClientIp, requireAdmin } from '../../../../lib/server/auth.js';
import { appendAuditLog } from '../../../../lib/server/audit.js';
import { getStore } from '../../../../lib/server/store.js';
import { handleApiError, jsonError, jsonOk } from '../../../../lib/server/http.js';

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);
    const store = getStore();
    const state = await store.readState();
    const categories = [...(state.service_categories || [])].sort(
      (a, b) => (a.sort_order || 0) - (b.sort_order || 0) || a.id - b.id
    );
    return jsonOk({ categories });
  } catch (err) {
    return handleApiError(err, 'Failed to fetch categories.');
  }
}

export async function POST(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);
    const body = await request.json();
    const name = String(body?.name || '').trim();
    const sortOrder = Number.isFinite(Number(body?.sortOrder)) ? Number(body.sortOrder) : 0;
    if (!name) return jsonError('Category name is required.', 400);

    const store = getStore();
    const category = await store.mutate(async (state) => {
      state.service_categories = state.service_categories || [];
      const dup = state.service_categories.find(
        (c) => String(c.name || '').toLowerCase() === name.toLowerCase()
      );
      if (dup) {
        const err = new Error('Category already exists.');
        err.statusCode = 409;
        throw err;
      }

      const now = new Date().toISOString();
      const cat = {
        id: store.nextId(state, 'service_categories'),
        name,
        sort_order: sortOrder,
        is_active: true,
        created_at: now,
        updated_at: now,
      };
      state.service_categories.push(cat);

      appendAuditLog(store, state, {
        actorUserId: auth.session.userId,
        actorUsername: auth.session.username,
        action: 'CREATE_CATEGORY',
        entityType: 'service_category',
        entityId: cat.id,
        details: { name },
        ipAddress: getClientIp(request),
      });

      return cat;
    });

    return jsonOk({ category }, 201);
  } catch (err) {
    return handleApiError(err, 'Failed to create category.');
  }
}
