const config = require('../config/env');

/**
 * Returns application metadata for the API root endpoint.
 */
function getApiInfo() {
  return {
    application: config.appName,
    apiVersion: config.apiVersion,
    status: 'operational',
    timestamp: new Date().toISOString()
  };
}

/**
 * Returns runtime health metrics for monitoring probes.
 */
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

module.exports = {
  getApiInfo,
  getHealthStatus
};
