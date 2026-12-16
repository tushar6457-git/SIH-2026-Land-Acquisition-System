const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function parseIntInRange(rawValue, fallback, name, min, max) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return fallback;
  }
  const parsed = Number.parseInt(String(rawValue), 10);
  if (Number.isNaN(parsed) || parsed < min || parsed > max) {
    throw new Error(`Invalid ${name} environment variable`);
  }
  return parsed;
}

function parseBoolean(rawValue, fallback = false) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return fallback;
  }
  const normalized = String(rawValue).trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
  if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
  return fallback;
}

function parseCookieSecure(rawValue) {
  const normalized = String(rawValue || 'auto').trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') return 'true';
  if (normalized === 'false' || normalized === '0') return 'false';
  return 'auto';
}

function parseOrigins(rawOrigins) {
  if (!rawOrigins) return [];
  return rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

const backendRoot = path.resolve(__dirname, '../..');
const frontendDir = path.resolve(__dirname, '../../../frontend');
const rawUploadDir = process.env.UPLOAD_DIR ? String(process.env.UPLOAD_DIR).trim() : 'uploads';
const uploadDir = path.isAbsolute(rawUploadDir)
  ? path.resolve(rawUploadDir)
  : path.resolve(backendRoot, rawUploadDir);

const config = Object.freeze({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseIntInRange(process.env.PORT, 3000, 'PORT', 1, 65535),
  appName:
    process.env.APP_NAME ||
    'National Land Acquisition & Management System (NLAMS)',
  apiVersion: process.env.API_VERSION || 'v1',
  jsonBodyLimit: process.env.JSON_BODY_LIMIT || '1mb',
  corsAllowedOrigins: parseOrigins(process.env.CORS_ALLOWED_ORIGINS),
  frontendDir,
  uploadDir,
  sessionTtlHours: parseIntInRange(process.env.SESSION_TTL_HOURS, 12, 'SESSION_TTL_HOURS', 1, 168),
  cookieSecure: parseCookieSecure(process.env.COOKIE_SECURE),
  db: Object.freeze({
    host: process.env.DB_HOST ? String(process.env.DB_HOST).trim() : '',
    port: parseIntInRange(process.env.DB_PORT, 5432, 'DB_PORT', 1, 65535),
    database: process.env.DB_NAME ? String(process.env.DB_NAME).trim() : '',
    user: process.env.DB_USER ? String(process.env.DB_USER).trim() : '',
    password: process.env.DB_PASSWORD !== undefined ? String(process.env.DB_PASSWORD) : '',
    ssl: parseBoolean(process.env.DB_SSL, false),
    max: parseIntInRange(process.env.DB_POOL_MAX, 10, 'DB_POOL_MAX', 1, 50),
    idleTimeoutMillis: parseIntInRange(
      process.env.DB_IDLE_TIMEOUT_MS,
      30000,
      'DB_IDLE_TIMEOUT_MS',
      1000,
      300000
    ),
    connectionTimeoutMillis: parseIntInRange(
      process.env.DB_CONN_TIMEOUT_MS,
      5000,
      'DB_CONN_TIMEOUT_MS',
      500,
      60000
    ),
    statementTimeoutMs: parseIntInRange(
      process.env.DB_STATEMENT_TIMEOUT_MS,
      15000,
      'DB_STATEMENT_TIMEOUT_MS',
      1000,
      120000
    )
  })
});

module.exports = config;
