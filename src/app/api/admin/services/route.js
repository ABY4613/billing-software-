import { NextResponse } from 'next/server';
import { getClientIp, requireAdmin } from '../../../../lib/server/auth.js';
import { appendAuditLog } from '../../../../lib/server/audit.js';
import { getStore } from '../../../../lib/server/store.js';
import { buildCsv, handleApiError, jsonError, jsonOk } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim().toLowerCase();
    const categoryId = searchParams.get('categoryId');
    const format = searchParams.get('format') || 'json';

    const store = getStore();
    const state = await store.readState();
    const categories = [...(state.service_categories || [])].sort(
      (a, b) => (a.sort_order || 0) - (b.sort_order || 0) || a.id - b.id
    );
    const catMap = new Map(categories.map((c) => [Number(c.id), c.name]));

    const services = (state.services || [])
      .filter((s) => !s.is_deleted)
      .filter((s) => (!q ? true : String(s.name || '').toLowerCase().includes(q)))
      .filter((s) =>
        !categoryId || categoryId === 'all' ? true : Number(s.category_id) === Number(categoryId)
      )
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0) || a.id - b.id)
      .map((s) => ({
        ...s,
        category_name: catMap.get(Number(s.category_id)) || '',
      }));

    if (format === 'csv') {
      const csv = buildCsv(
        ['ID', 'Service Name', 'Category', 'Default Price', 'Active', 'Sort Order'],
        services.map((r) => [
          r.id,
          r.name,
          r.category_name || '',
          r.default_price,
          r.is_active ? 'Active' : 'Inactive',
          r.sort_order,
        ])
      );
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="honda-tech-services-${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }

    return jsonOk({ services, categories });
  } catch (err) {
    return handleApiError(err, 'Failed to fetch services.');
  }
}

export async function POST(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const body = await request.json();
    const name = String(body?.name || '').trim();
    const defaultPrice = Number(body?.defaultPrice ?? body?.rate ?? 0);
    const categoryId = body?.categoryId ? Number(body.categoryId) : null;
    const isActive = body?.isActive !== undefined ? Boolean(body.isActive) : true;
    const sortOrder = Number.isFinite(Number(body?.sortOrder)) ? Number(body.sortOrder) : 0;

    if (!name) return jsonError('Service name is required.', 400);
    if (!Number.isFinite(defaultPrice) || defaultPrice < 0) {
      return jsonError('Default price must be 0 or greater.', 400);
    }

    const store = getStore();
    const created = await store.mutate(async (state) => {
      const now = new Date().toISOString();
      state.services = state.services || [];
      const svc = {
        id: store.nextId(state, 'services'),
        category_id: categoryId,
        name,
        default_price: Number(defaultPrice.toFixed(2)),
        is_active: isActive,
        is_deleted: false,
        sort_order: sortOrder,
        created_at: now,
        updated_at: now,
      };
      state.services.push(svc);

      appendAuditLog(store, state, {
        actorUserId: auth.session.userId,
        actorUsername: auth.session.username,
        action: 'CREATE_SERVICE',
        entityType: 'service',
        entityId: svc.id,
        details: { name, default_price: svc.default_price },
        ipAddress: getClientIp(request),
      });

      return svc;
    });

    return jsonOk({ service: created }, 201);
  } catch (err) {
    return handleApiError(err, 'Failed to create service.');
  }
}
