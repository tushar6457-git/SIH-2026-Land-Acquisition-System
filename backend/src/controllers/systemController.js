const systemService = require('../services/systemService');
const { sendSuccess } = require('../utils/response');
const AppError = require('../utils/AppError');

function getApiRoot(req, res) {
  return sendSuccess(res, systemService.getApiInfo());
}

function getHealth(req, res) {
  return sendSuccess(res, systemService.getHealthStatus());
}

async function getDbHealth(req, res, next) {
  try {
    const dbHealth = await systemService.getDbHealthStatus();
    return sendSuccess(res, dbHealth);
  } catch (err) {
    if (err.isOperational) return next(err);
    return next(new AppError('Database health check failed', 503, 'DB_UNAVAILABLE'));
  }
}

module.exports = {
  getApiRoot,
  getHealth,
  getDbHealth
};
