const config = require('../config/env');
const AppError = require('../utils/AppError');
const { hasPermission } = require('../config/rbac');
const { resolveSessionByRawToken, validateCsrfToken } = require('../services/authService');

const SESSION_COOKIE_NAME = 'nlams_session';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const rawVal = pair.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawVal);
    } catch {
      cookies[key] = rawVal;
    }
  }
  return cookies;
}

function shouldUseSecureCookie(req) {
  if (config.cookieSecure === 'true') return true;
  if (config.cookieSecure === 'false') return false;
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return Boolean(req.secure || forwardedProto === 'https' || config.nodeEnv === 'production');
}

function setSessionCookie(req, res, rawToken, maxAgeSeconds) {
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`
  ];
  if (shouldUseSecureCookie(req)) {
    attrs.push('Secure');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req, res) {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0'
  ];
  if (shouldUseSecureCookie(req)) {
    attrs.push('Secure');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

async function requireAuth(req, _res, next) {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    if (!rawToken) {
      throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
    }

    const resolved = await resolveSessionByRawToken(rawToken);
    if (!resolved) {
      throw new AppError('Session invalid or expired', 401, 'SESSION_INVALID');
    }

    req.session = resolved;
    req.user = resolved.user;
    next();
  } catch (err) {
    next(err);
  }
}

function requireCsrf(req, _res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  if (!req.session) {
    return next(new AppError('Authentication required', 401, 'UNAUTHENTICATED'));
  }
  const csrfHeader = req.headers['x-csrf-token'];
  if (!validateCsrfToken(csrfHeader, req.session.csrfTokenHash)) {
    return next(new AppError('Invalid or missing CSRF token', 403, 'CSRF_TOKEN_INVALID'));
  }
  return next();
}

function requirePermission(permissionCode) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHENTICATED'));
    }
    if (!hasPermission(req.user.roleCode, permissionCode)) {
      return next(
        new AppError(`Forbidden: missing permission "${permissionCode}"`, 403, 'FORBIDDEN')
      );
    }
    return next();
  };
}

/**
 * Horizontal scope check against a proposal row (state, district, proposing_agency).
 */
function isProposalInScope(user, proposal) {
  if (!user || !proposal) return false;
  switch (user.scopeLevel) {
    case 'NATIONAL':
      return true;
    case 'STATE':
      return Boolean(user.stateCode) && proposal.state_code === user.stateCode;
    case 'DISTRICT':
      return (
        Boolean(user.stateCode) &&
        Boolean(user.districtName) &&
        proposal.state_code === user.stateCode &&
        String(proposal.district_name || '').toLowerCase() === String(user.districtName).toLowerCase()
      );
    case 'AGENCY':
      return (
        Boolean(user.agencyName) &&
        String(proposal.proposing_agency || '').toLowerCase() === String(user.agencyName).toLowerCase() &&
        (!user.stateCode || proposal.state_code === user.stateCode)
      );
    default:
      return false;
  }
}

function assertProposalScope(user, proposal) {
  if (!isProposalInScope(user, proposal)) {
    throw new AppError('Access outside authorized jurisdiction/agency scope', 403, 'SCOPE_FORBIDDEN');
  }
}

/**
 * Builds parameterized SQL WHERE fragments restricting rows to the user's scope.
 */
function buildScopeConditions(user, alias, params) {
  const prefix = alias ? `${alias}.` : '';
  if (user.scopeLevel === 'NATIONAL') return [];
  if (user.scopeLevel === 'STATE') {
    params.push(user.stateCode || '__NONE__');
    return [`${prefix}state_code = $${params.length}`];
  }
  if (user.scopeLevel === 'DISTRICT') {
    params.push(user.stateCode || '__NONE__');
    const stIdx = params.length;
    params.push(user.districtName || '__NONE__');
    const dtIdx = params.length;
    return [`${prefix}state_code = $${stIdx}`, `LOWER(${prefix}district_name) = LOWER($${dtIdx})`];
  }
  if (user.scopeLevel === 'AGENCY') {
    params.push(user.agencyName || '__NONE__');
    const agIdx = params.length;
    const conds = [`LOWER(${prefix}proposing_agency) = LOWER($${agIdx})`];
    if (user.stateCode) {
      params.push(user.stateCode);
      conds.push(`${prefix}state_code = $${params.length}`);
    }
    return conds;
  }
  return ['1 = 0'];
}

module.exports = {
  SESSION_COOKIE_NAME,
  parseCookies,
  setSessionCookie,
  clearSessionCookie,
  requireAuth,
  requireCsrf,
  requirePermission,
  isProposalInScope,
  assertProposalScope,
  buildScopeConditions
};
