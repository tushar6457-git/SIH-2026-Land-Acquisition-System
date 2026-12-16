const fs = require('node:fs');
const financeService = require('../services/financeService');
const rrService = require('../services/rrService');
const opsService = require('../services/operationsService');
const auditService = require('../services/auditService');
const { sendSuccess, buildPaginationMeta } = require('../utils/response');
const { readMultipartRequest } = require('../utils/multipart');
const { assertUuid, parsePagination } = require('../utils/validation');
const AppError = require('../utils/AppError');

// Compensation Assessments
async function listAssessments(req, res, next) {
  try {
    const items = await financeService.listAssessments(req.user, req.query);
    return sendSuccess(res, items, { legalLabel: financeService.LEGAL_LABEL });
  } catch (err) { return next(err); }
}
async function createAssessment(req, res, next) {
  try {
    const created = await financeService.createOrSupersedeAssessment(req.user, req.body || {}, req.requestId);
    return sendSuccess(res, created, {}, 201);
  } catch (err) { return next(err); }
}
async function verifyAssessment(req, res, next) {
  try {
    const updated = await financeService.verifyAssessment(req.user, assertUuid(req.params.id), req.body || {}, req.requestId);
    return sendSuccess(res, updated);
  } catch (err) { return next(err); }
}
async function approveAssessment(req, res, next) {
  try {
    const updated = await financeService.approveAssessment(req.user, assertUuid(req.params.id), req.body || {}, req.requestId);
    return sendSuccess(res, updated);
  } catch (err) { return next(err); }
}

// Payments
async function listPayments(req, res, next) {
  try {
    const items = await financeService.listPayments(req.user, req.query);
    return sendSuccess(res, items);
  } catch (err) { return next(err); }
}
async function createPayment(req, res, next) {
  try {
    const created = await financeService.createPayment(req.user, req.body || {}, req.requestId);
    return sendSuccess(res, created, {}, 201);
  } catch (err) { return next(err); }
}
async function approvePayment(req, res, next) {
  try {
    const updated = await financeService.approvePayment(req.user, assertUuid(req.params.id), req.requestId);
    return sendSuccess(res, updated);
  } catch (err) { return next(err); }
}
async function disbursePayment(req, res, next) {
  try {
    const updated = await financeService.updatePaymentDisbursement(req.user, assertUuid(req.params.id), req.body || {}, req.requestId);
    return sendSuccess(res, updated);
  } catch (err) { return next(err); }
}

// Families & R&R
async function listFamilies(req, res, next) {
  try {
    const items = await rrService.listFamiliesAndEntitlements(req.user, req.query);
    return sendSuccess(res, items, { legalLabel: financeService.LEGAL_LABEL });
  } catch (err) { return next(err); }
}
async function createFamily(req, res, next) {
  try {
    const created = await rrService.createFamily(req.user, req.body || {}, req.requestId);
    return sendSuccess(res, created, {}, 201);
  } catch (err) { return next(err); }
}
async function addEntitlement(req, res, next) {
  try {
    const created = await rrService.addEntitlement(req.user, assertUuid(req.params.familyId, 'familyId'), req.body || {}, req.requestId);
    return sendSuccess(res, created, {}, 201);
  } catch (err) { return next(err); }
}
async function updateEntitlement(req, res, next) {
  try {
    const updated = await rrService.updateEntitlementStatus(req.user, assertUuid(req.params.id), req.body || {}, req.requestId);
    return sendSuccess(res, updated);
  } catch (err) { return next(err); }
}
async function listMilestones(req, res, next) {
  try {
    const items = await rrService.listMilestones(req.user, req.query);
    return sendSuccess(res, items);
  } catch (err) { return next(err); }
}
async function createMilestone(req, res, next) {
  try {
    const created = await rrService.createMilestone(req.user, req.body || {}, req.requestId);
    return sendSuccess(res, created, {}, 201);
  } catch (err) { return next(err); }
}

// Field Verifications
async function listVerifications(req, res, next) {
  try {
    const items = await opsService.listFieldVerifications(req.user, req.query);
    return sendSuccess(res, items);
  } catch (err) { return next(err); }
}
async function createVerification(req, res, next) {
  try {
    const created = await opsService.createFieldVerification(req.user, req.body || {}, req.requestId);
    return sendSuccess(res, created, {}, 201);
  } catch (err) { return next(err); }
}
async function reviewVerification(req, res, next) {
  try {
    const updated = await opsService.reviewFieldVerification(req.user, assertUuid(req.params.id), req.body || {}, req.requestId);
    return sendSuccess(res, updated);
  } catch (err) { return next(err); }
}

