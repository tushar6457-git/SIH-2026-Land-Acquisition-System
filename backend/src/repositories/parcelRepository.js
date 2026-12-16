const { query } = require('../db/pool');
const { buildScopeConditions } = require('../middleware/auth');

const PARCEL_SORT_MAP = Object.freeze({
  parcelCode: 'lp.parcel_code',
  villageName: 'lp.village_name',
  khasraNumber: 'lp.khasra_number',
  recordedAreaSqm: 'lp.recorded_area_sqm',
  possessionStatus: 'lp.possession_status',
  updatedAt: 'lp.updated_at'
});

async function listParcels({ user, proposalId, village, search, possessionStatus, sortCol, sortDir, page, pageSize, includeTestFixtures = false }) {
  const params = [];
  const conds = buildScopeConditions(user, 'p', params);
  if (!includeTestFixtures) {
    conds.push('lp.is_test_fixture = FALSE');
    conds.push('p.is_test_fixture = FALSE');
  }

  if (proposalId) {
    params.push(proposalId);
    conds.push(`lp.proposal_id = $${params.length}`);
  }
  if (village && village !== 'all') {
    params.push(village);
    conds.push(`LOWER(lp.village_name) = LOWER($${params.length})`);
  }
  if (possessionStatus) {
    params.push(possessionStatus);
    conds.push(`lp.possession_status = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conds.push(`(
      lp.parcel_code ILIKE $${idx}
      OR lp.khasra_number ILIKE $${idx}
      OR lp.village_name ILIKE $${idx}
      OR EXISTS (
        SELECT 1 FROM land_records lr
        JOIN parcel_ownership_shares pos ON pos.land_record_id = lr.id
        JOIN land_owners lo ON lo.id = pos.owner_id
        WHERE lr.parcel_id = lp.id AND lr.is_current = TRUE AND lo.full_name ILIKE $${idx}
      )
    )`);
  }

  const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
  const countRes = await query(
    `SELECT count(*)::int AS total
     FROM land_parcels lp
     JOIN acquisition_proposals p ON p.id = lp.proposal_id
     ${where}`,
    params
  );
  const total = countRes.rows[0].total;

  params.push(pageSize);
  const limitIdx = params.length;
  params.push((page - 1) * pageSize);
  const offsetIdx = params.length;

  const rowsRes = await query(
    `SELECT lp.*, p.proposal_code, p.project_name, p.proposing_agency,
            lr.id AS current_record_id, lr.version_no AS record_version_no,
            lr.ror_reference, lr.verification_status AS record_verification_status,
            (
              SELECT COALESCE(string_agg(lo.full_name, ', ' ORDER BY pos.share_percent DESC, lo.full_name ASC), '')
              FROM parcel_ownership_shares pos
              JOIN land_owners lo ON lo.id = pos.owner_id
              WHERE pos.land_record_id = lr.id
            ) AS owner_summary
     FROM land_parcels lp
     JOIN acquisition_proposals p ON p.id = lp.proposal_id
     LEFT JOIN land_records lr ON lr.parcel_id = lp.id AND lr.is_current = TRUE
     ${where}
     ORDER BY ${sortCol} ${sortDir}, lp.parcel_code ASC
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    params
  );

  return { rows: rowsRes.rows, total };
}

async function getParcelById(parcelId) {
  const res = await query(
    `SELECT lp.*, p.proposal_code, p.project_name, p.proposing_agency, p.state_code AS prop_state_code, p.district_name AS prop_district_name
     FROM land_parcels lp
     JOIN acquisition_proposals p ON p.id = lp.proposal_id
     WHERE lp.id = $1`,
    [parcelId]
  );
  return res.rows[0] || null;
}

async function getLandRecordHistory(parcelId) {
  const recRes = await query(
    `SELECT lr.*, u.username AS verified_by_username
     FROM land_records lr
     LEFT JOIN users u ON u.id = lr.verified_by
     WHERE lr.parcel_id = $1
     ORDER BY lr.version_no DESC`,
    [parcelId]
  );

  const records = recRes.rows;
  if (records.length === 0) return [];

  const recordIds = records.map((r) => r.id);
  const sharesRes = await query(
    `SELECT pos.*, lo.owner_code, lo.full_name, lo.owner_type, lo.contact_masked
     FROM parcel_ownership_shares pos
     JOIN land_owners lo ON lo.id = pos.owner_id
     WHERE pos.land_record_id = ANY($1::uuid[])
     ORDER BY pos.share_percent DESC, lo.full_name ASC`,
    [recordIds]
  );

  const sharesByRecord = new Map();
  for (const sh of sharesRes.rows) {
    if (!sharesByRecord.has(sh.land_record_id)) sharesByRecord.set(sh.land_record_id, []);
    sharesByRecord.get(sh.land_record_id).push({
      id: sh.id,
      ownerId: sh.owner_id,
      ownerCode: sh.owner_code,
      fullName: sh.full_name,
      ownerType: sh.owner_type,
      contactMasked: sh.contact_masked,
      sharePercent: sh.share_percent,
      ownershipNote: sh.ownership_note
    });
  }

  return records.map((r) => ({
    id: r.id,
    parcelId: r.parcel_id,
    versionNo: r.version_no,
    isCurrent: r.is_current,
    rorReference: r.ror_reference,
    khataNumber: r.khata_number,
    landClassification: r.land_classification,
    recordedAreaSqm: r.recorded_area_sqm,
    encumbranceNote: r.encumbrance_note,
    verificationSource: r.verification_source,
    verificationStatus: r.verification_status,
    verifiedBy: r.verified_by,
    verifiedByUsername: r.verified_by_username,
    verifiedAt: r.verified_at,
    supersededAt: r.superseded_at,
    createdBy: r.created_by,
    notes: r.notes,
    isDemo: r.is_demo,
    createdAt: r.created_at,
    ownershipShares: sharesByRecord.get(r.id) || []
  }));
}

async function listOwners(search = null) {
  if (search) {
    const res = await query(
      'SELECT * FROM land_owners WHERE full_name ILIKE $1 OR owner_code ILIKE $1 ORDER BY full_name ASC LIMIT 100',
      [`%${search}%`]
    );
    return res.rows;
  }
  const res = await query('SELECT * FROM land_owners ORDER BY full_name ASC LIMIT 200');
  return res.rows;
}

module.exports = {
  PARCEL_SORT_MAP,
  listParcels,
  getParcelById,
  getLandRecordHistory,
  listOwners
};
