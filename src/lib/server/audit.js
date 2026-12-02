import { query } from './db.js';

export async function recordAuditLog(
  client,
  { actorUserId = null, actorUsername = 'system', action, entityType, entityId = '', details = {}, ipAddress = '' }
) {
  const executor = client || { query };
  await executor.query(
    `INSERT INTO audit_logs (actor_user_id, actor_username, action, entity_type, entity_id, details, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
    [
      actorUserId,
      actorUsername,
      action,
      entityType,
      String(entityId),
      JSON.stringify(details || {}),
      ipAddress,
    ]
  );
}
