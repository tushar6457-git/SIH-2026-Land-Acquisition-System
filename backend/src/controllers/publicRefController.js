const publicRefService = require('../services/publicRefService');
const { sendSuccess } = require('../utils/response');

async function getSummary(req, res, next) {
  try {
    const data = await publicRefService.getSummary();
    return sendSuccess(res, data, { recordCategory: 'REFERENCE_PUBLIC', readOnly: true });
  } catch (err) {
    return next(err);
  }
}

async function listProjects(req, res, next) {
  try {
    const items = await publicRefService.listProjects(req.query);
    return sendSuccess(res, items, { total: items.length, recordCategory: 'REFERENCE_PUBLIC', readOnly: true });
  } catch (err) {
    return next(err);
  }
}

async function getProjectDetail(req, res, next) {
  try {
    const data = await publicRefService.getProjectDetail(req.params.refKey);
    return sendSuccess(res, data, { recordCategory: 'REFERENCE_PUBLIC', readOnly: true });
  } catch (err) {
    return next(err);
  }
}

async function listEvents(req, res, next) {
  try {
    const items = await publicRefService.listEvents(req.query);
    return sendSuccess(res, items, { total: items.length, recordCategory: 'REFERENCE_PUBLIC', readOnly: true });
  } catch (err) {
    return next(err);
  }
}

async function listParcelGroups(req, res, next) {
  try {
    const items = await publicRefService.listParcelGroups(req.query);
    return sendSuccess(res, items, { total: items.length, recordCategory: 'REFERENCE_PUBLIC', readOnly: true });
  } catch (err) {
    return next(err);
  }
}

async function listRrSummaries(req, res, next) {
  try {
    const items = await publicRefService.listRrSummaries(req.query);
    return sendSuccess(res, items, { total: items.length, recordCategory: 'REFERENCE_PUBLIC', readOnly: true });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getSummary,
  listProjects,
  getProjectDetail,
  listEvents,
  listParcelGroups,
  listRrSummaries
};
