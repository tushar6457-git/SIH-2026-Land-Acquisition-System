const crypto = require('node:crypto');
const config = require('../config/env');
const { query, withTransaction } = require('../db/pool');
const { getPermissionsForRole } = require('../config/rbac');
const {
  verifyPassword,
  hashPassword,
  sha256Hex,
  generateOpaqueToken,
  timingSafeHexEqual
} = require('../utils/password');
const AppError = require('../utils/AppError');
const { logAuditEvent } = require('./auditService');

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

function toPublicUser(row) {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    fullName: row.full_name,
    roleCode: row.role_code,
    scopeLevel: row.scope_level,
    stateCode: row.state_code,
    districtName: row.district_name,
    agencyName: row.agency_name,
    preferredLanguage: row.preferred_language,
    isActive: row.is_active,
    isDemo: row.is_demo,
    permissions: getPermissionsForRole(row.role_code),
    createdAt: row.created_at
  };
}

async function login({ username, password, ipAddress, userAgent, requestId }) {
  const normalizedUsername = String(username || '').trim();
  if (!normalizedUsername || typeof password !== 'string' || password.length === 0) {
    throw new AppError('Username and password are required', 400, 'VALIDATION_ERROR');
  }

  const userRes = await query(
    `SELECT id, username, email, full_name, password_hash, role_code, scope_level,
            state_code, district_name, agency_name, preferred_language, is_active,
            is_demo, failed_login_attempts, locked_until, token_version, created_at
     FROM users
     WHERE username = $1`,
    [normalizedUsername]
  );

  if (userRes.rows.length === 0) {
    throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
  }

  const user = userRes.rows[0];
  if (!user.is_active) {
    throw new AppError('Account is disabled', 403, 'ACCOUNT_DISABLED');
  }

  if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
    throw new AppError('Account temporarily locked due to repeated failed logins', 423, 'ACCOUNT_LOCKED');
  }

  const passwordOk = verifyPassword(password, user.password_hash);
  if (!passwordOk) {
    const nextAttempts = user.failed_login_attempts + 1;
    const lockUntil =
      nextAttempts >= MAX_FAILED_ATTEMPTS
        ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000).toISOString()
        : null;
    await withTransaction(async (client) => {
      await client.query(
        'UPDATE users SET failed_login_attempts = $1, locked_until = $2 WHERE id = $3',
        [nextAttempts, lockUntil, user.id]
      );
      await logAuditEvent(client, {
        actor: { id: user.id, username: user.username, roleCode: user.role_code },
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'USER',
        entityId: user.id,
        requestId,
        outcome: 'DENIED',
        afterSnapshot: { failedAttempts: nextAttempts, locked: Boolean(lockUntil) }
      });
    });
    throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
  }

  const rawSessionToken = generateOpaqueToken(32);
  const rawCsrfToken = generateOpaqueToken(32);
  const tokenHash = sha256Hex(rawSessionToken);
  const csrfTokenHash = sha256Hex(rawCsrfToken);
  const expiresAt = new Date(Date.now() + config.sessionTtlHours * 3600 * 1000);

  await withTransaction(async (client) => {
    await client.query(
      'UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = $1',
      [user.id]
    );
    await client.query(
      `INSERT INTO user_sessions (
         id, user_id, token_hash, csrf_token_hash, expires_at, ip_address, user_agent
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        crypto.randomUUID(),
        user.id,
        tokenHash,
        csrfTokenHash,
        expiresAt.toISOString(),
        ipAddress ? String(ipAddress).slice(0, 64) : null,
        userAgent ? String(userAgent).slice(0, 300) : null
      ]
    );
    await logAuditEvent(client, {
      actor: { id: user.id, username: user.username, roleCode: user.role_code },
      action: 'AUTH_LOGIN',
      entityType: 'USER',
      entityId: user.id,
      requestId,
      outcome: 'SUCCESS',
      afterSnapshot: { username: user.username, roleCode: user.role_code }
    });
  });

  return {
    rawSessionToken,
    csrfToken: rawCsrfToken,
    expiresAt: expiresAt.toISOString(),
    user: toPublicUser(user)
  };
}

async function resolveSessionByRawToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string' || rawToken.length < 20) {
    return null;
  }
  const tokenHash = sha256Hex(rawToken);
  const res = await query(
    `SELECT s.id AS session_id, s.csrf_token_hash, s.expires_at, s.revoked_at,
            u.id, u.username, u.email, u.full_name, u.role_code, u.scope_level,
            u.state_code, u.district_name, u.agency_name, u.preferred_language,
            u.is_active, u.is_demo, u.token_version, u.created_at
     FROM user_sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1`,
    [tokenHash]
  );

  if (res.rows.length === 0) return null;
  const row = res.rows[0];
  if (row.revoked_at || !row.is_active) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    return null;
  }

  return {
    sessionId: row.session_id,
    csrfTokenHash: row.csrf_token_hash,
    expiresAt: row.expires_at,
    user: toPublicUser(row)
  };
}

function validateCsrfToken(rawCsrfToken, storedCsrfHash) {
  if (!rawCsrfToken || typeof rawCsrfToken !== 'string' || !storedCsrfHash) {
    return false;
  }
  return timingSafeHexEqual(sha256Hex(rawCsrfToken), storedCsrfHash);
}

async function rotateCsrfForSession(sessionId) {
  const freshCsrf = generateOpaqueToken(32);
  await query(
    'UPDATE user_sessions SET csrf_token_hash = $1, last_seen_at = NOW() WHERE id = $2',
    [sha256Hex(freshCsrf), sessionId]
  );
  return freshCsrf;
}

async function logout({ sessionId, user, requestId }) {
  await withTransaction(async (client) => {
    await client.query(
      `UPDATE user_sessions
       SET revoked_at = NOW(), revoked_reason = 'USER_LOGOUT'
       WHERE id = $1 AND revoked_at IS NULL`,
      [sessionId]
    );
    await logAuditEvent(client, {
      actor: user,
      action: 'AUTH_LOGOUT',
      entityType: 'USER',
      entityId: user.id,
      requestId,
      outcome: 'SUCCESS'
    });
  });
}

async function revokeAllUserSessions(client, userId, reason = 'ADMIN_REVOKED') {
  await client.query(
    `UPDATE user_sessions
     SET revoked_at = NOW(), revoked_reason = $2
     WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId, reason]
  );
  await client.query('UPDATE users SET token_version = token_version + 1 WHERE id = $1', [userId]);
}

