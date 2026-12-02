import { getStore } from './store.js';

export function appendAuditLog(
  store,
  state,
  { actorUserId = null, actorUsername = 'system', action, entityType, entityId = '', details = {}, ipAddress = '' }
) {
  const id = store.nextId(state, 'audit_logs');
  state.audit_logs = state.audit_logs || [];
  state.audit_logs.push({
    id,
    actor_user_id: actorUserId,
    actor_username: actorUsername,
    action,
    entity_type: entityType,
    entity_id: String(entityId),
    details: details || {},
    ip_address: ipAddress,
    created_at: new Date().toISOString(),
  });
}

export async function recordAuditLog(payload) {
  const store = getStore();
  await store.mutate(async (state) => {
    appendAuditLog(store, state, payload);
  });
}
