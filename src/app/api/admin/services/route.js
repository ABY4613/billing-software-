import { NextResponse } from 'next/server';
import { getClientIp, requireAdmin } from '../../../../lib/server/auth.js';
import { query } from '../../../../lib/server/db.js';
import { recordAuditLog } from '../../../../lib/server/audit.js';
import { buildCsv, handleApiError, jsonError, jsonOk } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const auth = await requireAdmin(request);
    if (!auth.ok) return jsonError(auth.error, auth.status);

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim();
    const categoryId = searchParams.get('categoryId');
    const format = searchParams.get('format') || 'json';

    const where = ['s.is_deleted = FALSE'];
    const params = [];

    if (q) {
      params.push(`%${q}%`);
      where.push(`s.name ILIKE $${params.length}`);
    }
    if (categoryId && categoryId !== 'all') {
      params.push(Number(categoryId));
      where.push(`s.category_id = $${params.length}`);
    }

    const [servicesRes, categoriesRes] = await Promise.all([
      query(
        `SELECT s.*, c.name AS category_name
         FROM services s
         LEFT JOIN service_categories c ON c.id = s.category_id
         WHERE ${where.join(' AND ')}
         ORDER BY s.sort_order ASC, s.id ASC`,
        params
      ),
      query('SELECT * FROM service_categories ORDER BY sort_order ASC, id ASC'),
    ]);

    if (format === 'csv') {
      const csv = buildCsv(
        ['ID', 'Service Name', 'Category', 'Default Price', 'Active', 'Sort Order'],
        servicesRes.rows.map((r) => [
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

    return jsonOk({
      services: servicesRes.rows,
      categories: categoriesRes.rows,
    });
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

    const res = await query(
      `INSERT INTO services (category_id, name, default_price, is_active, sort_order)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [categoryId, name, defaultPrice.toFixed(2), isActive, sortOrder]
    );

    await recordAuditLog(null, {
      actorUserId: auth.session.userId,
      actorUsername: auth.session.username,
      action: 'CREATE_SERVICE',
      entityType: 'service',
      entityId: res.rows[0].id,
      details: { name, default_price: defaultPrice.toFixed(2) },
      ipAddress: getClientIp(request),
    });

    return jsonOk({ service: res.rows[0] }, 201);
  } catch (err) {
    return handleApiError(err, 'Failed to create service.');
  }
}
