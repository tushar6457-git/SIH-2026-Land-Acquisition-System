const { query } = require('../db/pool');
const { buildScopeConditions } = require('../middleware/auth');

const PROPOSAL_SORT_MAP = Object.freeze({
  createdAt: 'p.created_at',
  updatedAt: 'p.updated_at',
  proposalCode: 'p.proposal_code',
  projectName: 'p.project_name',
  stage: 'p.stage',
  stateCode: 'p.state_code',
  estimatedBudgetInr: 'p.estimated_budget_inr'
});

async function listProposals({ user, search, stateCode, districtName, stage, category, sortCol, sortDir, page, pageSize, includeTestFixtures = false }) {
  const params = [];
  const conds = buildScopeConditions(user, 'p', params);
  if (!includeTestFixtures) {
    conds.push('p.is_test_fixture = FALSE');
  }

  if (stateCode) {
    params.push(stateCode);
    conds.push(`p.state_code = $${params.length}`);
  }
  if (districtName) {
    params.push(districtName);
    conds.push(`LOWER(p.district_name) = LOWER($${params.length})`);
  }
  if (stage) {
    params.push(stage);
    conds.push(`p.stage = $${params.length}`);
  }
  if (category) {
    params.push(category);
    conds.push(`p.acquisition_category = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    const sIdx = params.length;
    conds.push(`(p.proposal_code ILIKE $${sIdx} OR p.project_name ILIKE $${sIdx} OR p.district_name ILIKE $${sIdx} OR p.proposing_agency ILIKE $${sIdx})`);
  }

  const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
  const countRes = await query(`SELECT count(*)::int AS total FROM acquisition_proposals p ${where}`, params);
  const total = countRes.rows[0].total;

  params.push(pageSize);
  const limitIdx = params.length;
  params.push((page - 1) * pageSize);
  const offsetIdx = params.length;

  const rowsRes = await query(
    `SELECT p.*,
            (SELECT count(*)::int FROM land_parcels lp WHERE lp.proposal_id = p.id) AS parcel_count,
            (SELECT count(*)::int FROM affected_families af WHERE af.proposal_id = p.id) AS family_count
     FROM acquisition_proposals p
     ${where}
     ORDER BY ${sortCol} ${sortDir}, p.id ASC
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    params
  );

  return { rows: rowsRes.rows, total };
}

async function getProposalById(id, client = null) {
  const exec = client ? client.query.bind(client) : query;
  const res = await exec('SELECT * FROM acquisition_proposals WHERE id = $1', [id]);
  return res.rows[0] || null;
}

async function getProposalForUpdate(client, id) {
  const res = await client.query('SELECT * FROM acquisition_proposals WHERE id = $1 FOR UPDATE', [id]);
  return res.rows[0] || null;
}

async function getProposalHistory(proposalId) {
  const res = await query(
    `SELECT t.*, u.username AS actor_username, u.full_name AS actor_full_name
     FROM proposal_stage_transitions t
     LEFT JOIN users u ON u.id = t.actor_id
     WHERE t.proposal_id = $1
     ORDER BY t.created_at DESC, t.id DESC`,
    [proposalId]
  );
  return res.rows;
}

async function generateNextProposalCode(client, year = new Date().getUTCFullYear()) {
  const prefix = `NLAMS-PROP-${year}-`;
  const res = await client.query(
    `SELECT count(*)::int AS cnt FROM acquisition_proposals WHERE proposal_code LIKE $1`,
    [`${prefix}%`]
  );
  const nextNum = res.rows[0].cnt + 1;
  return `${prefix}${String(nextNum).padStart(4, '0')}`;
}

async function insertProposal(client, data) {
  const res = await client.query(
    `INSERT INTO acquisition_proposals (
       proposal_code, project_name, sponsoring_ministry, proposing_agency,
       state_code, district_name, acquisition_category, urgency_flag, public_purpose,
       estimated_budget_inr, agri_area_ha, govt_area_ha, forest_area_ha,
       affected_plots_count, estimated_paf_total, estimated_scst_paf, rr_colony_provision,
       stage, data_origin, version, created_by, updated_by
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'DRAFT','USER_ENTERED',1,$18,$18)
     RETURNING *`,
    [
      data.proposalCode,
      data.projectName,
      data.sponsoringMinistry,
      data.proposingAgency,
      data.stateCode,
      data.districtName,
      data.acquisitionCategory,
      data.urgencyFlag,
      data.publicPurpose,
      data.estimatedBudgetInr,
      data.agriAreaHa,
      data.govtAreaHa,
      data.forestAreaHa,
      data.affectedPlotsCount,
      data.estimatedPafTotal,
      data.estimatedScstPaf,
      data.rrColonyProvision,
      data.actorId
    ]
  );
  return res.rows[0];
}

async function updateProposalDraft(client, id, expectedVersion, fields, actorId) {
  const res = await client.query(
    `UPDATE acquisition_proposals
     SET project_name = $1,
         sponsoring_ministry = $2,
         state_code = $3,
         district_name = $4,
         acquisition_category = $5,
         urgency_flag = $6,
         public_purpose = $7,
         estimated_budget_inr = $8,
         agri_area_ha = $9,
         govt_area_ha = $10,
         forest_area_ha = $11,
         affected_plots_count = $12,
         estimated_paf_total = $13,
         estimated_scst_paf = $14,
         rr_colony_provision = $15,
         version = version + 1,
         updated_by = $16
     WHERE id = $17 AND version = $18
     RETURNING *`,
    [
      fields.projectName,
      fields.sponsoringMinistry,
      fields.stateCode,
      fields.districtName,
      fields.acquisitionCategory,
      fields.urgencyFlag,
      fields.publicPurpose,
      fields.estimatedBudgetInr,
      fields.agriAreaHa,
      fields.govtAreaHa,
      fields.forestAreaHa,
      fields.affectedPlotsCount,
      fields.estimatedPafTotal,
      fields.estimatedScstPaf,
      fields.rrColonyProvision,
      actorId,
      id,
      expectedVersion
    ]
  );
  return res.rows[0] || null;
}

async function insertTransition(client, tx) {
  const res = await client.query(
    `INSERT INTO proposal_stage_transitions (
       proposal_id, from_stage, to_stage, reason, order_reference, order_date, actor_id, actor_role, request_id
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     RETURNING *`,
    [
      tx.proposalId,
      tx.fromStage,
      tx.toStage,
      tx.reason || null,
      tx.orderReference || null,
      tx.orderDate || null,
      tx.actorId || null,
      tx.actorRole || null,
      tx.requestId || null
    ]
  );
  return res.rows[0];
}

async function getOperationalGateSummary(client, proposalId) {
  // Run sequentially on the single checked-out transaction client (avoids pg deprecation warning)
  const parcelsRes = await client.query('SELECT count(*)::int AS total FROM land_parcels WHERE proposal_id = $1', [proposalId]);
  const unverifiedRecordsRes = await client.query(
    `SELECT count(*)::int AS cnt
     FROM land_parcels lp
     LEFT JOIN land_records lr ON lr.parcel_id = lp.id AND lr.is_current = TRUE
     WHERE lp.proposal_id = $1 AND (lr.id IS NULL OR lr.verification_status <> 'VERIFIED')`,
    [proposalId]
  );
  const approvedAwardsRes = await client.query(
    `SELECT count(*)::int AS cnt, COALESCE(SUM(total_amount_inr), 0)::text AS approved_total
     FROM compensation_assessments
     WHERE proposal_id = $1 AND is_current = TRUE AND status = 'APPROVED'`,
    [proposalId]
  );
  const paymentsRes = await client.query(
    `SELECT COALESCE(SUM(CASE WHEN status IN ('DISBURSED','DEPOSITED_IN_AUTHORITY') THEN amount_inr ELSE 0 END), 0)::text AS paid_total,
            count(*) FILTER (WHERE status = 'PENDING' OR status = 'APPROVED_FOR_PAYMENT')::int AS pending_payments
     FROM compensation_payments
     WHERE proposal_id = $1`,
    [proposalId]
  );
  const openDiscrepRes = await client.query(
    `SELECT count(*)::int AS cnt
     FROM field_verifications
     WHERE proposal_id = $1 AND outcome IN ('DISCREPANCY_FOUND', 'REQUIRES_RESURVEY') AND review_status <> 'REVIEWED_ACCEPTED'`,
    [proposalId]
  );
  const docsRes = await client.query(
    'SELECT count(*)::int AS cnt FROM documents WHERE proposal_id = $1 AND is_current = TRUE',
    [proposalId]
  );
  const rrRes = await client.query(
    `SELECT count(*)::int AS total_entitlements,
            count(*) FILTER (WHERE delivery_status IN ('RECORDED','IN_PROGRESS','WITHHELD'))::int AS open_entitlements
     FROM rr_entitlements e
     JOIN affected_families af ON af.id = e.family_id
     WHERE af.proposal_id = $1`,
    [proposalId]
  );

  return {
    parcelCount: parcelsRes.rows[0].total,
    unverifiedLandRecords: unverifiedRecordsRes.rows[0].cnt,
    approvedAssessments: approvedAwardsRes.rows[0].cnt,
    approvedTotalInr: approvedAwardsRes.rows[0].approved_total,
    paidTotalInr: paymentsRes.rows[0].paid_total,
    pendingPayments: paymentsRes.rows[0].pending_payments,
    unresolvedFieldDiscrepancies: openDiscrepRes.rows[0].cnt,
    attachedDocuments: docsRes.rows[0].cnt,
    totalRrEntitlements: rrRes.rows[0].total_entitlements,
    openRrEntitlements: rrRes.rows[0].open_entitlements
  };
}

module.exports = {
  PROPOSAL_SORT_MAP,
  listProposals,
  getProposalById,
  getProposalForUpdate,
  getProposalHistory,
  generateNextProposalCode,
  insertProposal,
  updateProposalDraft,
  insertTransition,
  getOperationalGateSummary
};
