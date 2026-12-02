import { getSessionFromRequest } from '../../../../lib/server/auth.js';
import { jsonOk } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const session = await getSessionFromRequest(request);
  if (!session) {
    return jsonOk({ authenticated: false, user: null });
  }
  return jsonOk({ authenticated: true, user: session });
}
