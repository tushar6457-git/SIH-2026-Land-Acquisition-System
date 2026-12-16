const authService = require('../services/authService');
const config = require('../config/env');
const { ROLES, PERMISSIONS, ROLE_PERMISSION_MAP } = require('../config/rbac');
const { setSessionCookie, clearSessionCookie } = require('../middleware/auth');
const { sendSuccess } = require('../utils/response');
const AppError = require('../utils/AppError');
const {
  assertUuid,
  requireString,
  optionalString,
  requireEnum,
  validateEmail,
  validateUsername
} = require('../utils/validation');

async function login(req, res, next) {
  try {
    const result = await authService.login({
      username: req.body && req.body.username,
      password: req.body && req.body.password,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.requestId
    });
    setSessionCookie(req, res, result.rawSessionToken, config.sessionTtlHours * 3600);
    return sendSuccess(res, {
      user: result.user,
      csrfToken: result.csrfToken,
      expiresAt: result.expiresAt
    });
  } catch (err) {
    return next(err);
  }
}

async function logout(req, res, next) {
  try {
    await authService.logout({
      sessionId: req.session.sessionId,
      user: req.user,
      requestId: req.requestId
    });
    clearSessionCookie(req, res);
    return sendSuccess(res, { loggedOut: true });
  } catch (err) {
    return next(err);
  }
}

async function getCurrentUser(req, res, next) {
  try {
    const csrfToken = await authService.rotateCsrfForSession(req.session.sessionId);
    return sendSuccess(res, {
      user: req.user,
      csrfToken,
      expiresAt: req.session.expiresAt
    });
  } catch (err) {
    return next(err);
  }
}

async function updatePreferences(req, res, next) {
  try {
    const preferredLanguage = requireEnum(
      req.body && req.body.preferredLanguage,
      ['en', 'hi'],
      'preferredLanguage'
    );
    const updated = await authService.updatePreferences({
      user: req.user,
      preferredLanguage,
      requestId: req.requestId
    });
    return sendSuccess(res, { user: updated });
  } catch (err) {
    return next(err);
  }
}

async function listUsers(req, res, next) {
  try {
    const users = await authService.listUsers();
    return sendSuccess(res, users, { total: users.length });
  } catch (err) {
    return next(err);
  }
}

async function createUser(req, res, next) {
  try {
    const body = req.body || {};
    const username = requireString(body, 'username', { min: 3, max: 50, label: 'Username' });
    if (!validateUsername(username)) {
      throw new AppError('Username may contain only letters, digits, ., _, -', 400, 'VALIDATION_ERROR');
    }
    const email = requireString(body, 'email', { min: 5, max: 254, label: 'Email' });
    if (!validateEmail(email)) {
      throw new AppError('Invalid email address', 400, 'VALIDATION_ERROR');
    }
    const fullName = requireString(body, 'fullName', { min: 2, max: 150, label: 'Full Name' });
    const password = requireString(body, 'password', { min: 10, max: 200, label: 'Password' });
    const roleCode = requireEnum(body.roleCode, ROLES.map((r) => r.code), 'roleCode');
    const scopeLevel = requireEnum(body.scopeLevel, ['NATIONAL', 'STATE', 'DISTRICT', 'AGENCY'], 'scopeLevel');
    const created = await authService.createUser({
      actor: req.user,
      payload: {
        username,
        email,
        fullName,
        password,
        roleCode,
        scopeLevel,
        stateCode: optionalString(body, 'stateCode', { max: 10 }),
        districtName: optionalString(body, 'districtName', { max: 100 }),
        agencyName: optionalString(body, 'agencyName', { max: 150 }),
        preferredLanguage: body.preferredLanguage === 'hi' ? 'hi' : 'en'
      },
      requestId: req.requestId
    });
    return sendSuccess(res, created, {}, 201);
  } catch (err) {
    return next(err);
  }
}

async function updateUser(req, res, next) {
  try {
    const userId = assertUuid(req.params.id, 'id');
    const body = req.body || {};
    const payload = {};
    if (body.fullName !== undefined) payload.fullName = requireString(body, 'fullName', { min: 2, max: 150 });
    if (body.roleCode !== undefined) payload.roleCode = requireEnum(body.roleCode, ROLES.map((r) => r.code), 'roleCode');
    if (body.scopeLevel !== undefined) payload.scopeLevel = requireEnum(body.scopeLevel, ['NATIONAL', 'STATE', 'DISTRICT', 'AGENCY'], 'scopeLevel');
    if (body.stateCode !== undefined) payload.stateCode = optionalString(body, 'stateCode', { max: 10 });
    if (body.districtName !== undefined) payload.districtName = optionalString(body, 'districtName', { max: 100 });
    if (body.agencyName !== undefined) payload.agencyName = optionalString(body, 'agencyName', { max: 150 });
    if (body.isActive !== undefined) payload.isActive = Boolean(body.isActive);

    const updated = await authService.updateUser({
      actor: req.user,
      userId,
      payload,
      requestId: req.requestId
    });
    return sendSuccess(res, updated);
  } catch (err) {
    return next(err);
  }
}

function listRoles(req, res) {
  return sendSuccess(res, {
    roles: ROLES.map((r) => ({ ...r, permissions: ROLE_PERMISSION_MAP[r.code] || [] })),
    permissions: PERMISSIONS
  });
}

module.exports = {
  login,
  logout,
  getCurrentUser,
  updatePreferences,
  listUsers,
  createUser,
  updateUser,
  listRoles
};
