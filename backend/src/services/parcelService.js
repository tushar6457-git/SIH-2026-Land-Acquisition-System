const crypto = require('node:crypto');
const { withTransaction, query } = require('../db/pool');
const repo = require('../repositories/parcelRepository');
const proposalRepo = require('../repositories/proposalRepository');
const AppError = require('../utils/AppError');
const { assertProposalScope } = require('../middleware/auth');
const { logAuditEvent } = require('./auditService');
const { validateGeoJsonGeometry } = require('../utils/geojson');
const { parsePercentToBasisTenThousand, formatScaledPercent } = require('../utils/money');
const {
  assertUuid,
  requireString,
  optionalString,
  requireEnum,
  parseRequiredPositiveAreaSqm,
  parsePagination,
  resolveSort
} = require('../utils/validation');

function formatParcel(row) {
  const areaHa = row.recorded_area_sqm
    ? (Number(row.recorded_area_sqm) / 10000).toFixed(2)
    : null;
  return {
    id: row.id,
    parcelCode: row.parcel_code,
    proposalId: row.proposal_id,
    proposalCode: row.proposal_code,
    projectName: row.project_name,
    khasraNumber: row.khasra_number,
    villageName: row.village_name,
    talukaName: row.taluka_name,
    districtName: row.district_name,
    stateCode: row.state_code,
    landType: row.land_type,
    recordedAreaSqm: row.recorded_area_sqm,
    recordedAreaHa: areaHa,
    calculatedGeomAreaSqm: row.calculated_geom_area_sqm,
    areaCalculationMethod: row.area_calculation_method,
    geojsonGeom: row.geojson_geom,
    bbox: row.bbox,
    svgPathId: row.svg_path_id,
    acquisitionStatus: row.acquisition_status,
    badgeClass: row.badge_class,
    possessionStatus: row.possession_status,
    possessionDate: row.possession_date,
    illustrativeAmountInr: row.illustrative_amount_inr,
    displayAmountNote: row.display_amount_note,
    spatialStorageNote: row.spatial_storage_note,
    currentRecordId: row.current_record_id || null,
    recordVersionNo: row.record_version_no || null,
    rorReference: row.ror_reference || null,
    recordVerificationStatus: row.record_verification_status || 'UNVERIFIED',
    ownerSummary: row.owner_summary || '',
    isDemo: row.is_demo,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function validateAndSumOwnershipShares(shares) {
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new AppError('At least one ownership share is required', 400, 'VALIDATION_ERROR');
  }
  let totalScaled = 0n;
  const seenOwners = new Set();
  const normalized = [];

  for (const s of shares) {
    const ownerId = s.ownerId ? assertUuid(s.ownerId, 'ownerId') : null;
    const ownerName = !ownerId ? requireString(s, 'ownerName', { min: 2, max: 180, label: 'Owner Name' }) : null;
    const ownerType = s.ownerType
      ? requireEnum(s.ownerType, ['INDIVIDUAL', 'COOPERATIVE', 'GOVERNMENT', 'TRUST', 'OTHER'], 'ownerType')
      : 'INDIVIDUAL';

    if (ownerId) {
      if (seenOwners.has(ownerId)) {
        throw new AppError('Duplicate owner in ownership shares list', 400, 'VALIDATION_ERROR');
      }
      seenOwners.add(ownerId);
    }

    let scaled;
    try {
      scaled = parsePercentToBasisTenThousand(s.sharePercent, 'sharePercent');
    } catch (err) {
      throw new AppError(err.message, 400, 'VALIDATION_ERROR');
    }
    totalScaled += scaled;
    normalized.push({
      ownerId,
      ownerName,
      ownerType,
      sharePercent: formatScaledPercent(scaled),
      ownershipNote: optionalString(s, 'ownershipNote', { max: 200 })
    });
  }

  if (totalScaled !== 1000000n) {
    throw new AppError(
      `Ownership shares must total exactly 100.0000% (got ${formatScaledPercent(totalScaled)}%)`,
      400,
      'OWNERSHIP_SHARE_SUM_INVALID'
    );
  }
  return normalized;
}

async function listParcels(user, queryParams) {
  const { page, pageSize } = parsePagination(queryParams, 50, 200);
  const { column, direction } = resolveSort(queryParams, repo.PARCEL_SORT_MAP, 'parcelCode');
  const proposalId = queryParams.proposalId ? assertUuid(queryParams.proposalId, 'proposalId') : null;
  const possessionStatus = queryParams.possessionStatus
    ? requireEnum(queryParams.possessionStatus, ['NOT_TAKEN', 'PENDING_VERIFICATION', 'POSSESSION_TAKEN', 'STAYED'], 'possessionStatus')
    : null;

  const { rows, total } = await repo.listParcels({
    user,
    proposalId,
    village: queryParams.village ? String(queryParams.village).trim() : null,
    search: queryParams.search ? String(queryParams.search).trim() : null,
    possessionStatus,
    sortCol: column,
    sortDir: direction,
    page,
    pageSize
  });

  return {
    items: rows.map(formatParcel),
    total,
    page,
    pageSize,
    spatialMode: 'GEOJSON_JSONB_FALLBACK_NOT_POSTGIS'
  };
}

async function getParcelGeoJsonCollection(user, queryParams) {
  const result = await listParcels(user, { ...queryParams, pageSize: 200, page: 1 });
  const features = result.items
    .filter((p) => p.geojsonGeom)
    .map((p) => ({
      type: 'Feature',
      id: p.parcelCode,
      geometry: p.geojsonGeom,
      bbox: p.bbox,
      properties: {
        id: p.id,
        parcelCode: p.parcelCode,
        proposalId: p.proposalId,
        proposalCode: p.proposalCode,
        khasraNumber: p.khasraNumber,
        villageName: p.villageName,
        talukaName: p.talukaName,
        recordedAreaSqm: p.recordedAreaSqm,
        calculatedGeomAreaSqm: p.calculatedGeomAreaSqm,
        areaCalculationMethod: p.areaCalculationMethod,
        acquisitionStatus: p.acquisitionStatus,
        badgeClass: p.badgeClass,
        possessionStatus: p.possessionStatus,
        ownerSummary: p.ownerSummary,
        displayAmountNote: p.displayAmountNote,
        svgPathId: p.svgPathId,
        spatialStorageNote: p.spatialStorageNote,
        isDemo: p.isDemo
      }
    }));

  return {
    type: 'FeatureCollection',
    spatialStorageNote: 'GEOJSON_JSONB_FALLBACK_NOT_POSTGIS',
    features
  };
}

async function getParcelDetail(user, parcelId) {
  const row = await repo.getParcelById(parcelId);
  if (!row) throw new AppError('Parcel not found', 404, 'PARCEL_NOT_FOUND');
  assertProposalScope(user, {
    state_code: row.prop_state_code,
    district_name: row.prop_district_name,
    proposing_agency: row.proposing_agency
  });
  const records = await repo.getLandRecordHistory(parcelId);
  return {
    parcel: formatParcel(row),
    landRecords: records
  };
}

async function createParcel(user, body, requestId) {
  const proposalId = assertUuid(body.proposalId, 'proposalId');
  const parcelCode = requireString(body, 'parcelCode', { min: 1, max: 40, label: 'Parcel Code' });
  const khasraNumber = requireString(body, 'khasraNumber', { min: 1, max: 60, label: 'Khasra Number' });
  const villageName = requireString(body, 'villageName', { min: 2, max: 120, label: 'Village Name' });
  const talukaName = requireString(body, 'talukaName', { min: 2, max: 120, label: 'Taluka Name' });
  const landType = optionalString(body, 'landType', { max: 40 }) || 'AGRICULTURAL_PRIVATE';
  const recordedAreaSqm = parseRequiredPositiveAreaSqm(body.recordedAreaSqm, 'recordedAreaSqm');
  const svgPathId = optionalString(body, 'svgPathId', { max: 40 });

  let geomMeta = null;
  if (body.geojsonGeom !== undefined && body.geojsonGeom !== null) {
    try {
      geomMeta = validateGeoJsonGeometry(body.geojsonGeom, body.bbox || null);
    } catch (err) {
      throw new AppError(`Invalid GeoJSON geometry: ${err.message}`, 400, 'INVALID_GEOJSON');
    }
  }

  return withTransaction(async (client) => {
    const proposal = await proposalRepo.getProposalById(proposalId, client);
    if (!proposal) throw new AppError('Proposal not found', 404, 'PROPOSAL_NOT_FOUND');
    assertProposalScope(user, proposal);

    const res = await client.query(
      `INSERT INTO land_parcels (
         parcel_code, proposal_id, khasra_number, village_name, taluka_name,
         district_name, state_code, land_type, recorded_area_sqm,
         calculated_geom_area_sqm, area_calculation_method, geojson_geom, bbox,
         svg_path_id, acquisition_status, badge_class, possession_status,
         spatial_storage_note, is_demo
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'NOT_TAKEN','GEOJSON_JSONB_FALLBACK_NOT_POSTGIS',FALSE)
       RETURNING *`,
      [
        parcelCode,
        proposalId,
        khasraNumber,
        villageName,
        talukaName,
        proposal.district_name,
        proposal.state_code,
        landType,
        recordedAreaSqm,
        geomMeta ? geomMeta.calculatedAreaSqm : null,
        geomMeta ? geomMeta.areaCalculationMethod : null,
        geomMeta ? JSON.stringify(geomMeta.geometry) : null,
        geomMeta ? JSON.stringify(geomMeta.bbox) : null,
        svgPathId,
        optionalString(body, 'acquisitionStatus', { max: 60 }) || 'Pending Survey & Hearing',
        requireEnum(body.badgeClass || 'badge-saffron', ['badge-green', 'badge-blue', 'badge-saffron', 'badge-rejected'], 'badgeClass')
      ]
    );
    const created = res.rows[0];
    await logAuditEvent(client, {
      actor: user,
      action: 'PARCEL_CREATED',
      entityType: 'PARCEL',
      entityId: created.id,
      requestId,
      outcome: 'SUCCESS',
      afterSnapshot: {
        parcelCode,
        proposalId,
        recordedAreaSqm,
        calculatedGeomAreaSqm: geomMeta ? geomMeta.calculatedAreaSqm : null
      }
    });
    return formatParcel(created);
  });
}

async function updateParcelGeometry(user, parcelId, body, requestId) {
  let geomMeta;
  try {
    geomMeta = validateGeoJsonGeometry(body.geojsonGeom, body.bbox || null);
  } catch (err) {
    throw new AppError(`Invalid GeoJSON geometry: ${err.message}`, 400, 'INVALID_GEOJSON');
  }

  return withTransaction(async (client) => {
    const existingRes = await client.query(
      `SELECT lp.*, p.proposing_agency
       FROM land_parcels lp
       JOIN acquisition_proposals p ON p.id = lp.proposal_id
       WHERE lp.id = $1 FOR UPDATE`,
      [parcelId]
    );
    if (existingRes.rows.length === 0) throw new AppError('Parcel not found', 404, 'PARCEL_NOT_FOUND');
    const existing = existingRes.rows[0];
    assertProposalScope(user, existing);

    const upd = await client.query(
      `UPDATE land_parcels
       SET geojson_geom = $1,
           bbox = $2,
           calculated_geom_area_sqm = $3,
           area_calculation_method = $4,
           spatial_storage_note = 'GEOJSON_JSONB_FALLBACK_NOT_POSTGIS',
           version = version + 1
       WHERE id = $5
       RETURNING *`,
      [
        JSON.stringify(geomMeta.geometry),
        JSON.stringify(geomMeta.bbox),
        geomMeta.calculatedAreaSqm,
        geomMeta.areaCalculationMethod,
        parcelId
      ]
    );

    await logAuditEvent(client, {
      actor: user,
      action: 'PARCEL_GEOMETRY_UPDATED',
      entityType: 'PARCEL',
      entityId: parcelId,
      requestId,
      outcome: 'SUCCESS',
      afterSnapshot: {
        calculatedGeomAreaSqm: geomMeta.calculatedAreaSqm,
        recordedAreaSqmPreserved: existing.recorded_area_sqm,
        vertexCount: geomMeta.vertexCount
      }
    });
    return formatParcel(upd.rows[0]);
  });
}

/**
 * Creates a new immutable version of a parcel's land record (RoR) with ownership shares summing to 100.0000%.
 * Never overwrites historical versions.
 */
async function createLandRecordVersion(user, parcelId, body, requestId) {
  const rorReference = requireString(body, 'rorReference', { min: 2, max: 120, label: 'RoR Reference' });
  const khataNumber = optionalString(body, 'khataNumber', { max: 80 });
  const landClassification = requireString(body, 'landClassification', { min: 2, max: 80, label: 'Land Classification' });
  const recordedAreaSqm = parseRequiredPositiveAreaSqm(body.recordedAreaSqm, 'recordedAreaSqm');
  const encumbranceNote = optionalString(body, 'encumbranceNote', { max: 1000 });
  const verificationSource = requireString(body, 'verificationSource', { min: 2, max: 150, label: 'Verification Source' });
  const notes = optionalString(body, 'notes', { max: 1000 });
  const normalizedShares = validateAndSumOwnershipShares(body.ownershipShares);

  return withTransaction(async (client) => {
    const parcelRes = await client.query(
      `SELECT lp.*, p.proposing_agency
       FROM land_parcels lp
       JOIN acquisition_proposals p ON p.id = lp.proposal_id
       WHERE lp.id = $1 FOR UPDATE`,
      [parcelId]
    );
    if (parcelRes.rows.length === 0) throw new AppError('Parcel not found', 404, 'PARCEL_NOT_FOUND');
    const parcel = parcelRes.rows[0];
    assertProposalScope(user, parcel);

    const prevRes = await client.query(
      'SELECT id, version_no FROM land_records WHERE parcel_id = $1 AND is_current = TRUE FOR UPDATE',
      [parcelId]
    );
    let nextVersion = 1;
    if (prevRes.rows.length > 0) {
      const maxRes = await client.query(
        'SELECT COALESCE(MAX(version_no), 0)::int AS max_ver FROM land_records WHERE parcel_id = $1',
        [parcelId]
      );
      nextVersion = maxRes.rows[0].max_ver + 1;
      await client.query(
        'UPDATE land_records SET is_current = FALSE, superseded_at = NOW() WHERE id = $1',
        [prevRes.rows[0].id]
      );
    }

    const insRes = await client.query(
      `INSERT INTO land_records (
         parcel_id, version_no, is_current, ror_reference, khata_number,
         land_classification, recorded_area_sqm, encumbrance_note,
         verification_source, verification_status, created_by, notes, is_demo
       )
       VALUES ($1,$2,TRUE,$3,$4,$5,$6,$7,$8,'UNVERIFIED',$9,$10,FALSE)
       RETURNING *`,
      [
        parcelId,
        nextVersion,
        rorReference,
        khataNumber,
        landClassification,
        recordedAreaSqm,
        encumbranceNote,
        verificationSource,
        user.id,
        notes
      ]
    );
    const createdRecord = insRes.rows[0];

    const insertedShares = [];
    for (const sh of normalizedShares) {
      let ownerId = sh.ownerId;
      if (!ownerId) {
        const ownerCode = `OWN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        const oRes = await client.query(
          `INSERT INTO land_owners (owner_code, full_name, owner_type, is_demo)
           VALUES ($1, $2, $3, FALSE)
           RETURNING id`,
          [ownerCode, sh.ownerName, sh.ownerType]
        );
        ownerId = oRes.rows[0].id;
      }
      await client.query(
        `INSERT INTO parcel_ownership_shares (land_record_id, owner_id, share_percent, ownership_note)
         VALUES ($1, $2, $3, $4)`,
        [createdRecord.id, ownerId, sh.sharePercent, sh.ownershipNote]
      );
      insertedShares.push({ ownerId, sharePercent: sh.sharePercent });
    }

    await logAuditEvent(client, {
      actor: user,
      action: 'LAND_RECORD_VERSION_CREATED',
      entityType: 'LAND_RECORD',
      entityId: createdRecord.id,
      requestId,
      outcome: 'SUCCESS',
      afterSnapshot: {
        parcelId,
        versionNo: nextVersion,
        rorReference,
        recordedAreaSqm,
        sharesCount: insertedShares.length
      }
    });

    return {
      recordId: createdRecord.id,
      parcelId,
      versionNo: nextVersion,
      rorReference,
      verificationStatus: createdRecord.verification_status,
      ownershipShares: insertedShares
    };
  });
}

async function verifyLandRecord(user, recordId, body, requestId) {
  const status = requireEnum(body.verificationStatus, ['VERIFIED', 'DISCREPANCY_FOUND'], 'verificationStatus');
  const notes = optionalString(body, 'notes', { max: 1000 });

  return withTransaction(async (client) => {
    const recRes = await client.query(
      `SELECT lr.*, lp.state_code, lp.district_name, p.proposing_agency
       FROM land_records lr
       JOIN land_parcels lp ON lp.id = lr.parcel_id
       JOIN acquisition_proposals p ON p.id = lp.proposal_id
       WHERE lr.id = $1 FOR UPDATE`,
      [recordId]
    );
    if (recRes.rows.length === 0) throw new AppError('Land record not found', 404, 'LAND_RECORD_NOT_FOUND');
    const rec = recRes.rows[0];
    assertProposalScope(user, rec);

    if (!rec.is_current) {
      throw new AppError('Only the current land record version can be verified', 409, 'RECORD_SUPERSEDED');
    }
    if (rec.created_by && rec.created_by === user.id) {
      throw new AppError('Maker-checker violation: you cannot verify a land record version you created', 403, 'SELF_VERIFICATION_DENIED');
    }

    // Re-check ownership shares sum exactly to 100.0000%
    const shareSumRes = await client.query(
      'SELECT COALESCE(SUM(share_percent), 0)::text AS total FROM parcel_ownership_shares WHERE land_record_id = $1',
      [recordId]
    );
    const totalPct = shareSumRes.rows[0].total;
    if (totalPct !== '100.0000') {
      throw new AppError(
        `Cannot verify land record: ownership shares total ${totalPct}%, expected 100.0000%`,
        409,
        'OWNERSHIP_SHARE_SUM_INVALID'
      );
    }

    const updRes = await client.query(
      `UPDATE land_records
       SET verification_status = $1, verified_by = $2, verified_at = NOW(), notes = COALESCE($3, notes)
       WHERE id = $4
       RETURNING *`,
      [status, user.id, notes, recordId]
    );

    await logAuditEvent(client, {
      actor: user,
      action: 'LAND_RECORD_VERIFIED',
      entityType: 'LAND_RECORD',
      entityId: recordId,
      requestId,
      outcome: 'SUCCESS',
      beforeSnapshot: { verificationStatus: rec.verification_status },
      afterSnapshot: { verificationStatus: status, totalOwnershipPct: totalPct }
    });
    return updRes.rows[0];
  });
}

async function listOwners(search) {
  const rows = await repo.listOwners(search);
  return rows.map((o) => ({
    id: o.id,
    ownerCode: o.owner_code,
    fullName: o.full_name,
    ownerType: o.owner_type,
    contactMasked: o.contact_masked,
    isDemo: o.is_demo
  }));
}

async function checkParcelCodeExists(code) {
  const res = await query('SELECT id FROM land_parcels WHERE parcel_code = $1', [code]);
  return res.rows.length > 0;
}

module.exports = {
  validateAndSumOwnershipShares,
  listParcels,
  getParcelGeoJsonCollection,
  getParcelDetail,
  createParcel,
  updateParcelGeometry,
  createLandRecordVersion,
  verifyLandRecord,
  listOwners,
  checkParcelCodeExists
};
