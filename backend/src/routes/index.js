const express = require('express');
const systemController = require('../controllers/systemController');
const authController = require('../controllers/authController');
const proposalController = require('../controllers/proposalController');
const parcelController = require('../controllers/parcelController');
const domainController = require('../controllers/domainController');
const publicRefController = require('../controllers/publicRefController');
const { requireAuth, requireCsrf, requirePermission } = require('../middleware/auth');

const router = express.Router();

// Public health & metadata endpoints
router.get('/', systemController.getApiRoot);
router.get('/health', systemController.getHealth);
router.get('/health/db', systemController.getDbHealth);

// Authentication (login creates a session; all other routes require auth + CSRF on mutations)
router.post('/auth/login', authController.login);

// Everything below this line requires a valid server-side DB session + CSRF on state changes
router.use(requireAuth);
router.use(requireCsrf);

router.post('/auth/logout', authController.logout);
router.get('/auth/me', authController.getCurrentUser);
router.patch('/auth/preferences', authController.updatePreferences);

// Identity, roles & admin
router.get('/roles', requirePermission('roles:read'), authController.listRoles);
router.get('/users', requirePermission('users:read'), authController.listUsers);
router.post('/users', requirePermission('users:manage'), authController.createUser);
router.patch('/users/:id', requirePermission('users:manage'), authController.updateUser);

// Dashboard & Alerts
router.get('/dashboard/summary', requirePermission('dashboard:read'), domainController.getDashboardSummary);
router.get('/alerts', requirePermission('alerts:read'), domainController.listAlerts);

// Proposals & lifecycle transitions
router.get('/proposals', requirePermission('proposals:read'), proposalController.list);
router.post('/proposals', requirePermission('proposals:create'), proposalController.create);
router.get('/proposals/:id', requirePermission('proposals:read'), proposalController.getById);
router.patch('/proposals/:id', requirePermission('proposals:edit_draft'), proposalController.update);
router.post('/proposals/:id/transitions', requirePermission('proposals:transition'), proposalController.transition);
// Proposing agency can submit/withdraw through dedicated permission route
router.post('/proposals/:id/submit', requirePermission('proposals:submit'), (req, res, next) => {
  req.body = { ...(req.body || {}), toStage: 'SUBMITTED' };
  return proposalController.transition(req, res, next);
});
router.post('/proposals/:id/withdraw', requirePermission('proposals:withdraw'), (req, res, next) => {
  req.body = { ...(req.body || {}), toStage: 'WITHDRAWN' };
  return proposalController.transition(req, res, next);
});

// Parcels, GeoJSON & Versioned Land Records
router.get('/parcels', requirePermission('parcels:read'), parcelController.list);
router.get('/parcels/geojson', requirePermission('parcels:read'), parcelController.geojson);
router.post('/parcels', requirePermission('parcels:write'), parcelController.create);
router.get('/parcels/:id', requirePermission('parcels:read'), parcelController.getById);
router.put('/parcels/:id/geometry', requirePermission('parcels:write'), parcelController.updateGeometry);
router.post('/parcels/:id/land-records', requirePermission('records:write'), parcelController.createLandRecordVersion);
router.post('/land-records/:recordId/verify', requirePermission('records:verify'), parcelController.verifyLandRecord);
router.get('/owners', requirePermission('records:read'), parcelController.listOwners);

// Compensation Assessments (maker-checker: draft -> verify -> approve)
router.get('/compensation/assessments', requirePermission('compensation:read'), domainController.listAssessments);
router.post('/compensation/assessments', requirePermission('compensation:draft'), domainController.createAssessment);
router.post('/compensation/assessments/:id/verify', requirePermission('compensation:verify'), domainController.verifyAssessment);
router.post('/compensation/assessments/:id/approve', requirePermission('compensation:approve'), domainController.approveAssessment);

// Payment Ledger
router.get('/payments', requirePermission('payments:read'), domainController.listPayments);
router.post('/payments', requirePermission('payments:initiate'), domainController.createPayment);
router.post('/payments/:id/approve', requirePermission('payments:approve'), domainController.approvePayment);
router.post('/payments/:id/disbursement', requirePermission('payments:disburse'), domainController.disbursePayment);

// Affected Families & R&R
router.get('/rr/families', requirePermission('rr:read'), domainController.listFamilies);
router.post('/rr/families', requirePermission('rr:write'), domainController.createFamily);
router.post('/rr/families/:familyId/entitlements', requirePermission('rr:write'), domainController.addEntitlement);
router.patch('/rr/entitlements/:id', requirePermission('rr:write'), domainController.updateEntitlement);
router.get('/rr/milestones', requirePermission('rr:read'), domainController.listMilestones);
router.post('/rr/milestones', requirePermission('rr:write'), domainController.createMilestone);

// Field Verifications (immutable visits)
router.get('/field-verifications', requirePermission('verifications:read'), domainController.listVerifications);
router.post('/field-verifications', requirePermission('verifications:create'), domainController.createVerification);
router.post('/field-verifications/:id/review', requirePermission('verifications:review'), domainController.reviewVerification);

// Documents (multipart PDF/JPEG/PNG <= 10 MB outside webroot)
router.get('/documents', requirePermission('documents:read'), domainController.listDocuments);
router.post('/documents', requirePermission('documents:upload'), domainController.uploadDocument);
router.get('/documents/:id/download', requirePermission('documents:read'), domainController.downloadDocument);

// Operational Deadlines
router.get('/deadlines', requirePermission('deadlines:read'), domainController.listDeadlines);
router.post('/deadlines', requirePermission('deadlines:write'), domainController.createDeadline);
router.patch('/deadlines/:id', requirePermission('deadlines:write'), domainController.updateDeadline);

// Reports & Safe CSV Export
router.get('/reports/:type', requirePermission('reports:read'), domainController.getReport);

// Audit Trail & SHA-256 Hash-Chain Verification
router.get('/audit-events', requirePermission('audit:read'), domainController.listAuditEvents);
router.get('/audit-events/verify', requirePermission('audit:verify'), domainController.verifyAuditChain);

// Read-only Public Reference Data Layer (strictly separate from DEMO_FICTITIOUS records; GET only)
router.get('/public-reference/summary', requirePermission('proposals:read'), publicRefController.getSummary);
router.get('/public-reference/projects', requirePermission('proposals:read'), publicRefController.listProjects);
router.get('/public-reference/projects/:refKey', requirePermission('proposals:read'), publicRefController.getProjectDetail);
router.get('/public-reference/events', requirePermission('proposals:read'), publicRefController.listEvents);
router.get('/public-reference/parcel-groups', requirePermission('proposals:read'), publicRefController.listParcelGroups);
router.get('/public-reference/rr-summaries', requirePermission('proposals:read'), publicRefController.listRrSummaries);

module.exports = router;
