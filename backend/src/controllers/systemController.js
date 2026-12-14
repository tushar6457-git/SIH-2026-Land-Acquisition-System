const systemService = require('../services/systemService');

function getApiRoot(req, res) {
  res.status(200).json({
    success: true,
    data: systemService.getApiInfo()
  });
}

function getHealth(req, res) {
  res.status(200).json({
    success: true,
    data: systemService.getHealthStatus()
  });
}

module.exports = {
  getApiRoot,
  getHealth
};