// Documents
async function listDocuments(req, res, next) {
  try {
    const items = await opsService.listDocuments(req.user, req.query);
    return sendSuccess(res, items);
  } catch (err) { return next(err); }
}
async function uploadDocument(req, res, next) {
  try {
    const { fields, files } = await readMultipartRequest(req);
    if (!files || files.length === 0) {
      throw new AppError('A file upload is required (PDF, JPG/JPEG, or PNG up to 10 MB)', 400, 'FILE_REQUIRED');
    }
    const created = await opsService.storeUploadedDocument(req.user, fields, files[0], req.requestId);
    return sendSuccess(res, created, {}, 201);
  } catch (err) { return next(err); }
}
async function downloadDocument(req, res, next) {
  try {
    const fileMeta = await opsService.resolveDocumentDownload(req.user, assertUuid(req.params.id), req.requestId);
    res.setHeader('Content-Type', fileMeta.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="${fileMeta.originalFilename}"`);
    return fs.createReadStream(fileMeta.fullPath).pipe(res);
  } catch (err) { return next(err); }
}

// Deadlines & Alerts
async function listDeadlines(req, res, next) {
  try {
    const data = await opsService.listDeadlines(req.user, req.query);
    return sendSuccess(res, data.items, { disclaimer: data.disclaimer, asOfDateKolkata: data.asOfDateKolkata });
  } catch (err) { return next(err); }
}
async function createDeadline(req, res, next) {
  try {
    const created = await opsService.createDeadline(req.user, req.body || {}, req.requestId);
    return sendSuccess(res, created, {}, 201);
  } catch (err) { return next(err); }
}
async function updateDeadline(req, res, next) {
  try {
    const updated = await opsService.updateDeadline(req.user, assertUuid(req.params.id), req.body || {}, req.requestId);
    return sendSuccess(res, updated);
  } catch (err) { return next(err); }
}
async function listAlerts(req, res, next) {
  try {
    const items = await opsService.listAlerts(req.user);
    return sendSuccess(res, items);
  } catch (err) { return next(err); }
}

// Dashboard & Reports
async function getDashboardSummary(req, res, next) {
  try {
    const summary = await opsService.getDashboardSummary(req.user, req.query);
    return sendSuccess(res, summary);
  } catch (err) { return next(err); }
}
async function getReport(req, res, next) {
  try {
    const result = await opsService.generateReport(req.user, req.params.type, req.query, req.requestId);
    if (result.format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
      return res.status(200).send(result.csv);
    }
    return sendSuccess(res, result);
  } catch (err) { return next(err); }
}

// Audit Events & Chain Verification
async function listAuditEvents(req, res, next) {
  try {
    const { page, pageSize } = parsePagination(req.query, 25, 100);
    const { rows, total } = await auditService.listAuditEvents({
      entityType: req.query.entityType ? String(req.query.entityType).trim() : null,
      entityId: req.query.entityId ? String(req.query.entityId).trim() : null,
      action: req.query.action ? String(req.query.action).trim() : null,
      outcome: req.query.outcome ? String(req.query.outcome).trim() : null,
      page,
      pageSize
    });
    return sendSuccess(res, rows, { pagination: buildPaginationMeta(total, page, pageSize) });
  } catch (err) { return next(err); }
}
async function verifyAuditChain(req, res, next) {
  try {
    const result = await auditService.verifyAuditChain();
    return sendSuccess(res, result);
  } catch (err) { return next(err); }
}

module.exports = {
  listAssessments,
  createAssessment,
  verifyAssessment,
  approveAssessment,
  listPayments,
  createPayment,
  approvePayment,
  disbursePayment,
  listFamilies,
  createFamily,
  addEntitlement,
  updateEntitlement,
  listMilestones,
  createMilestone,
  listVerifications,
  createVerification,
  reviewVerification,
  listDocuments,
  uploadDocument,
  downloadDocument,
  listDeadlines,
  createDeadline,
  updateDeadline,
  listAlerts,
  getDashboardSummary,
  getReport,
  listAuditEvents,
  verifyAuditChain
};
