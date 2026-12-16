/**
 * Append-only SHA-256 hash-chained audit logging and chain integrity verification.
 */

const crypto = require('node:crypto');
const { query } = require('../db/pool');
const { sha256Hex } = require('../utils/password');

const AUDIT_LOCK_KEY = 72616017;
const REDACTED_KEYS = new Set([
  'password',
  'passwordhash',
  'password_hash',
  'token',
  'tokenhash',
  'token_hash',
  'csrftoken',
  'csrf_token',
  'csrf_token_hash',
  'cookie',
  'authorization',
  'secret'
]);

function redactAndSort(value) {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return value.map(redactAndSort);
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== 'object') return value;

  const sorted = {};
  for (const key of Object.keys(value).sort()) {
    if (REDACTED_KEYS.has(key.toLowerCase())) {
      sorted[key] = '[REDACTED]';
    } else {
      sorted[key] = redactAndSort(value[key]);
    }
  }
  return sorted;
}

function canonicalizeSnapshot(obj) {
  if (obj === null || obj === undefined) return null;
  return redactAndSort(obj);
}

function computeAuditEventHash({
  prevHash,
  actorId,
  actorUsername,
  actorRole,
  action,
  entityType,
  entityId,
  requestId,
  outcome,
  beforeSnapshot,
  afterSnapshot,
  eventTsIso
}) {
  const payload = JSON.stringify({
    prevHash: prevHash || '0'.repeat(64),
    actorId: actorId || null,
    actorUsername: actorUsername || null,
    actorRole: actorRole || null,
    action: action || null,
    entityType: entityType || null,
    entityId: entityId !== undefined && entityId !== null ? String(entityId) : null,
    requestId: requestId || null,
    outcome: outcome || null,
    beforeSnapshot: redactAndSort(beforeSnapshot),
    afterSnapshot: redactAndSort(afterSnapshot),
    eventTsIso: eventTsIso || null
  });
  return sha256Hex(payload);
}

/**
 * Appends an audit event inside the caller's database transaction client.
 * Serializes chain tip reads using pg_advisory_xact_lock to avoid chain forks.
 */
async function logAuditEvent(
  client,
  {
    actor = null,
    action,
    entityType,
    entityId = null,
    requestId = null,
    outcome = 'SUCCESS',
    beforeSnapshot = null,
    afterSnapshot = null
  }
) {
  await client.query('SELECT pg_advisory_xact_lock($1)', [AUDIT_LOCK_KEY]);

  const tipRes = await client.query(
    'SELECT event_hash FROM audit_events ORDER BY seq_no DESC LIMIT 1'
  );
  const prevHash = tipRes.rows[0] ? tipRes.rows[0].event_hash : '0'.repeat(64);
  const eventTsIso = new Date().toISOString();
  const safeBefore = canonicalizeSnapshot(beforeSnapshot);
  const safeAfter = canonicalizeSnapshot(afterSnapshot);

  const actorId = actor ? actor.id || null : null;
  const actorUsername = actor ? actor.username || null : null;
  const actorRole = actor ? actor.roleCode || actor.role_code || null : null;
  const entityIdStr = entityId !== undefined && entityId !== null ? String(entityId) : null;

  const eventHash = computeAuditEventHash({
    prevHash,
    actorId,
    actorUsername,
    actorRole,
    action,
    entityType,
    entityId: entityIdStr,
    requestId,
    outcome,
    beforeSnapshot: safeBefore,
    afterSnapshot: safeAfter,
    eventTsIso
  });

  const insertRes = await client.query(
    `INSERT INTO audit_events (
       id, actor_id, actor_username, actor_role, action, entity_type, entity_id,
       request_id, outcome, before_snapshot, after_snapshot, prev_hash, event_hash, event_ts_iso
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
     RETURNING id, seq_no, action, entity_type, entity_id, outcome, prev_hash, event_hash, event_ts_iso, created_at`,
    [
      crypto.randomUUID(),
      actorId,
      actorUsername,
      actorRole,
      action,
      entityType,
      entityIdStr,
      requestId,
      outcome,
      safeBefore !== null ? JSON.stringify(safeBefore) : null,
      safeAfter !== null ? JSON.stringify(safeAfter) : null,
      prevHash,
      eventHash,
      eventTsIso
    ]
  );

  return insertRes.rows[0];
}

async function listAuditEvents({ entityType, entityId, action, outcome, page, pageSize }) {
  const conditions = [];
  const params = [];

  if (entityType) {
    params.push(entityType);
    conditions.push(`entity_type = $${params.length}`);
  }
  if (entityId) {
    params.push(entityId);
    conditions.push(`entity_id = $${params.length}`);
  }
  if (action) {
    params.push(action);
    conditions.push(`action = $${params.length}`);
  }
  if (outcome) {
    params.push(outcome);
    conditions.push(`outcome = $${params.length}`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const countRes = await query(`SELECT count(*)::int AS total FROM audit_events ${where}`, params);
  const total = countRes.rows[0].total;

  params.push(pageSize);
  const limitIdx = params.length;
  params.push((page - 1) * pageSize);
  const offsetIdx = params.length;

  const rowsRes = await query(
    `SELECT id, seq_no, actor_id, actor_username, actor_role, action, entity_type, entity_id,
            request_id, outcome, before_snapshot, after_snapshot, prev_hash, event_hash, event_ts_iso, created_at
     FROM audit_events
     ${where}
     ORDER BY seq_no DESC
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    params
  );

  return { rows: rowsRes.rows, total };
}

/**
 * Pure chain verification helper (also unit-testable directly with tampered rows).
 */
function verifyChainRecords(rows) {
  let expectedPrevHash = '0'.repeat(64);
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (row.prev_hash !== expectedPrevHash) {
      return {
        valid: false,
        checkedCount: i + 1,
        brokenAtSeqNo: Number(row.seq_no),
        brokenAtId: row.id,
        reason: 'PREV_HASH_MISMATCH'
      };
    }

    const recomputed = computeAuditEventHash({
      prevHash: row.prev_hash,
      actorId: row.actor_id,
      actorUsername: row.actor_username,
      actorRole: row.actor_role,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      requestId: row.request_id,
      outcome: row.outcome,
      beforeSnapshot: row.before_snapshot,
      afterSnapshot: row.after_snapshot,
      eventTsIso: row.event_ts_iso
    });

    if (recomputed !== row.event_hash) {
      return {
        valid: false,
        checkedCount: i + 1,
        brokenAtSeqNo: Number(row.seq_no),
        brokenAtId: row.id,
        reason: 'EVENT_HASH_MISMATCH'
      };
    }
    expectedPrevHash = row.event_hash;
  }

  return {
    valid: true,
    checkedCount: rows.length,
    headHash: rows.length > 0 ? rows[rows.length - 1].event_hash : '0'.repeat(64)
  };
}

async function verifyAuditChain() {
  const res = await query(
    `SELECT id, seq_no, actor_id, actor_username, actor_role, action, entity_type, entity_id,
            request_id, outcome, before_snapshot, after_snapshot, prev_hash, event_hash, event_ts_iso
     FROM audit_events
     ORDER BY seq_no ASC`
  );
  return {
    ...verifyChainRecords(res.rows),
    verifiedAt: new Date().toISOString()
  };
}

module.exports = {
  canonicalizeSnapshot,
  computeAuditEventHash,
  logAuditEvent,
  listAuditEvents,
  verifyChainRecords,
  verifyAuditChain
};
