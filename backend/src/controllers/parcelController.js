const parcelService = require('../services/parcelService');
const { sendSuccess, buildPaginationMeta } = require('../utils/response');
const { assertUuid } = require('../utils/validation');

async function list(req, res, next) {
  try {
    const result = await parcelService.listParcels(req.user, req.query);
    return sendSuccess(res, result.items, {
      pagination: buildPaginationMeta(result.total, result.page, result.pageSize),
      spatialMode: result.spatialMode
    });
  } catch (err) {
    return next(err);
  }
}

async function geojson(req, res, next) {
  try {
    const fc = await parcelService.getParcelGeoJsonCollection(req.user, req.query);
    return sendSuccess(res, fc, { spatialMode: fc.spatialStorageNote });
  } catch (err) {
    return next(err);
  }
}

async function getById(req, res, next) {
  try {
    const id = assertUuid(req.params.id, 'id');
    const data = await parcelService.getParcelDetail(req.user, id);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
}

async function create(req, res, next) {
  try {
    const created = await parcelService.createParcel(req.user, req.body || {}, req.requestId);
    return sendSuccess(res, created, {}, 201);
  } catch (err) {
    return next(err);
  }
}

async function updateGeometry(req, res, next) {
  try {
    const id = assertUuid(req.params.id, 'id');
    const updated = await parcelService.updateParcelGeometry(req.user, id, req.body || {}, req.requestId);
    return sendSuccess(res, updated);
  } catch (err) {
    return next(err);
  }
}

async function createLandRecordVersion(req, res, next) {
  try {
    const id = assertUuid(req.params.id, 'id');
    const created = await parcelService.createLandRecordVersion(req.user, id, req.body || {}, req.requestId);
    return sendSuccess(res, created, {}, 201);
  } catch (err) {
    return next(err);
  }
}

async function verifyLandRecord(req, res, next) {
  try {
    const recordId = assertUuid(req.params.recordId, 'recordId');
    const updated = await parcelService.verifyLandRecord(req.user, recordId, req.body || {}, req.requestId);
    return sendSuccess(res, updated);
  } catch (err) {
    return next(err);
  }
}

async function listOwners(req, res, next) {
  try {
    const owners = await parcelService.listOwners(req.query.search ? String(req.query.search).trim() : null);
    return sendSuccess(res, owners);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  list,
  geojson,
  getById,
  create,
  updateGeometry,
  createLandRecordVersion,
  verifyLandRecord,
  listOwners
};
