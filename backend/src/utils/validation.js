const AppError = require('./AppError');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-zA-Z0-9._-]{3,50}$/;

function assertUuid(value, fieldName = 'id') {
  if (typeof value !== 'string' || !UUID_RE.test(value.trim())) {
    throw new AppError(`Invalid ${fieldName} format`, 400, 'VALIDATION_ERROR', [
      { field: fieldName, message: 'Must be a valid UUID' }
    ]);
  }
  return value.trim();
}

function isUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

function requireString(obj, field, { min = 1, max = 500, label = field } = {}) {
  const val = obj ? obj[field] : undefined;
  if (typeof val !== 'string') {
    throw new AppError(`${label} is required`, 400, 'VALIDATION_ERROR', [
      { field, message: `${label} must be a string` }
    ]);
  }
  const trimmed = val.trim();
  if (trimmed.length < min || trimmed.length > max) {
    throw new AppError(`${label} must be between ${min} and ${max} characters`, 400, 'VALIDATION_ERROR', [
      { field, message: `Length must be ${min}–${max} characters` }
    ]);
  }
  return trimmed;
}

function optionalString(obj, field, { max = 2000 } = {}) {
  if (!obj || obj[field] === undefined || obj[field] === null || obj[field] === '') {
    return null;
  }
  if (typeof obj[field] !== 'string') {
    throw new AppError(`${field} must be a string`, 400, 'VALIDATION_ERROR', [
      { field, message: 'Must be a string' }
    ]);
  }
  const trimmed = obj[field].trim();
  if (trimmed.length > max) {
    throw new AppError(`${field} exceeds maximum length of ${max}`, 400, 'VALIDATION_ERROR', [
      { field, message: `Max length is ${max}` }
    ]);
  }
  return trimmed === '' ? null : trimmed;
}

function requireEnum(value, allowedValues, fieldName) {
  if (typeof value !== 'string' || !allowedValues.includes(value)) {
    throw new AppError(`Invalid ${fieldName}`, 400, 'VALIDATION_ERROR', [
      { field: fieldName, message: `Allowed values: ${allowedValues.join(', ')}` }
    ]);
  }
  return value;
}

function parseOptionalInt(value, fieldName, { min = 0, max = 1000000000, defaultValue = null } = {}) {
  if (value === undefined || value === null || value === '') return defaultValue;
  const num = typeof value === 'number' ? value : Number.parseInt(String(value), 10);
  if (!Number.isInteger(num) || num < min || num > max) {
    throw new AppError(`Invalid ${fieldName}`, 400, 'VALIDATION_ERROR', [
      { field: fieldName, message: `Must be an integer between ${min} and ${max}` }
    ]);
  }
  return num;
}

function parsePagination(query, defaultPageSize = 20, maxPageSize = 100) {
  const page = parseOptionalInt(query.page, 'page', { min: 1, max: 100000, defaultValue: 1 });
  const pageSize = parseOptionalInt(query.pageSize ?? query.limit, 'pageSize', {
    min: 1,
    max: maxPageSize,
    defaultValue: defaultPageSize
  });
  return {
    page,
    pageSize,
    offset: (page - 1) * pageSize
  };
}

function resolveSort(query, allowlist, defaultKey) {
  const rawSort = typeof query.sortBy === 'string' && allowlist[query.sortBy]
    ? query.sortBy
    : defaultKey;
  const rawDir = String(query.sortDir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  return {
    sortBy: rawSort,
    column: allowlist[rawSort],
    direction: rawDir
  };
}

function validateEmail(email) {
  return typeof email === 'string' && EMAIL_RE.test(email.trim()) && email.trim().length <= 254;
}

function validateUsername(username) {
  return typeof username === 'string' && USERNAME_RE.test(username.trim());
}

function parseCoordinate(value, fieldName, min, max) {
  if (value === undefined || value === null || value === '') return null;
  const num = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(num) || num < min || num > max) {
    throw new AppError(`Invalid ${fieldName}`, 400, 'VALIDATION_ERROR', [
      { field: fieldName, message: `Must be a number between ${min} and ${max}` }
    ]);
  }
  return num.toFixed(7);
}

function parseOptionalAreaDecimal(value, fieldName) {
  if (value === undefined || value === null || value === '') return '0.0000';
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) {
      throw new AppError(`Invalid ${fieldName}`, 400, 'VALIDATION_ERROR');
    }
    return value.toFixed(4);
  }
  const str = String(value).trim();
  if (!/^\d+(\.\d{1,4})?$/.test(str)) {
    throw new AppError(`Invalid ${fieldName}`, 400, 'VALIDATION_ERROR', [
      { field: fieldName, message: 'Must be a non-negative decimal with up to 4 decimal places' }
    ]);
  }
  return str;
}

function parseRequiredPositiveAreaSqm(value, fieldName = 'recordedAreaSqm') {
  const str = typeof value === 'number' ? String(value) : String(value ?? '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(str)) {
    throw new AppError(`Invalid ${fieldName}`, 400, 'VALIDATION_ERROR', [
      { field: fieldName, message: 'Must be a positive decimal with up to 2 decimal places' }
    ]);
  }
  const parts = str.split('.');
  const scaled = BigInt(parts[0]) * 100n + BigInt((parts[1] || '').padEnd(2, '0'));
  if (scaled <= 0n) {
    throw new AppError(`${fieldName} must be greater than zero`, 400, 'VALIDATION_ERROR');
  }
  return `${parts[0]}.${(parts[1] || '').padEnd(2, '0')}`;
}

module.exports = {
  assertUuid,
  isUuid,
  requireString,
  optionalString,
  requireEnum,
  parseOptionalInt,
  parsePagination,
  resolveSort,
  validateEmail,
  validateUsername,
  parseCoordinate,
  parseOptionalAreaDecimal,
  parseRequiredPositiveAreaSqm
};
