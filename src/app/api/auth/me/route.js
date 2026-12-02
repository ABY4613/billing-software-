import {
  ensureInitialAdminSeeded,
  getSessionFromRequest,
} from '../../../../lib/server/auth.js';
import { getStorageMode, getStore, isDatabaseConfigured } from '../../../../lib/server/store.js';
import { jsonOk } from '../../../../lib/server/http.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const storageMode = getStorageMode();
  if (!isDatabaseConfigured()) {
    return jsonOk({
      authenticated: false,
      user: null,
      needsInitialSetup: false,
      storageMode,
      dbConfigured: false,
    });
  }

  await ensureInitialAdminSeeded();
  const store = getStore();
  const state = await store.readState();
  const hasAdmin = (state.admin_users || []).length > 0;

  const session = await getSessionFromRequest(request);
  if (!session) {
    return jsonOk({
      authenticated: false,
      user: null,
      needsInitialSetup: !hasAdmin,
      storageMode,
      dbConfigured: true,
    });
  }

  return jsonOk({
    authenticated: true,
    user: session,
    needsInitialSetup: false,
    storageMode,
    dbConfigured: true,
  });
}
