const { withTransaction } = require('../db/pool');
const repo = require('../repositories/proposalRepository');
const AppError = require('../utils/AppError');
const { assertProposalScope } = require('../middleware/auth');
const { logAuditEvent } = require('./auditService');
const {
  STAGES,
  REASON_REQUIRED_STAGES,
  STAGE_TRANSITION_ROLES,
  getAllowedNextStages,
  isTransitionAllowed
} = require('../config/workflow');
const { normalizeMoneyString, parseMoneyToPaise } = require('../utils/money');
const { isValidIsoDate } = require('../utils/dates');
const {
  requireString,
  optionalString,
  requireEnum,
  parseOptionalInt,
  parseOptionalAreaDecimal,
  parsePagination,
  resolveSort
} = require('../utils/validation');

function formatProposal(row) {
  return {
    id: row.id,
    proposalCode: row.proposal_code,
    projectName: row.project_name,
    sponsoringMinistry: row.sponsoring_ministry,
    proposingAgency: row.proposing_agency,
    stateCode: row.state_code,
    districtName: row.district_name,
    acquisitionCategory: row.acquisition_category,
    urgencyFlag: row.urgency_flag,
    publicPurpose: row.public_purpose,
    estimatedBudgetInr: row.estimated_budget_inr,
    agriAreaHa: row.agri_area_ha,
    govtAreaHa: row.govt_area_ha,
    forestAreaHa: row.forest_area_ha,
    affectedPlotsCount: row.affected_plots_count,
    estimatedPafTotal: row.estimated_paf_total,
    estimatedScstPaf: row.estimated_scst_paf,
    rrColonyProvision: row.rr_colony_provision,
    stage: row.stage,
    priorStageBeforeStay: row.prior_stage_before_stay,
    allowedNextStages: getAllowedNextStages(row.stage, row.prior_stage_before_stay),
    stayOrderReference: row.stay_order_reference,
    stayOrderDate: row.stay_order_date,
    dataOrigin: row.data_origin,
    version: row.version,
    parcelCount: row.parcel_count !== undefined ? row.parcel_count : undefined,
    familyCount: row.family_count !== undefined ? row.family_count : undefined,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function parseProposalPayload(body, user) {
  const projectName = requireString(body, 'projectName', { min: 3, max: 250, label: 'Project Name' });
  const sponsoringMinistry = requireString(body, 'sponsoringMinistry', { min: 2, max: 120, label: 'Sponsoring Ministry' });
  const stateCode = requireString(body, 'stateCode', { min: 2, max: 10, label: 'State' }).toUpperCase();
  const districtName = requireString(body, 'districtName', { min: 2, max: 100, label: 'District' });
  const acquisitionCategory = requireEnum(body.acquisitionCategory || 'linear', ['linear', 'nonlinear'], 'acquisitionCategory');
  const urgencyFlag = Boolean(body.urgencyFlag);
  const publicPurpose = optionalString(body, 'publicPurpose', { max: 2000 });

  let estimatedBudgetInr;
  try {
    estimatedBudgetInr = normalizeMoneyString(body.estimatedBudgetInr, {
      allowNegative: false,
      allowZero: false,
      fieldName: 'estimatedBudgetInr'
    });
  } catch (err) {
    throw new AppError(err.message, 400, 'VALIDATION_ERROR');
  }

  const agriAreaHa = parseOptionalAreaDecimal(body.agriAreaHa, 'agriAreaHa');
  const govtAreaHa = parseOptionalAreaDecimal(body.govtAreaHa, 'govtAreaHa');
  const forestAreaHa = parseOptionalAreaDecimal(body.forestAreaHa, 'forestAreaHa');
  const affectedPlotsCount = parseOptionalInt(body.affectedPlotsCount, 'affectedPlotsCount', { min: 0, max: 1000000, defaultValue: 0 });
  const estimatedPafTotal = parseOptionalInt(body.estimatedPafTotal, 'estimatedPafTotal', { min: 0, max: 1000000, defaultValue: 0 });
  const estimatedScstPaf = parseOptionalInt(body.estimatedScstPaf, 'estimatedScstPaf', { min: 0, max: 1000000, defaultValue: 0 });
  if (estimatedScstPaf > estimatedPafTotal) {
    throw new AppError('SC/ST affected families cannot exceed total affected families', 400, 'VALIDATION_ERROR');
  }
  const rrColonyProvision = requireEnum(
    body.rrColonyProvision || 'model-colony',
    ['model-colony', 'lump-sum'],
    'rrColonyProvision'
  );

  const proposingAgency =
    user.scopeLevel === 'AGENCY' && user.agencyName
      ? user.agencyName
      : optionalString(body, 'proposingAgency', { max: 150 }) || user.agencyName || 'Demo Proposing Agency';

  return {
    projectName,
    sponsoringMinistry,
    proposingAgency,
    stateCode,
    districtName,
    acquisitionCategory,
    urgencyFlag,
    publicPurpose,
    estimatedBudgetInr,
    agriAreaHa,
    govtAreaHa,
    forestAreaHa,
    affectedPlotsCount,
    estimatedPafTotal,
    estimatedScstPaf,
    rrColonyProvision
  };
}

async function listProposals(user, queryParams) {
  const { page, pageSize } = parsePagination(queryParams, 20, 100);
  const { column, direction } = resolveSort(queryParams, repo.PROPOSAL_SORT_MAP, 'updatedAt');
  const stage = queryParams.stage ? requireEnum(queryParams.stage, STAGES, 'stage') : null;
  const category = queryParams.category
    ? requireEnum(queryParams.category, ['linear', 'nonlinear'], 'category')
    : null;

  const { rows, total } = await repo.listProposals({
    user,
    search: queryParams.search ? String(queryParams.search).trim() : null,
    stateCode: queryParams.state ? String(queryParams.state).trim().toUpperCase() : null,
    districtName: queryParams.district ? String(queryParams.district).trim() : null,
    stage,
    category,
    sortCol: column,
    sortDir: direction,
    page,
    pageSize
  });

  return {
    items: rows.map(formatProposal),
    total,
    page,
    pageSize
  };
}

async function getProposalDetail(user, proposalId) {
  const row = await repo.getProposalById(proposalId);
  if (!row) {
    throw new AppError('Proposal not found', 404, 'PROPOSAL_NOT_FOUND');
  }
  assertProposalScope(user, row);
  const history = await repo.getProposalHistory(proposalId);
  return {
    proposal: formatProposal(row),
    history: history.map((h) => ({
      id: h.id,
      fromStage: h.from_stage,
      toStage: h.to_stage,
      reason: h.reason,
      orderReference: h.order_reference,
      orderDate: h.order_date,
      actorId: h.actor_id,
      actorUsername: h.actor_username,
      actorFullName: h.actor_full_name,
      actorRole: h.actor_role,
      requestId: h.request_id,
      createdAt: h.created_at
    }))
  };
}

async function createProposal(user, body, requestId) {
  const parsed = parseProposalPayload(body, user);
  assertProposalScope(user, {
    state_code: parsed.stateCode,
    district_name: parsed.districtName,
    proposing_agency: parsed.proposingAgency
  });

  return withTransaction(async (client) => {
    const proposalCode = await repo.generateNextProposalCode(client);
    const created = await repo.insertProposal(client, {
      ...parsed,
      proposalCode,
      actorId: user.id
    });
    await repo.insertTransition(client, {
      proposalId: created.id,
      fromStage: null,
      toStage: 'DRAFT',
      reason: 'Draft proposal created.',
      actorId: user.id,
      actorRole: user.roleCode,
      requestId
    });
    await logAuditEvent(client, {
      actor: user,
      action: 'PROPOSAL_CREATED',
      entityType: 'PROPOSAL',
      entityId: created.id,
      requestId,
      outcome: 'SUCCESS',
      afterSnapshot: { proposalCode, projectName: created.project_name, stage: created.stage }
    });
    return formatProposal(created);
  });
}

async function updateProposal(user, proposalId, body, requestId) {
  const expectedVersion = parseOptionalInt(body.version, 'version', { min: 1, max: 1000000 });
  if (!expectedVersion) {
    throw new AppError('version is required for optimistic concurrency control', 400, 'VALIDATION_ERROR');
  }
  const parsed = parseProposalPayload(body, user);

  return withTransaction(async (client) => {
    const current = await repo.getProposalForUpdate(client, proposalId);
    if (!current) {
      throw new AppError('Proposal not found', 404, 'PROPOSAL_NOT_FOUND');
    }
    assertProposalScope(user, current);

    if (!['DRAFT', 'RETURNED_FOR_CORRECTION'].includes(current.stage)) {
      throw new AppError(
        `Proposal cannot be edited while in stage ${current.stage}. Only DRAFT or RETURNED_FOR_CORRECTION proposals are editable.`,
        409,
        'STAGE_NOT_EDITABLE'
      );
    }

    if (current.version !== expectedVersion) {
      throw new AppError(
        'Proposal was modified by another user. Reload and try again.',
        409,
        'VERSION_CONFLICT'
      );
    }

    const updated = await repo.updateProposalDraft(client, proposalId, expectedVersion, parsed, user.id);
    if (!updated) {
      throw new AppError('Version conflict while updating proposal', 409, 'VERSION_CONFLICT');
    }

    await logAuditEvent(client, {
      actor: user,
      action: 'PROPOSAL_UPDATED',
      entityType: 'PROPOSAL',
      entityId: proposalId,
      requestId,
      outcome: 'SUCCESS',
      beforeSnapshot: { projectName: current.project_name, version: current.version, estimatedBudgetInr: current.estimated_budget_inr },
      afterSnapshot: { projectName: updated.project_name, version: updated.version, estimatedBudgetInr: updated.estimated_budget_inr }
    });
    return formatProposal(updated);
  });
}

async function transitionProposal(user, proposalId, body, requestId) {
  const toStage = requireEnum(body.toStage, STAGES, 'toStage');
  const reason = optionalString(body, 'reason', { max: 2000 });
  const orderReference = optionalString(body, 'orderReference', { max: 150 });
  const orderDate = optionalString(body, 'orderDate', { max: 20 });
  const expectedVersion = parseOptionalInt(body.version, 'version', { min: 1, max: 1000000 });

  if (orderDate && !isValidIsoDate(orderDate)) {
    throw new AppError('orderDate must be a valid YYYY-MM-DD date', 400, 'VALIDATION_ERROR');
  }

  return withTransaction(async (client) => {
    const current = await repo.getProposalForUpdate(client, proposalId);
    if (!current) {
      throw new AppError('Proposal not found', 404, 'PROPOSAL_NOT_FOUND');
    }
    assertProposalScope(user, current);

    if (expectedVersion && current.version !== expectedVersion) {
      throw new AppError('Proposal version conflict. Reload and retry.', 409, 'VERSION_CONFLICT');
    }

    // Check role eligibility for target stage
    const allowedRoles = STAGE_TRANSITION_ROLES[toStage] || [];
    if (!allowedRoles.includes(user.roleCode)) {
      throw new AppError(
        `Role ${user.roleCode} is not authorized to transition a proposal to ${toStage}`,
        403,
        'FORBIDDEN'
      );
    }

    // Maker-checker: creator cannot approve their own return/rejection/award/possession/closure/lapse
    const selfRestrictedStages = new Set(['REJECTED', 'AWARD_DECLARED', 'POSSESSION_TAKEN', 'CLOSED', 'LAPSED', 'SEC19_DECLARED', 'RR_SCHEME_APPROVED']);
    if (selfRestrictedStages.has(toStage) && current.created_by && current.created_by === user.id) {
      throw new AppError('Maker-checker violation: you cannot approve or close a proposal you created', 403, 'SELF_APPROVAL_DENIED');
    }

    if (!isTransitionAllowed(current.stage, toStage, current.prior_stage_before_stay)) {
      throw new AppError(
        `Invalid workflow stage transition from ${current.stage} to ${toStage}`,
        409,
        'INVALID_STAGE_TRANSITION'
      );
    }

    if (REASON_REQUIRED_STAGES.has(toStage) && (!reason || reason.length < 10)) {
      throw new AppError(
        `A written reason (minimum 10 characters) is required to move a proposal to ${toStage}`,
        400,
        'REASON_REQUIRED'
      );
    }

    if (toStage === 'STAYED_BY_COURT' && !orderReference) {
      throw new AppError('Supporting court orderReference is required to record STAYED_BY_COURT', 400, 'ORDER_REFERENCE_REQUIRED');
    }

    // Operational workflow checks (NOT proof of statutory compliance — Decision D4)
    const gates = await repo.getOperationalGateSummary(client, proposalId);
    if (toStage === 'AWARD_DECLARED' && gates.parcelCount > 0 && gates.unverifiedLandRecords > 0) {
      throw new AppError(
        `Operational check blocked AWARD_DECLARED: ${gates.unverifiedLandRecords} parcel(s) do not have a VERIFIED current land record.`,
        409,
        'LAND_RECORD_VERIFICATION_INCOMPLETE'
      );
    }

    if (toStage === 'POSSESSION_TAKEN' || toStage === 'CLOSED') {
      const blockers = [];
      if (gates.approvedAssessments === 0) blockers.push('No approved compensation assessment exists.');
      if (gates.pendingPayments > 0) blockers.push(`${gates.pendingPayments} payment(s) remain pending/unreconciled.`);
      if (toStage === 'CLOSED' && parseMoneyToPaise(gates.paidTotalInr) < parseMoneyToPaise(gates.approvedTotalInr)) {
        blockers.push('Aggregate disbursed/deposited payments are less than approved assessments.');
      }
      if (gates.unresolvedFieldDiscrepancies > 0) {
        blockers.push(`${gates.unresolvedFieldDiscrepancies} unresolved field discrepancy visit(s) exist.`);
      }
      if (gates.attachedDocuments === 0) {
        blockers.push('No supporting possession/closure document is attached.');
      }
      if (toStage === 'CLOSED' && gates.openRrEntitlements > 0) {
        blockers.push(`${gates.openRrEntitlements} R&R entitlement(s) remain open/undelivered.`);
      }
      if (blockers.length > 0 && !body.overrideConfirmed) {
        throw new AppError(
          `Operational readiness checks failed for ${toStage}.`,
          409,
          'OPERATIONAL_CHECK_FAILED',
          blockers.map((msg) => ({ message: msg }))
        );
      }
    }

    let priorStage = current.prior_stage_before_stay;
    let stayRef = current.stay_order_reference;
    let stayDate = current.stay_order_date;
    if (toStage === 'STAYED_BY_COURT') {
      priorStage = current.stage;
      stayRef = orderReference;
      stayDate = orderDate || null;
    } else if (current.stage === 'STAYED_BY_COURT' && toStage === current.prior_stage_before_stay) {
      priorStage = null;
      stayRef = null;
      stayDate = null;
    }

    const updatedRes = await client.query(
      `UPDATE acquisition_proposals
       SET stage = $1,
           prior_stage_before_stay = $2,
           stay_order_reference = $3,
           stay_order_date = $4,
           version = version + 1,
           updated_by = $5
       WHERE id = $6
       RETURNING *`,
      [toStage, priorStage, stayRef, stayDate, user.id, proposalId]
    );
    const updated = updatedRes.rows[0];

    await repo.insertTransition(client, {
      proposalId,
      fromStage: current.stage,
      toStage,
      reason,
      orderReference,
      orderDate,
      actorId: user.id,
      actorRole: user.roleCode,
      requestId
    });

    await logAuditEvent(client, {
      actor: user,
      action: toStage === 'STAYED_BY_COURT' ? 'PROPOSAL_COURT_STAY' : 'PROPOSAL_STAGE_TRANSITION',
      entityType: 'PROPOSAL',
      entityId: proposalId,
      requestId,
      outcome: 'SUCCESS',
      beforeSnapshot: { stage: current.stage, version: current.version },
      afterSnapshot: { stage: toStage, version: updated.version, reason, orderReference, operationalGates: gates }
    });

    return {
      proposal: formatProposal(updated),
      operationalChecks: gates
    };
  });
}

module.exports = {
  listProposals,
  getProposalDetail,
  createProposal,
  updateProposal,
  transitionProposal
};
