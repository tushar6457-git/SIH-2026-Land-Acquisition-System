const crypto = require('node:crypto');
const { query, withTransaction } = require('../db/pool');
const proposalRepo = require('../repositories/proposalRepository');
const { buildScopeConditions, assertProposalScope } = require('../middleware/auth');
const { logAuditEvent } = require('./auditService');
const AppError = require('../utils/AppError');
const { normalizeMoneyString } = require('../utils/money');
const { isValidIsoDate } = require('../utils/dates');
const {
  assertUuid,
  requireString,
  optionalString,
  requireEnum,
  parseOptionalInt
} = require('../utils/validation');

const LEGAL_LABEL = 'ILLUSTRATIVE — NOT A LEGAL DETERMINATION';

async function listFamiliesAndEntitlements(user, queryParams = {}) {
  const params = [];
  const conds = buildScopeConditions(user, 'p', params);
  if (queryParams.includeTestFixtures !== 'true') {
    conds.push('af.is_test_fixture = FALSE', 'p.is_test_fixture = FALSE');
  }
  if (queryParams.proposalId) {
    params.push(assertUuid(queryParams.proposalId, 'proposalId'));
    conds.push(`af.proposal_id = $${params.length}`);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
  const famRes = await query(
    `SELECT af.*, p.proposal_code, lp.parcel_code
     FROM affected_families af
     JOIN acquisition_proposals p ON p.id = af.proposal_id
     LEFT JOIN land_parcels lp ON lp.id = af.parcel_id
     ${where}
     ORDER BY af.family_ref ASC`,
    params
  );

  const families = famRes.rows;
  let entByFam = new Map();
  if (families.length > 0) {
    const famIds = families.map((f) => f.id);
    const entRes = await query(
      `SELECT * FROM rr_entitlements WHERE family_id = ANY($1::uuid[]) ORDER BY entitlement_code ASC`,
      [famIds]
    );
    for (const e of entRes.rows) {
      if (!entByFam.has(e.family_id)) entByFam.set(e.family_id, []);
      entByFam.get(e.family_id).push({
        id: e.id,
        familyId: e.family_id,
        entitlementCode: e.entitlement_code,
        title: e.title,
        entitlementKind: e.entitlement_kind,
        assessedAmountInr: e.assessed_amount_inr,
        nonMonetaryDescription: e.non_monetary_description,
        deliveryStatus: e.delivery_status,
        deliveredDate: e.delivered_date,
        evidenceDocumentId: e.evidence_document_id,
        legalLabel: e.legal_label,
        notes: e.notes,
        isDemo: e.is_demo
      });
    }
  }

  return families.map((f) => ({
    id: f.id,
    familyRef: f.family_ref,
    proposalId: f.proposal_id,
    proposalCode: f.proposal_code,
    parcelId: f.parcel_id,
    parcelCode: f.parcel_code,
    headOfFamily: f.head_of_family,
    memberCount: f.member_count,
    isLandowner: f.is_landowner,
    isLivelihoodDependent: f.is_livelihood_dependent,
    displacementStatus: f.displacement_status,
    adminCategory: f.admin_category,
    isScStFlag: f.is_sc_st_flag,
    notes: f.notes,
    isDemo: f.is_demo,
    entitlements: entByFam.get(f.id) || []
  }));
}

async function createFamily(user, body, requestId) {
  const proposalId = assertUuid(body.proposalId, 'proposalId');
  const parcelId = body.parcelId ? assertUuid(body.parcelId, 'parcelId') : null;
  const headOfFamily = requireString(body, 'headOfFamily', { min: 2, max: 180, label: 'Head of Family' });
  const memberCount = parseOptionalInt(body.memberCount, 'memberCount', { min: 1, max: 500, defaultValue: 1 });
  const displacementStatus = requireEnum(
    body.displacementStatus || 'NOT_DISPLACED',
    ['NOT_DISPLACED', 'PENDING_RESETTLEMENT', 'DISPLACED', 'RESETTLED'],
    'displacementStatus'
  );
  const adminCategory = optionalString(body, 'adminCategory', { max: 60 });
  const notes = optionalString(body, 'notes', { max: 1000 });
  const familyRef =
    optionalString(body, 'familyRef', { max: 60 }) ||
    `FAM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  return withTransaction(async (client) => {
    const proposal = await proposalRepo.getProposalById(proposalId, client);
    if (!proposal) throw new AppError('Proposal not found', 404, 'PROPOSAL_NOT_FOUND');
    assertProposalScope(user, proposal);

    const res = await client.query(
      `INSERT INTO affected_families (
         family_ref, proposal_id, parcel_id, head_of_family, member_count,
         is_landowner, is_livelihood_dependent, displacement_status, admin_category,
         is_sc_st_flag, notes, is_demo, created_by
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,FALSE,$12)
       RETURNING *`,
      [
        familyRef,
        proposalId,
        parcelId,
        headOfFamily,
        memberCount,
        Boolean(body.isLandowner),
        Boolean(body.isLivelihoodDependent),
        displacementStatus,
        adminCategory,
        Boolean(body.isScStFlag),
        notes,
        user.id
      ]
    );
    const created = res.rows[0];
    await logAuditEvent(client, {
      actor: user,
      action: 'FAMILY_CREATED',
      entityType: 'AFFECTED_FAMILY',
      entityId: created.id,
      requestId,
      outcome: 'SUCCESS',
      afterSnapshot: { familyRef, proposalId, displacementStatus }
    });
    return created;
  });
}

async function addEntitlement(user, familyId, body, requestId) {
  const entitlementCode = requireString(body, 'entitlementCode', { min: 2, max: 60, label: 'Entitlement Code' }).toUpperCase();
  const title = requireString(body, 'title', { min: 2, max: 200, label: 'Entitlement Title' });
  const entitlementKind = requireEnum(body.entitlementKind || 'MONETARY', ['MONETARY', 'NON_MONETARY', 'BOTH'], 'entitlementKind');
  const deliveryStatus = requireEnum(
    body.deliveryStatus || 'RECORDED',
    ['RECORDED', 'IN_PROGRESS', 'DELIVERED', 'WITHHELD', 'CANCELLED'],
    'deliveryStatus'
  );
  const deliveredDate = optionalString(body, 'deliveredDate', { max: 20 });
  if (deliveredDate && !isValidIsoDate(deliveredDate)) {
    throw new AppError('deliveredDate must be YYYY-MM-DD', 400, 'VALIDATION_ERROR');
  }
  const nonMonetaryDescription = optionalString(body, 'nonMonetaryDescription', { max: 1000 });
  const evidenceDocumentId = body.evidenceDocumentId ? assertUuid(body.evidenceDocumentId, 'evidenceDocumentId') : null;
  const notes = optionalString(body, 'notes', { max: 1000 });

  let assessedAmountInr = '0.00';
  if (body.assessedAmountInr !== undefined && body.assessedAmountInr !== null && body.assessedAmountInr !== '') {
    try {
      assessedAmountInr = normalizeMoneyString(body.assessedAmountInr, {
        allowNegative: false,
        allowZero: true,
        fieldName: 'assessedAmountInr'
      });
    } catch (err) {
      throw new AppError(err.message, 400, 'VALIDATION_ERROR');
    }
  }

  return withTransaction(async (client) => {
    const famRes = await client.query(
      `SELECT af.*, p.state_code, p.district_name, p.proposing_agency
       FROM affected_families af
       JOIN acquisition_proposals p ON p.id = af.proposal_id
       WHERE af.id = $1 FOR UPDATE`,
      [familyId]
    );
    if (famRes.rows.length === 0) throw new AppError('Affected family not found', 404, 'FAMILY_NOT_FOUND');
    assertProposalScope(user, famRes.rows[0]);

    const dupCheck = await client.query(
      'SELECT id FROM rr_entitlements WHERE family_id = $1 AND entitlement_code = $2',
      [familyId, entitlementCode]
    );
    if (dupCheck.rows.length > 0) {
      throw new AppError(
        `Duplicate entitlement code "${entitlementCode}" for this family`,
        409,
        'DUPLICATE_ENTITLEMENT'
      );
    }

    const ins = await client.query(
      `INSERT INTO rr_entitlements (
         family_id, entitlement_code, title, entitlement_kind, assessed_amount_inr,
         non_monetary_description, delivery_status, delivered_date, evidence_document_id,
         legal_label, notes, is_demo, created_by
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,FALSE,$12)
       RETURNING *`,
      [
        familyId, entitlementCode, title, entitlementKind, assessedAmountInr,
        nonMonetaryDescription, deliveryStatus, deliveredDate, evidenceDocumentId,
        LEGAL_LABEL, notes, user.id
      ]
    );
    await logAuditEvent(client, {
      actor: user,
      action: 'RR_ENTITLEMENT_ADDED',
      entityType: 'RR_ENTITLEMENT',
      entityId: ins.rows[0].id,
      requestId,
      outcome: 'SUCCESS',
      afterSnapshot: { familyId, entitlementCode, assessedAmountInr, deliveryStatus, legalLabel: LEGAL_LABEL }
    });
    return ins.rows[0];
  });
}

async function updateEntitlementStatus(user, entitlementId, body, requestId) {
  const deliveryStatus = requireEnum(
    body.deliveryStatus,
    ['RECORDED', 'IN_PROGRESS', 'DELIVERED', 'WITHHELD', 'CANCELLED'],
    'deliveryStatus'
  );
  const deliveredDate = optionalString(body, 'deliveredDate', { max: 20 });
  if (deliveredDate && !isValidIsoDate(deliveredDate)) {
    throw new AppError('deliveredDate must be YYYY-MM-DD', 400, 'VALIDATION_ERROR');
  }
  const notes = optionalString(body, 'notes', { max: 1000 });

  return withTransaction(async (client) => {
    const res = await client.query(
      `SELECT e.*, p.state_code, p.district_name, p.proposing_agency
       FROM rr_entitlements e
       JOIN affected_families af ON af.id = e.family_id
       JOIN acquisition_proposals p ON p.id = af.proposal_id
       WHERE e.id = $1 FOR UPDATE`,
      [entitlementId]
    );
    if (res.rows.length === 0) throw new AppError('Entitlement not found', 404, 'ENTITLEMENT_NOT_FOUND');
    const prev = res.rows[0];
    assertProposalScope(user, prev);

    const upd = await client.query(
      `UPDATE rr_entitlements
       SET delivery_status = $1,
           delivered_date = COALESCE($2, delivered_date),
           notes = COALESCE($3, notes)
       WHERE id = $4
       RETURNING *`,
      [deliveryStatus, deliveredDate, notes, entitlementId]
    );
    await logAuditEvent(client, {
      actor: user,
      action: 'RR_ENTITLEMENT_UPDATED',
      entityType: 'RR_ENTITLEMENT',
      entityId: entitlementId,
      requestId,
      outcome: 'SUCCESS',
      beforeSnapshot: { deliveryStatus: prev.delivery_status },
      afterSnapshot: { deliveryStatus, deliveredDate }
    });
    return upd.rows[0];
  });
}

async function listMilestones(user, queryParams = {}) {
  const params = [];
  const conds = buildScopeConditions(user, 'p', params);
  if (queryParams.includeTestFixtures !== 'true') {
    conds.push('p.is_test_fixture = FALSE');
  }
  if (queryParams.proposalId) {
    params.push(assertUuid(queryParams.proposalId, 'proposalId'));
    conds.push(`m.proposal_id = $${params.length}`);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
  const res = await query(
    `SELECT m.*, p.proposal_code
     FROM rr_infrastructure_milestones m
     JOIN acquisition_proposals p ON p.id = m.proposal_id
     ${where}
     ORDER BY m.colony_name ASC, m.milestone_name ASC`,
    params
  );
  return res.rows.map((m) => ({
    id: m.id,
    proposalId: m.proposal_id,
    proposalCode: m.proposal_code,
    colonyName: m.colony_name,
    milestoneName: m.milestone_name,
    targetUnits: m.target_units,
    completedUnits: m.completed_units,
    status: m.status,
    targetDate: m.target_date,
    completedDate: m.completed_date,
    notes: m.notes,
    isDemo: m.is_demo
  }));
}

async function createMilestone(user, body, requestId) {
  const proposalId = assertUuid(body.proposalId, 'proposalId');
  const colonyName = requireString(body, 'colonyName', { min: 2, max: 180, label: 'Colony Name' });
  const milestoneName = requireString(body, 'milestoneName', { min: 2, max: 200, label: 'Milestone Name' });
  const targetUnits = parseOptionalInt(body.targetUnits, 'targetUnits', { min: 0, max: 1000000, defaultValue: 0 });
  const completedUnits = parseOptionalInt(body.completedUnits, 'completedUnits', { min: 0, max: 1000000, defaultValue: 0 });
  const status = requireEnum(body.status || 'PLANNED', ['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'DELAYED'], 'status');
  const targetDate = optionalString(body, 'targetDate', { max: 20 });
  if (targetDate && !isValidIsoDate(targetDate)) {
    throw new AppError('targetDate must be YYYY-MM-DD', 400, 'VALIDATION_ERROR');
  }

  return withTransaction(async (client) => {
    const proposal = await proposalRepo.getProposalById(proposalId, client);
    if (!proposal) throw new AppError('Proposal not found', 404, 'PROPOSAL_NOT_FOUND');
    assertProposalScope(user, proposal);

    const ins = await client.query(
      `INSERT INTO rr_infrastructure_milestones (
         proposal_id, colony_name, milestone_name, target_units, completed_units,
         status, target_date, notes, is_demo
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,FALSE)
       RETURNING *`,
      [proposalId, colonyName, milestoneName, targetUnits, completedUnits, status, targetDate, optionalString(body, 'notes', { max: 1000 })]
    );
    await logAuditEvent(client, {
      actor: user,
      action: 'RR_MILESTONE_CREATED',
      entityType: 'RR_MILESTONE',
      entityId: ins.rows[0].id,
      requestId,
      outcome: 'SUCCESS',
      afterSnapshot: { colonyName, milestoneName, status }
    });
    return ins.rows[0];
  });
}

module.exports = {
  listFamiliesAndEntitlements,
  createFamily,
  addEntitlement,
  updateEntitlementStatus,
  listMilestones,
  createMilestone
};
