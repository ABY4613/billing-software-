import { NextResponse } from 'next/server';

export function jsonOk(data, status = 200) {
  return NextResponse.json(data, { status });
}

export function jsonError(message, status = 400, extra = {}) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export function handleApiError(err, fallbackMessage = 'Internal server error.') {
  if (err?.code === 'DB_NOT_CONFIGURED' || err?.code === 'AUTH_NOT_CONFIGURED') {
    return jsonError(err.message, 503, { code: err.code });
  }
  if (err?.code === '23505') {
    return jsonError('A record with this unique value already exists.', 409, {
      code: 'DUPLICATE_RECORD',
    });
  }
  if (err?.statusCode) {
    return jsonError(err.message, err.statusCode, err.extra || {});
  }
  console.error('[API Error]', err);
  return jsonError(fallbackMessage, 500);
}

/**
 * Safely convert rows into an RFC 4180 CSV string.
 */
export function buildCsv(headers, rows) {
  const escapeCell = (val) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [headers.map(escapeCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCell).join(','));
  }
  return lines.join('\r\n');
}
