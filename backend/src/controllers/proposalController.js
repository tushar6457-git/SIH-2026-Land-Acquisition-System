const proposalService = require('../services/proposalService');
const { sendSuccess, buildPaginationMeta } = require('../utils/response');
const { assertUuid } = require('../utils/validation');
const { STAGES } = require('../config/workflow');

async function list(req, res, next) {
  try {
    const result = await proposalService.listProposals(req.user, req.query);
    return sendSuccess(res, result.items, {
      pagination: buildPaginationMeta(result.total, result.page, result.pageSize),
      stages: STAGES
    });
  } catch (err) {
    return next(err);
  }
}

async function getById(req, res, next) {
  try {
    const id = assertUuid(req.params.id, 'id');
    const data = await proposalService.getProposalDetail(req.user, id);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
}

async function create(req, res, next) {
  try {
    const created = await proposalService.createProposal(req.user, req.body || {}, req.requestId);
    return sendSuccess(res, created, {}, 201);
  } catch (err) {
    return next(err);
  }
}

async function update(req, res, next) {
  try {
    const id = assertUuid(req.params.id, 'id');
    const updated = await proposalService.updateProposal(req.user, id, req.body || {}, req.requestId);
    return sendSuccess(res, updated);
  } catch (err) {
    return next(err);
  }
}

async function transition(req, res, next) {
  try {
    const id = assertUuid(req.params.id, 'id');
    const result = await proposalService.transitionProposal(req.user, id, req.body || {}, req.requestId);
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  list,
  getById,
  create,
  update,
  transition
};