async function updatePreferences({ user, preferredLanguage, requestId }) {
  return withTransaction(async (client) => {
    const res = await client.query(
      `UPDATE users SET preferred_language = $1 WHERE id = $2
       RETURNING id, username, email, full_name, role_code, scope_level, state_code,
                 district_name, agency_name, preferred_language, is_active, is_demo, created_at`,
      [preferredLanguage, user.id]
    );
    await logAuditEvent(client, {
      actor: user,
      action: 'USER_PREFERENCES_UPDATED',
      entityType: 'USER',
      entityId: user.id,
      requestId,
      outcome: 'SUCCESS',
      afterSnapshot: { preferredLanguage }
    });
    return toPublicUser(res.rows[0]);
  });
}

async function createUser({ actor, payload, requestId }) {
  const passwordHash = hashPassword(payload.password);
  return withTransaction(async (client) => {
    const res = await client.query(
      `INSERT INTO users (
         username, email, full_name, password_hash, role_code,
         scope_level, state_code, district_name, agency_name, preferred_language, is_active, is_demo
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,TRUE,FALSE)
       RETURNING id, username, email, full_name, role_code, scope_level, state_code,
                 district_name, agency_name, preferred_language, is_active, is_demo, created_at`,
      [
        payload.username,
        payload.email,
        payload.fullName,
        passwordHash,
        payload.roleCode,
        payload.scopeLevel,
        payload.stateCode || null,
        payload.districtName || null,
        payload.agencyName || null,
        payload.preferredLanguage || 'en'
      ]
    );
    const created = toPublicUser(res.rows[0]);
    await logAuditEvent(client, {
      actor,
      action: 'USER_CREATED',
      entityType: 'USER',
      entityId: created.id,
      requestId,
      outcome: 'SUCCESS',
      afterSnapshot: {
        username: created.username,
        roleCode: created.roleCode,
        scopeLevel: created.scopeLevel,
        stateCode: created.stateCode,
        districtName: created.districtName
      }
    });
    return created;
  });
}

