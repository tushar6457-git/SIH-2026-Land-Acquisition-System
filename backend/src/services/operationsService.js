const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const config = require('../config/env');
const { query, withTransaction } = require('../db/pool');
const proposalRepo = require('../repositories/proposalRepository');
const { buildScopeConditions, assertProposalScope } = require('../middleware/auth');
const { logAuditEvent } = require('./auditService');
const AppError = require('../utils/AppError');
const { sha256Hex } = require('../utils/password');
const { validateFileBufferAndExtension } = require('../utils/multipart');
const { isValidIsoDate, todayInKolkata, computeOperationalDeadlineStatus } = require('../utils/dates');
const { buildCsv } = require('../utils/csv');
const {
  assertUuid,
  requireString,
  optionalString,
  requireEnum,
  parseCoordinate
} = require('../utils/validation');

const DEADLINE_DISCLAIMER =
  'NON-LEGAL-ADVICE NOTICE: Operational tracking indicator only (CONFIGURED_OPERATIONAL / USER_RECORDED_EVENT). Statutory timelines pending verification (Decision D4).';

// -----------------------------------------------------------------------------
// Field Verifications (immutable visit payload; reviewer != officer)
// -----------------------------------------------------------------------------
async function listFieldVerifications(user, queryParams = {}) {
  const params = [];
  const conds = buildScopeConditions(user, 'p', params);
  if (queryParams.includeTestFixtures !== 'true') {
    conds.push('fv.is_test_fixture = FALSE', 'p.is_test_fixture = FALSE');
  }
  if (queryParams.proposalId) {
    params.push(assertUuid(queryParams.proposalId, 'proposalId'));
    conds.push(`fv.proposal_id = $${params.length}`);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
  const res = await query(
    `SELECT fv.*, p.proposal_code, lp.parcel_code, af.family_ref,
            uo.username AS officer_username, ur.username AS reviewer_username
     FROM field_verifications fv
     JOIN acquisition_proposals p ON p.id = fv.proposal_id
     LEFT JOIN land_parcels lp ON lp.id = fv.parcel_id
     LEFT JOIN affected_families af ON af.id = fv.family_id
     LEFT JOIN users uo ON uo.id = fv.officer_id
     LEFT JOIN users ur ON ur.id = fv.reviewed_by
     ${where}
     ORDER BY fv.visited_at DESC`,
    params
  );
  return res.rows.map((r) => ({
    id: r.id,
    proposalId: r.proposal_id,
    proposalCode: r.proposal_code,
    parcelId: r.parcel_id,
    parcelCode: r.parcel_code,
    familyId: r.family_id,
    familyRef: r.family_ref,
    visitedAt: r.visited_at,
    gpsLat: r.gps_lat,
    gpsLon: r.gps_lon,
    gpsAccuracyM: r.gps_accuracy_m,
    locationSource: r.location_source,
    checklist: r.checklist || {},
    outcome: r.outcome,
    notes: r.notes,
    officerId: r.officer_id,
    officerUsername: r.officer_username,
    reviewStatus: r.review_status,
    reviewedBy: r.reviewed_by,
    reviewerUsername: r.reviewer_username,
    reviewedAt: r.reviewed_at,
    reviewNotes: r.review_notes,
    isDemo: r.is_demo
  }));
}

async function createFieldVerification(user, body, requestId) {
  const proposalId = assertUuid(body.proposalId, 'proposalId');
  const parcelId = body.parcelId ? assertUuid(body.parcelId, 'parcelId') : null;
  const familyId = body.familyId ? assertUuid(body.familyId, 'familyId') : null;
  const outcome = requireEnum(body.outcome, ['VERIFIED', 'DISCREPANCY_FOUND', 'REQUIRES_RESURVEY'], 'outcome');
  const locationSource = requireEnum(body.locationSource || 'MANUAL_FALLBACK', ['GPS', 'MANUAL_FALLBACK'], 'locationSource');
  const gpsLat = parseCoordinate(body.gpsLat, 'gpsLat', -90, 90);
  const gpsLon = parseCoordinate(body.gpsLon, 'gpsLon', -180, 180);
  const gpsAccuracyM = body.gpsAccuracyM !== undefined && body.gpsAccuracyM !== '' && body.gpsAccuracyM !== null
    ? Number(body.gpsAccuracyM)
    : null;
  if (gpsAccuracyM !== null && (!Number.isFinite(gpsAccuracyM) || gpsAccuracyM < 0)) {
    throw new AppError('Invalid gpsAccuracyM', 400, 'VALIDATION_ERROR');
  }
  const checklist = body.checklist && typeof body.checklist === 'object' && !Array.isArray(body.checklist)
    ? body.checklist
    : {};
  const notes = optionalString(body, 'notes', { max: 2000 });

  return withTransaction(async (client) => {
    const proposal = await proposalRepo.getProposalById(proposalId, client);
    if (!proposal) throw new AppError('Proposal not found', 404, 'PROPOSAL_NOT_FOUND');
    assertProposalScope(user, proposal);

    const ins = await client.query(
      `INSERT INTO field_verifications (
         proposal_id, parcel_id, family_id, visited_at, gps_lat, gps_lon,
         gps_accuracy_m, location_source, checklist, outcome, notes, officer_id,
         review_status, is_demo
       )
       VALUES ($1,$2,$3,NOW(),$4,$5,$6,$7,$8,$9,$10,$11,'PENDING_REVIEW',FALSE)
       RETURNING *`,
      [
        proposalId, parcelId, familyId, gpsLat, gpsLon,
        gpsAccuracyM !== null ? gpsAccuracyM.toFixed(2) : null,
        locationSource, JSON.stringify(checklist), outcome, notes, user.id
      ]
    );
    await logAuditEvent(client, {
      actor: user,
      action: 'FIELD_VERIFICATION_CREATED',
      entityType: 'FIELD_VERIFICATION',
      entityId: ins.rows[0].id,
      requestId,
      outcome: 'SUCCESS',
      afterSnapshot: { proposalId, parcelId, outcome, locationSource }
    });
    return ins.rows[0];
  });
}

async function reviewFieldVerification(user, verificationId, body, requestId) {
  const reviewStatus = requireEnum(
    body.reviewStatus,
    ['REVIEWED_ACCEPTED', 'REVIEWED_REJECTED'],
    'reviewStatus'
  );
  const reviewNotes = optionalString(body, 'reviewNotes', { max: 1000 });

  return withTransaction(async (client) => {
    const res = await client.query(
      `SELECT fv.*, p.state_code, p.district_name, p.proposing_agency
       FROM field_verifications fv
       JOIN acquisition_proposals p ON p.id = fv.proposal_id
       WHERE fv.id = $1 FOR UPDATE`,
      [verificationId]
    );
    if (res.rows.length === 0) throw new AppError('Field verification visit not found', 404, 'NOT_FOUND');
    const visit = res.rows[0];
    assertProposalScope(user, visit);

    if (visit.officer_id && visit.officer_id === user.id) {
      throw new AppError(
        'Maker-checker violation: field officers cannot review their own verification visits',
        403,
        'SELF_REVIEW_DENIED'
      );
    }

    const upd = await client.query(
      `UPDATE field_verifications
       SET review_status = $1, reviewed_by = $2, reviewed_at = NOW(), review_notes = $3
       WHERE id = $4
       RETURNING *`,
      [reviewStatus, user.id, reviewNotes, verificationId]
    );
    await logAuditEvent(client, {
      actor: user,
      action: 'FIELD_VERIFICATION_REVIEWED',
      entityType: 'FIELD_VERIFICATION',
      entityId: verificationId,
      requestId,
      outcome: 'SUCCESS',
      beforeSnapshot: { reviewStatus: visit.review_status },
      afterSnapshot: { reviewStatus, reviewNotes }
    });
    return upd.rows[0];
  });
}

// -----------------------------------------------------------------------------
// Secure Documents (PDF / JPEG / PNG, <= 10 MB, magic bytes, outside webroot)
// -----------------------------------------------------------------------------
function ensureUploadDirOutsideWebroot() {
  const resolvedUpload = path.resolve(config.uploadDir);
  const resolvedFrontend = path.resolve(config.frontendDir);
  if (resolvedUpload === resolvedFrontend || resolvedUpload.startsWith(resolvedFrontend + path.sep)) {
    throw new AppError('Upload directory must reside outside the public frontend webroot', 500, 'INSECURE_UPLOAD_CONFIG');
  }
  fs.mkdirSync(resolvedUpload, { recursive: true });
  return resolvedUpload;
}

async function listDocuments(user, queryParams = {}) {
  const params = [];
  const conds = [];
  if (queryParams.includeTestFixtures !== 'true') {
    conds.push('(d.proposal_id IS NULL OR p.is_test_fixture = FALSE)');
  }
  if (user.scopeLevel !== 'NATIONAL') {
    const scopeConds = buildScopeConditions(user, 'p', params);
    conds.push(`(d.proposal_id IS NULL OR (${scopeConds.join(' AND ')}))`);
  }
  if (queryParams.proposalId) {
    params.push(assertUuid(queryParams.proposalId, 'proposalId'));
    conds.push(`d.proposal_id = $${params.length}`);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
  const res = await query(
    `SELECT d.id, d.document_group_id, d.version_no, d.is_current, d.proposal_id, d.parcel_id,
            d.family_id, d.verification_id, d.category, d.title, d.original_filename,
            d.mime_type, d.size_bytes, d.sha256_hash, d.uploaded_by, d.is_demo, d.created_at,
            p.proposal_code, u.username AS uploaded_by_username
     FROM documents d
     LEFT JOIN acquisition_proposals p ON p.id = d.proposal_id
     LEFT JOIN users u ON u.id = d.uploaded_by
     ${where}
     ORDER BY d.created_at DESC`,
    params
  );
  // Note: NEVER return stored_filename or filesystem path!
  return res.rows.map((d) => ({
    id: d.id,
    documentGroupId: d.document_group_id,
    versionNo: d.version_no,
    isCurrent: d.is_current,
    proposalId: d.proposal_id,
    proposalCode: d.proposal_code,
    parcelId: d.parcel_id,
    familyId: d.family_id,
    verificationId: d.verification_id,
    category: d.category,
    title: d.title,
    originalFilename: d.original_filename,
    mimeType: d.mime_type,
    sizeBytes: d.size_bytes,
    sha256Hash: d.sha256_hash,
    uploadedBy: d.uploaded_by,
    uploadedByUsername: d.uploaded_by_username,
    isDemo: d.is_demo,
    createdAt: d.created_at
  }));
}

async function storeUploadedDocument(user, fields, fileObj, requestId) {
  const checked = validateFileBufferAndExtension(fileObj.originalFilename, fileObj.buffer);
  const title = requireString(fields, 'title', { min: 2, max: 200, label: 'Document Title' });
  const category = requireString(fields, 'category', { min: 2, max: 60, label: 'Category' });
  const proposalId = fields.proposalId ? assertUuid(fields.proposalId, 'proposalId') : null;
  const parcelId = fields.parcelId ? assertUuid(fields.parcelId, 'parcelId') : null;
  const familyId = fields.familyId ? assertUuid(fields.familyId, 'familyId') : null;
  const verificationId = fields.verificationId ? assertUuid(fields.verificationId, 'verificationId') : null;
  const existingGroupId = fields.documentGroupId ? assertUuid(fields.documentGroupId, 'documentGroupId') : null;

  const uploadRoot = ensureUploadDirOutsideWebroot();
  const storedFilename = `${crypto.randomUUID()}${checked.canonicalExt}`;
  const fullPath = path.resolve(uploadRoot, storedFilename);
  if (!fullPath.startsWith(uploadRoot + path.sep)) {
    throw new AppError('Invalid storage destination', 500, 'STORAGE_ERROR');
  }
  const sha256Hash = sha256Hex(fileObj.buffer);

  fs.writeFileSync(fullPath, fileObj.buffer, { flag: 'wx' });

  try {
    return await withTransaction(async (client) => {
      if (proposalId) {
        const prop = await proposalRepo.getProposalById(proposalId, client);
        if (!prop) throw new AppError('Proposal not found', 404, 'PROPOSAL_NOT_FOUND');
        assertProposalScope(user, prop);
      }

      let groupId = existingGroupId || crypto.randomUUID();
      let versionNo = 1;
      if (existingGroupId) {
        const prevRes = await client.query(
          'SELECT id, version_no FROM documents WHERE document_group_id = $1 AND is_current = TRUE FOR UPDATE',
          [existingGroupId]
        );
        if (prevRes.rows.length > 0) {
          versionNo = prevRes.rows[0].version_no + 1;
          await client.query('UPDATE documents SET is_current = FALSE WHERE id = $1', [prevRes.rows[0].id]);
        }
      }

      const ins = await client.query(
        `INSERT INTO documents (
           document_group_id, version_no, is_current, proposal_id, parcel_id, family_id,
           verification_id, category, title, original_filename, stored_filename,
           mime_type, size_bytes, sha256_hash, uploaded_by, is_demo
         )
         VALUES ($1,$2,TRUE,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,FALSE)
         RETURNING id, document_group_id, version_no, is_current, category, title,
                   original_filename, mime_type, size_bytes, sha256_hash, created_at`,
        [
          groupId, versionNo, proposalId, parcelId, familyId, verificationId,
          category, title, checked.sanitizedOriginalName, storedFilename,
          checked.mimeType, checked.sizeBytes, sha256Hash, user.id
        ]
      );
      const doc = ins.rows[0];
      await logAuditEvent(client, {
        actor: user,
        action: versionNo > 1 ? 'DOCUMENT_VERSION_UPLOADED' : 'DOCUMENT_UPLOADED',
        entityType: 'DOCUMENT',
        entityId: doc.id,
        requestId,
        outcome: 'SUCCESS',
        afterSnapshot: {
          title,
          category,
          originalFilename: checked.sanitizedOriginalName,
          mimeType: checked.mimeType,
          sizeBytes: checked.sizeBytes,
          sha256Hash,
          versionNo
        }
      });
      return {
        id: doc.id,
        documentGroupId: doc.document_group_id,
        versionNo: doc.version_no,
        title: doc.title,
        category: doc.category,
        originalFilename: doc.original_filename,
        mimeType: doc.mime_type,
        sizeBytes: doc.size_bytes,
        sha256Hash: doc.sha256_hash,
        createdAt: doc.created_at
      };
    });
  } catch (err) {
    try { fs.unlinkSync(fullPath); } catch { /* ignore cleanup error */ }
    throw err;
  }
}

async function resolveDocumentDownload(user, documentId, requestId) {
  const res = await query(
    `SELECT d.*, p.state_code, p.district_name, p.proposing_agency
     FROM documents d
     LEFT JOIN acquisition_proposals p ON p.id = d.proposal_id
     WHERE d.id = $1`,
    [documentId]
  );
  if (res.rows.length === 0) throw new AppError('Document not found', 404, 'DOCUMENT_NOT_FOUND');
  const doc = res.rows[0];
  if (doc.proposal_id) {
    assertProposalScope(user, doc);
  }

  const uploadRoot = ensureUploadDirOutsideWebroot();
  const fullPath = path.resolve(uploadRoot, path.basename(doc.stored_filename));
  if (!fullPath.startsWith(uploadRoot + path.sep) || !fs.existsSync(fullPath)) {
    throw new AppError('Document file unavailable', 404, 'FILE_NOT_FOUND');
  }

  await withTransaction(async (client) => {
    await logAuditEvent(client, {
      actor: user,
      action: 'DOCUMENT_DOWNLOADED',
      entityType: 'DOCUMENT',
      entityId: doc.id,
      requestId,
      outcome: 'SUCCESS',
      afterSnapshot: { originalFilename: doc.original_filename }
    });
  });

  return {
    fullPath,
    mimeType: doc.mime_type,
    originalFilename: doc.original_filename.replace(/["\r\n]/g, '_')
  };
}

// -----------------------------------------------------------------------------
// Operational Deadlines (D4-safe — never invents statutory due dates)
// -----------------------------------------------------------------------------
async function listDeadlines(user, queryParams = {}) {
  const params = [];
  const conds = buildScopeConditions(user, 'p', params);
  if (queryParams.includeTestFixtures !== 'true') {
    conds.push('p.is_test_fixture = FALSE');
  }
  if (queryParams.proposalId) {
    params.push(assertUuid(queryParams.proposalId, 'proposalId'));
    conds.push(`sd.proposal_id = $${params.length}`);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
  const res = await query(
    `SELECT sd.*, p.proposal_code, lp.parcel_code
     FROM statutory_deadlines sd
     JOIN acquisition_proposals p ON p.id = sd.proposal_id
     LEFT JOIN land_parcels lp ON lp.id = sd.parcel_id
     ${where}
     ORDER BY sd.due_date ASC`,
    params
  );

  const today = todayInKolkata();
  return {
    disclaimer: DEADLINE_DISCLAIMER,
    asOfDateKolkata: today,
    items: res.rows.map((d) => {
      const computed = computeOperationalDeadlineStatus({
        dueDate: d.due_date,
        metDate: d.met_date,
        isStayed: d.is_stayed,
        today
      });
      return {
        id: d.id,
        proposalId: d.proposal_id,
        proposalCode: d.proposal_code,
        parcelId: d.parcel_id,
        parcelCode: d.parcel_code,
        label: d.label,
        deadlineType: d.deadline_type,
        statutoryReferenceNote: d.statutory_reference_note,
        sourceOrderRef: d.source_order_ref,
        eventDate: d.event_date,
        dueDate: d.due_date,
        metDate: d.met_date,
        isStayed: d.is_stayed,
        stayReason: d.stay_reason,
        extensionCount: d.extension_count,
        extensionHistory: d.extension_history || [],
        status: computed.status,
        daysRemaining: computed.daysRemaining,
        notes: d.notes,
        isDemo: d.is_demo
      };
    })
  };
}

async function createDeadline(user, body, requestId) {
  const proposalId = assertUuid(body.proposalId, 'proposalId');
  const parcelId = body.parcelId ? assertUuid(body.parcelId, 'parcelId') : null;
  const label = requireString(body, 'label', { min: 3, max: 200, label: 'Deadline Label' });
  const deadlineType = requireEnum(
    body.deadlineType || 'CONFIGURED_OPERATIONAL',
    ['CONFIGURED_OPERATIONAL', 'USER_RECORDED_EVENT'],
    'deadlineType'
  );
  const dueDate = requireString(body, 'dueDate', { min: 10, max: 10, label: 'Due Date' });
  if (!isValidIsoDate(dueDate)) throw new AppError('dueDate must be valid YYYY-MM-DD', 400, 'VALIDATION_ERROR');
  const eventDate = optionalString(body, 'eventDate', { max: 10 });
  if (eventDate && !isValidIsoDate(eventDate)) throw new AppError('eventDate must be valid YYYY-MM-DD', 400, 'VALIDATION_ERROR');

  return withTransaction(async (client) => {
    const proposal = await proposalRepo.getProposalById(proposalId, client);
    if (!proposal) throw new AppError('Proposal not found', 404, 'PROPOSAL_NOT_FOUND');
    assertProposalScope(user, proposal);

    const ins = await client.query(
      `INSERT INTO statutory_deadlines (
         proposal_id, parcel_id, label, deadline_type, statutory_reference_note,
         source_order_ref, event_date, due_date, notes, is_demo, created_by, updated_by
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,FALSE,$10,$10)
       RETURNING *`,
      [
        proposalId, parcelId, label, deadlineType,
        optionalString(body, 'statutoryReferenceNote', { max: 200 }),
        optionalString(body, 'sourceOrderRef', { max: 150 }),
        eventDate, dueDate, optionalString(body, 'notes', { max: 1000 }), user.id
      ]
    );
    await logAuditEvent(client, {
      actor: user,
      action: 'DEADLINE_CREATED',
      entityType: 'OPERATIONAL_DEADLINE',
      entityId: ins.rows[0].id,
      requestId,
      outcome: 'SUCCESS',
      afterSnapshot: { label, deadlineType, dueDate }
    });
    return ins.rows[0];
  });
}

async function updateDeadline(user, deadlineId, body, requestId) {
  const actionType = requireEnum(body.action, ['EXTEND', 'STAY', 'RESUME', 'MARK_MET'], 'action');
  const reason = optionalString(body, 'reason', { max: 1000 });

  return withTransaction(async (client) => {
    const res = await client.query(
      `SELECT sd.*, p.state_code, p.district_name, p.proposing_agency
       FROM statutory_deadlines sd
       JOIN acquisition_proposals p ON p.id = sd.proposal_id
       WHERE sd.id = $1 FOR UPDATE`,
      [deadlineId]
    );
    if (res.rows.length === 0) throw new AppError('Deadline not found', 404, 'NOT_FOUND');
    const current = res.rows[0];
    assertProposalScope(user, current);

    let upd;
    if (actionType === 'EXTEND') {
      const newDueDate = requireString(body, 'dueDate', { min: 10, max: 10, label: 'New Due Date' });
      if (!isValidIsoDate(newDueDate)) throw new AppError('dueDate must be YYYY-MM-DD', 400, 'VALIDATION_ERROR');
      if (!reason || reason.length < 5) throw new AppError('Extension reason is required', 400, 'REASON_REQUIRED');
      const history = Array.isArray(current.extension_history) ? [...current.extension_history] : [];
      history.push({ previousDueDate: current.due_date, newDueDate, reason, extendedBy: user.username, at: new Date().toISOString() });
      upd = await client.query(
        `UPDATE statutory_deadlines
         SET due_date = $1, extension_count = extension_count + 1, extension_history = $2, updated_by = $3
         WHERE id = $4 RETURNING *`,
        [newDueDate, JSON.stringify(history), user.id, deadlineId]
      );
    } else if (actionType === 'STAY') {
      if (!reason || reason.length < 5) throw new AppError('Stay reason is required', 400, 'REASON_REQUIRED');
      upd = await client.query(
        `UPDATE statutory_deadlines SET is_stayed = TRUE, stay_reason = $1, updated_by = $2 WHERE id = $3 RETURNING *`,
        [reason, user.id, deadlineId]
      );
    } else if (actionType === 'RESUME') {
      upd = await client.query(
        `UPDATE statutory_deadlines SET is_stayed = FALSE, stay_reason = NULL, updated_by = $1 WHERE id = $2 RETURNING *`,
        [user.id, deadlineId]
      );
    } else {
      const metDate = optionalString(body, 'metDate', { max: 10 }) || todayInKolkata();
      if (!isValidIsoDate(metDate)) throw new AppError('metDate must be YYYY-MM-DD', 400, 'VALIDATION_ERROR');
      upd = await client.query(
        `UPDATE statutory_deadlines SET met_date = $1, is_stayed = FALSE, updated_by = $2 WHERE id = $3 RETURNING *`,
        [metDate, user.id, deadlineId]
      );
    }

    await logAuditEvent(client, {
      actor: user,
      action: `DEADLINE_${actionType}`,
      entityType: 'OPERATIONAL_DEADLINE',
      entityId: deadlineId,
      requestId,
      outcome: 'SUCCESS',
      beforeSnapshot: { dueDate: current.due_date, isStayed: current.is_stayed, metDate: current.met_date },
      afterSnapshot: { dueDate: upd.rows[0].due_date, isStayed: upd.rows[0].is_stayed, metDate: upd.rows[0].met_date, reason }
    });
    return upd.rows[0];
  });
}

// -----------------------------------------------------------------------------
// Alerts
// -----------------------------------------------------------------------------
async function listAlerts(user) {
  const params = [];
  const conds = [];
  if (user.scopeLevel === 'STATE') {
    params.push(user.stateCode || '__NONE__');
    conds.push(`(state_code IS NULL OR state_code = $${params.length})`);
  } else if (user.scopeLevel === 'DISTRICT') {
    params.push(user.stateCode || '__NONE__');
    params.push(user.districtName || '__NONE__');
    conds.push(`(state_code IS NULL OR (state_code = $1 AND LOWER(district_name) = LOWER($2)))`);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
  const res = await query(
    `SELECT * FROM alerts_notifications ${where} ORDER BY created_at DESC LIMIT 30`,
    params
  );
  return res.rows;
}

// -----------------------------------------------------------------------------
// Dashboard Summary (All 8 KPI indicator groups queried live from PostgreSQL)
// -----------------------------------------------------------------------------
async function getDashboardSummary(user, queryParams = {}) {
  const params = [];
  const conds = buildScopeConditions(user, 'p', params);
  if (queryParams.includeTestFixtures !== 'true') {
    conds.push('p.is_test_fixture = FALSE');
  }

  if (queryParams.state) {
    params.push(String(queryParams.state).trim().toUpperCase());
    conds.push(`p.state_code = $${params.length}`);
  }
  if (queryParams.district) {
    params.push(String(queryParams.district).trim());
    conds.push(`LOWER(p.district_name) = LOWER($${params.length})`);
  }
  if (queryParams.proposalId) {
    params.push(assertUuid(queryParams.proposalId, 'proposalId'));
    conds.push(`p.id = $${params.length}`);
  }
  if (queryParams.stage) {
    params.push(String(queryParams.stage).trim());
    conds.push(`p.stage = $${params.length}`);
  }
  if (queryParams.category) {
    params.push(requireEnum(queryParams.category, ['linear', 'nonlinear'], 'category'));
    conds.push(`p.acquisition_category = $${params.length}`);
  }

  const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';

  const [areaRes, compRes, payRes, famRes, rrRes, stageRes, stateRes, parcelStatusRes, deadlinesRes] =
    await Promise.all([
      query(
        `SELECT COALESCE(SUM(lp.recorded_area_sqm), 0)::text AS notified_sqm,
                COALESCE(SUM(CASE WHEN lp.possession_status = 'POSSESSION_TAKEN' THEN lp.recorded_area_sqm ELSE 0 END), 0)::text AS acquired_sqm,
                count(lp.id)::int AS total_parcels
         FROM acquisition_proposals p
         LEFT JOIN land_parcels lp ON lp.proposal_id = p.id
         ${where}`,
        params
      ),
      query(
        `SELECT COALESCE(SUM(ca.total_amount_inr), 0)::text AS assessed_total_inr,
                COALESCE(SUM(CASE WHEN ca.status = 'APPROVED' THEN ca.total_amount_inr ELSE 0 END), 0)::text AS approved_total_inr,
                count(ca.id)::int AS assessment_count
         FROM acquisition_proposals p
         LEFT JOIN compensation_assessments ca ON ca.proposal_id = p.id AND ca.is_current = TRUE
         ${where}`,
        params
      ),
      query(
        `SELECT COALESCE(SUM(CASE WHEN cp.status IN ('DISBURSED','DEPOSITED_IN_AUTHORITY') THEN cp.amount_inr ELSE 0 END), 0)::text AS paid_total_inr,
                count(cp.id) FILTER (WHERE cp.status = 'FAILED')::int AS failed_count,
                count(cp.id) FILTER (WHERE cp.status IN ('PENDING','APPROVED_FOR_PAYMENT'))::int AS pending_count
         FROM acquisition_proposals p
         LEFT JOIN compensation_payments cp ON cp.proposal_id = p.id
         ${where}`,
        params
      ),
      query(
        `SELECT count(af.id)::int AS affected_families,
                count(af.id) FILTER (WHERE af.displacement_status IN ('DISPLACED','PENDING_RESETTLEMENT','RESETTLED'))::int AS displaced_families,
                count(af.id) FILTER (WHERE af.displacement_status = 'RESETTLED')::int AS resettled_families
         FROM acquisition_proposals p
         LEFT JOIN affected_families af ON af.proposal_id = p.id
         ${where}`,
        params
      ),
      query(
        `SELECT count(e.id)::int AS total_entitlements,
                count(e.id) FILTER (WHERE e.delivery_status = 'DELIVERED')::int AS delivered_entitlements,
                count(e.id) FILTER (WHERE e.delivery_status = 'IN_PROGRESS')::int AS in_progress_entitlements,
                COALESCE(SUM(e.assessed_amount_inr), 0)::text AS rr_amount_inr
         FROM acquisition_proposals p
         LEFT JOIN affected_families af ON af.proposal_id = p.id
         LEFT JOIN rr_entitlements e ON e.family_id = af.id
         ${where}`,
        params
      ),
      query(
        `SELECT p.stage, count(*)::int AS count FROM acquisition_proposals p ${where} GROUP BY p.stage ORDER BY count DESC, p.stage ASC`,
        params
      ),
      query(
        `SELECT p.state_code,
                COALESCE(SUM(CASE WHEN lp.possession_status = 'POSSESSION_TAKEN' THEN lp.recorded_area_sqm ELSE 0 END), 0)::text AS acquired_sqm,
                COALESCE(SUM(CASE WHEN lp.possession_status <> 'POSSESSION_TAKEN' THEN lp.recorded_area_sqm ELSE 0 END), 0)::text AS pending_sqm
         FROM acquisition_proposals p
         LEFT JOIN land_parcels lp ON lp.proposal_id = p.id
         ${where}
         GROUP BY p.state_code
         ORDER BY p.state_code ASC`,
        params
      ),
      query(
        `SELECT lp.possession_status, count(*)::int AS count
         FROM acquisition_proposals p
         JOIN land_parcels lp ON lp.proposal_id = p.id
         ${where}
         GROUP BY lp.possession_status`,
        params
      ),
      query(
        `SELECT sd.due_date, sd.met_date, sd.is_stayed
         FROM acquisition_proposals p
         JOIN statutory_deadlines sd ON sd.proposal_id = p.id
         ${where}`,
        params
      )
    ]);

  const notifiedSqm = Number(areaRes.rows[0].notified_sqm);
  const acquiredSqm = Number(areaRes.rows[0].acquired_sqm);
  const notifiedHa = Number((notifiedSqm / 10000).toFixed(2));
  const acquiredHa = Number((acquiredSqm / 10000).toFixed(2));
  const possessionPct = notifiedSqm > 0 ? Number(((acquiredSqm / notifiedSqm) * 100).toFixed(1)) : 0;

  const today = todayInKolkata();
  const deadlineCounts = { ON_TRACK: 0, APPROACHING: 0, DUE_SOON: 0, OVERDUE: 0, MET: 0, STAYED: 0 };
  for (const d of deadlinesRes.rows) {
    const st = computeOperationalDeadlineStatus({ dueDate: d.due_date, metDate: d.met_date, isStayed: d.is_stayed, today }).status;
    deadlineCounts[st] = (deadlineCounts[st] || 0) + 1;
  }

  return {
    dataSource: 'POSTGRESQL_LIVE_FICTITIOUS_DEMO_DATA',
    disclaimer: 'Student prototype — database-backed illustrative/fictitious records. Not official government data.',
    spatialMode: 'GEOJSON_JSONB_FALLBACK_NOT_POSTGIS',
    deadlineDisclaimer: DEADLINE_DISCLAIMER,
    areaNotified: {
      sqm: areaRes.rows[0].notified_sqm,
      hectares: notifiedHa,
      unit: 'Ha',
      parcelCount: areaRes.rows[0].total_parcels
    },
    areaAcquired: {
      sqm: areaRes.rows[0].acquired_sqm,
      hectares: acquiredHa,
      possessionPct,
      unit: 'Ha'
    },
    compensation: {
      assessedTotalInr: compRes.rows[0].assessed_total_inr,
      approvedTotalInr: compRes.rows[0].approved_total_inr,
      paidTotalInr: payRes.rows[0].paid_total_inr,
      pendingPayments: payRes.rows[0].pending_count,
      failedPayments: payRes.rows[0].failed_count,
      assessmentCount: compRes.rows[0].assessment_count,
      legalLabel: 'ILLUSTRATIVE — NOT A LEGAL DETERMINATION'
    },
    families: famRes.rows[0],
    rrProgress: rrRes.rows[0],
    stageDistribution: stageRes.rows,
    stateBreakdown: stateRes.rows.map((s) => ({
      stateCode: s.state_code,
      acquiredHa: Number((Number(s.acquired_sqm) / 10000).toFixed(2)),
      pendingHa: Number((Number(s.pending_sqm) / 10000).toFixed(2))
    })),
    parcelPossessionStatus: parcelStatusRes.rows,
    deadlineAdherence: {
      total: deadlinesRes.rows.length,
      counts: deadlineCounts,
      asOfDateKolkata: today
    }
  };
}

// -----------------------------------------------------------------------------
// Reports (portfolio, parcels, compensation, rr, deadlines, audit) + Safe CSV
// -----------------------------------------------------------------------------
async function generateReport(user, reportType, queryParams = {}, requestId = null) {
  const allowed = ['portfolio', 'parcels', 'compensation', 'rr', 'deadlines', 'audit'];
  const type = requireEnum(reportType, allowed, 'reportType');

  let headers = [];
  let rows = [];
  const params = [];
  const scopeConds = buildScopeConditions(user, 'p', params);
  if (queryParams.includeTestFixtures !== 'true') {
    scopeConds.push('p.is_test_fixture = FALSE');
  }
  const where = scopeConds.length > 0 ? `WHERE ${scopeConds.join(' AND ')}` : '';

  if (type === 'portfolio') {
    headers = ['Proposal Code', 'Project Name', 'State', 'District', 'Agency', 'Category', 'Stage', 'Budget (INR)', 'Data Origin'];
    const res = await query(`SELECT p.* FROM acquisition_proposals p ${where} ORDER BY p.proposal_code ASC`, params);
    rows = res.rows.map((p) => [p.proposal_code, p.project_name, p.state_code, p.district_name, p.proposing_agency, p.acquisition_category, p.stage, p.estimated_budget_inr, p.data_origin]);
  } else if (type === 'parcels') {
    headers = ['Parcel Code', 'Proposal Code', 'Khasra No', 'Village', 'Taluka', 'State', 'Recorded Area (sqm)', 'GeoJSON Area Approx (sqm)', 'Possession Status', 'Status Label'];
    const res = await query(
      `SELECT lp.*, p.proposal_code FROM land_parcels lp JOIN acquisition_proposals p ON p.id = lp.proposal_id ${where} ORDER BY lp.parcel_code ASC`,
      params
    );
    rows = res.rows.map((r) => [r.parcel_code, r.proposal_code, r.khasra_number, r.village_name, r.taluka_name, r.state_code, r.recorded_area_sqm, r.calculated_geom_area_sqm || '', r.possession_status, r.acquisition_status]);
  } else if (type === 'compensation') {
    headers = ['Assessment Code', 'Proposal Code', 'Parcel Code', 'Version', 'Status', 'Total (INR)', 'Legal Notice'];
    const res = await query(
      `SELECT ca.*, p.proposal_code, lp.parcel_code FROM compensation_assessments ca JOIN acquisition_proposals p ON p.id = ca.proposal_id JOIN land_parcels lp ON lp.id = ca.parcel_id ${where} ORDER BY lp.parcel_code ASC, ca.version_no DESC`,
      params
    );
    rows = res.rows.map((r) => [r.assessment_code, r.proposal_code, r.parcel_code, r.version_no, r.status, r.total_amount_inr, r.legal_label]);
  } else if (type === 'rr') {
    headers = ['Family Ref', 'Proposal Code', 'Parcel Code', 'Head of Family', 'Members', 'Displacement Status', 'Entitlement Code', 'Title', 'Amount (INR)', 'Delivery Status', 'Legal Notice'];
    const res = await query(
      `SELECT af.family_ref, p.proposal_code, lp.parcel_code, af.head_of_family, af.member_count, af.displacement_status,
              e.entitlement_code, e.title, e.assessed_amount_inr, e.delivery_status, e.legal_label
       FROM affected_families af
       JOIN acquisition_proposals p ON p.id = af.proposal_id
       LEFT JOIN land_parcels lp ON lp.id = af.parcel_id
       LEFT JOIN rr_entitlements e ON e.family_id = af.id
       ${where}
       ORDER BY af.family_ref ASC, e.entitlement_code ASC`,
      params
    );
    rows = res.rows.map((r) => [r.family_ref, r.proposal_code, r.parcel_code || '', r.head_of_family, r.member_count, r.displacement_status, r.entitlement_code || '', r.title || '', r.assessed_amount_inr || '0.00', r.delivery_status || '', r.legal_label || 'ILLUSTRATIVE — NOT A LEGAL DETERMINATION']);
  } else if (type === 'deadlines') {
    const dlData = await listDeadlines(user, queryParams);
    headers = ['Proposal Code', 'Parcel Code', 'Label', 'Type', 'Event Date', 'Due Date', 'Met Date', 'Status', 'Days Remaining', 'Source Ref'];
    rows = dlData.items.map((d) => [d.proposalCode, d.parcelCode || '', d.label, d.deadlineType, d.eventDate || '', d.dueDate, d.metDate || '', d.status, d.daysRemaining, d.sourceOrderRef || '']);
  } else if (type === 'audit') {
    if (!['SYSTEM_ADMIN', 'AUDITOR', 'REVIEWER_APPROVER'].includes(user.roleCode)) {
      throw new AppError('Forbidden: audit report restricted to authorized roles', 403, 'FORBIDDEN');
    }
    headers = ['Seq No', 'Timestamp (UTC)', 'Actor', 'Role', 'Action', 'Entity Type', 'Entity ID', 'Outcome', 'Event Hash'];
    const res = await query('SELECT * FROM audit_events ORDER BY seq_no DESC LIMIT 500');
    rows = res.rows.map((a) => [a.seq_no, a.event_ts_iso, a.actor_username || '', a.actor_role || '', a.action, a.entity_type, a.entity_id || '', a.outcome, a.event_hash]);
  }

  const format = String(queryParams.format || 'json').toLowerCase();
  if (format === 'csv') {
    await withTransaction(async (client) => {
      await logAuditEvent(client, {
        actor: user,
        action: 'REPORT_CSV_EXPORTED',
        entityType: 'REPORT',
        entityId: type,
        requestId,
        outcome: 'SUCCESS',
        afterSnapshot: { reportType: type, rowCount: rows.length }
      });
    });
    return {
      format: 'csv',
      filename: `nlams-report-${type}.csv`,
      csv: buildCsv(headers, rows, { includeBom: true })
    };
  }

  return {
    format: 'json',
    reportType: type,
    disclaimer: 'STUDENT PROTOTYPE — Fictitious/illustrative report output. Not an official government record.',
    headers,
    rows,
    generatedAt: new Date().toISOString()
  };
}

module.exports = {
  DEADLINE_DISCLAIMER,
  listFieldVerifications,
  createFieldVerification,
  reviewFieldVerification,
  listDocuments,
  storeUploadedDocument,
  resolveDocumentDownload,
  listDeadlines,
  createDeadline,
  updateDeadline,
  listAlerts,
  getDashboardSummary,
  generateReport
};
