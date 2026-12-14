const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function parsePort(rawPort, fallback = 3000) {
  if (!rawPort) return fallback;
  const parsed = Number.parseInt(rawPort, 10);
  if (Number.isNaN(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`Invalid PORT environment variable: "${rawPort}"`);
  }
  return parsed;
}

function parseOrigins(rawOrigins) {
  if (!rawOrigins) return [];
  return rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

const config = Object.freeze({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parsePort(process.env.PORT, 3000),
  appName:
    process.env.APP_NAME ||
    'National Land Acquisition & Management System (NLAMS)',
  apiVersion: process.env.API_VERSION || 'v1',
  jsonBodyLimit: process.env.JSON_BODY_LIMIT || '1mb',
  corsAllowedOrigins: parseOrigins(process.env.CORS_ALLOWED_ORIGINS),
  frontendDir: path.resolve(__dirname, '../../../frontend')
});

module.exports = config;
