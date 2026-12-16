const config = require('../config/env');
const { checkDatabaseHealth } = require('../db/pool');

function getApiInfo() {
  return {
    application: config.appName,
    apiVersion: config.apiVersion,
    status: 'operational',
    prototypeNotice: 'Student prototype (SIH26016, Team SingularityX). All demo data is fictitious.',
    spatialMode: 'GEOJSON_JSONB_FALLBACK_NOT_POSTGIS',
    timestamp: new Date().toISOString()
  };
}

function getHealthStatus() {
  return {
    status: 'ok',
    application: config.appName,
    apiVersion: config.apiVersion,
    environment: config.nodeEnv,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString()
  };
}

async function getDbHealthStatus() {
  const dbStatus = await checkDatabaseHealth();
  return {
    status: 'ok',
    ...dbStatus,
    timestamp: new Date().toISOString()
  };
}

module.exports = {
  getApiInfo,
  getHealthStatus,
  getDbHealthStatus
};