async function updateUser({ actor, userId, payload, requestId }) {
  return withTransaction(async (client) => {
    const existingRes = await client.query(
      `SELECT id, username, email, full_name, role_code, scope_level, state_code,
              district_name, agency_name, preferred_language, is_active, is_demo, created_at
       FROM users WHERE id = $1 FOR UPDATE`,
      [userId]
    );
    if (existingRes.rows.length === 0) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }
    const prev = existingRes.rows[0];
    const nextRole = payload.roleCode !== undefined ? payload.roleCode : prev.role_code;
    const nextScope = payload.scopeLevel !== undefined ? payload.scopeLevel : prev.scope_level;
    const nextState = payload.stateCode !== undefined ? payload.stateCode : prev.state_code;
    const nextDistrict = payload.districtName !== undefined ? payload.districtName : prev.district_name;
    const nextAgency = payload.agencyName !== undefined ? payload.agencyName : prev.agency_name;
    const nextActive = payload.isActive !== undefined ? Boolean(payload.isActive) : prev.is_active;
    const nextFullName = payload.fullName !== undefined ? payload.fullName : prev.full_name;

    const updatedRes = await client.query(
      `UPDATE users
       SET full_name = $1, role_code = $2, scope_level = $3, state_code = $4,
           district_name = $5, agency_name = $6, is_active = $7
       WHERE id = $8
       RETURNING id, username, email, full_name, role_code, scope_level, state_code,
                 district_name, agency_name, preferred_language, is_active, is_demo, created_at`,
      [nextFullName, nextRole, nextScope, nextState, nextDistrict, nextAgency, nextActive, userId]
    );

    const securityChanged =
      !nextActive ||
      nextRole !== prev.role_code ||
      nextScope !== prev.scope_level ||
      nextState !== prev.state_code ||
      nextDistrict !== prev.district_name ||
      nextAgency !== prev.agency_name;

    if (securityChanged) {
      await revokeAllUserSessions(
        client,
        userId,
        !nextActive ? 'ACCOUNT_DISABLED' : 'ROLE_OR_SCOPE_CHANGED'
      );
    }

    const updated = toPublicUser(updatedRes.rows[0]);
    await logAuditEvent(client, {
      actor,
      action: 'USER_UPDATED',
      entityType: 'USER',
      entityId: userId,
      requestId,
      outcome: 'SUCCESS',
      beforeSnapshot: {
        roleCode: prev.role_code,
        scopeLevel: prev.scope_level,
        stateCode: prev.state_code,
        districtName: prev.district_name,
        isActive: prev.is_active
      },
      afterSnapshot: {
        roleCode: updated.roleCode,
        scopeLevel: updated.scopeLevel,
        stateCode: updated.stateCode,
        districtName: updated.districtName,
        isActive: updated.isActive,
        sessionsRevoked: securityChanged
      }
    });
    return updated;
  });
}

async function listUsers({ includeTestFixtures = false } = {}) {
  const where = includeTestFixtures ? '' : 'WHERE is_test_fixture = FALSE';
  const res = await query(
    `SELECT id, username, email, full_name, role_code, scope_level, state_code,
            district_name, agency_name, preferred_language, is_active, is_demo, created_at
     FROM users
     ${where}
     ORDER BY is_demo DESC, username ASC`
  );
  return res.rows.map(toPublicUser);
}

module.exports = {
  toPublicUser,
  login,
  resolveSessionByRawToken,
  validateCsrfToken,
  rotateCsrfForSession,
  logout,
  revokeAllUserSessions,
  updatePreferences,
  createUser,
  updateUser,
  listUsers
};
