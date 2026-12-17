const repo = require('../repositories/publicRefRepository');
const AppError = require('../utils/AppError');
const { requireEnum } = require('../utils/validation');

const ALLOWED_ORIGINS = ['PUBLIC_OFFICIAL_SOURCE', 'SECONDARY_PRESS_SOURCE', 'SECONDARY_REFERENCE_WIKIPEDIA'];
const ALLOWED_VERIFICATIONS = ['VERIFIED', 'PARTIALLY_VERIFIED', 'CONFLICTING', 'UNVERIFIED'];
const NOT_PUBLISHED = 'Not Published in Public Sources';

function decimalToMicroBigInt(val) {
  const s = String(val).trim();
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(s);
  if (!match) return 0n;
  const sign = match[1] === '-' ? -1n : 1n;
  const intPart = BigInt(match[2]);
  const fracStr = (match[3] || '').padEnd(5, '0').slice(0, 5);
  return sign * (intPart * 100000n + BigInt(fracStr));
}

function formatMicroAcres(microBigInt, minDecimals = 3) {
  const neg = microBigInt < 0n;
  const abs = neg ? -microBigInt : microBigInt;
  const intPart = abs / 100000n;
  let frac = (abs % 100000n).toString().padStart(5, '0');
  while (frac.length > minDecimals && frac.endsWith('0')) {
    frac = frac.slice(0, -1);
  }
  return `${neg ? '-' : ''}${intPart}.${frac}`;
}

function pickProvenance(row) {
  return {
    dataOrigin: row.data_origin,
    sourceUrl: row.source_url,
    issuingAuthority: row.issuing_authority,
    sourceDocument: row.source_document,
    publishedAt: row.published_at || null,
    retrievedAt: row.retrieved_at,
    sourcePageOrReference: row.source_page_or_reference,
    verificationStatus: row.verification_status
  };
}

function formatProject(row) {
  const hasIndicativeCoords = row.indicative_lat !== null && row.indicative_lon !== null;
  return {
    id: row.id,
    externalRefKey: row.external_ref_key,
    recordCategory: row.record_category,
    isDemo: false,
    officialProjectName: row.official_project_name,
    alternateOfficialNames: row.alternate_official_names || [],
    sector: row.sector,
    state: row.state,
    district: row.district,
    tehsilCircleBlock: row.tehsil_circle_block,
    ruralUrban: row.rural_urban,
    requiringBody: row.requiring_body,
    acquiringAuthority: row.acquiring_authority,
    legislationApplicable: row.legislation_applicable,
    currentVerifiedStage: row.current_verified_stage,
    landExtent: {
      originalValue: row.land_extent_original_value,
      originalUnit: row.land_extent_original_unit,
      acres: row.land_extent_acres,
      hectares: row.land_extent_hectares,
      scopeFlag: row.extent_scope_flag,
      corridorLengthNotes: row.corridor_length_notes
    },
    counts: {
      totalPlotsAcquired: row.total_plots_acquired,
      directPlotOwnerCount: row.direct_plot_owner_count,
      confirmedPafCount: row.confirmed_paf_count, // Always NULL unless primary source confirms families
      pafCountNote: row.paf_count_note,
      pdfCountEstimated: row.pdf_count_estimated,
      pdfCountRangeNote: row.pdf_count_range_note
    },
    statutoryFinancials: {
      awardDeclaredFlag: row.award_declared_flag,
      compensationAssessedInr: row.compensation_assessed_inr,
      compensationDisbursedInr: row.compensation_disbursed_inr,
      possessionStatus: row.possession_status,
      displayNote: NOT_PUBLISHED
    },
    indicativeLocation: {
      lat: row.indicative_lat,
      lon: row.indicative_lon,
      originalCoordinatesText: row.original_coordinates_text || null,
      spatialPrecision: row.spatial_precision,
      coordinateOrigin: row.coordinate_origin,
      coordinateSourceUrl: row.coordinate_source_url,
      coordinateVerificationStatus: row.coordinate_verification_status,
      isAuthoritativeCadastral: false,
      warning: hasIndicativeCoords
        ? 'Indicative secondary Block HQ reference only (Wikipedia) — NOT mine coordinates, project centroid, or cadastral boundary.'
        : 'Coordinates not published in verified sources — unmapped.'
    },
    discrepancyFlags: row.discrepancy_flags || [],
    secondaryContextNote: row.secondary_context_note || null,
    rcdEngineeringRefNote: row.rcd_engineering_ref_note || null,
    eventCount: row.event_count !== undefined ? row.event_count : undefined,
    secondaryEventCount: row.secondary_event_count !== undefined ? row.secondary_event_count : undefined,
    parcelGroupCount: row.parcel_group_count !== undefined ? row.parcel_group_count : undefined,
    rrSummaryCount: row.rr_summary_count !== undefined ? row.rr_summary_count : undefined,
    provenance: pickProvenance(row)
  };
}

function formatEvent(row) {
  return {
    id: row.id,
    eventKey: row.event_key,
    projectRefKey: row.project_ref_key,
    recordCategory: row.record_category,
    stageCode: row.stage_code,
    subScope: row.sub_scope,
    letterRefNo: row.letter_ref_no,
    notificationDate: row.notification_date,
    publishedAt: row.published_at,
    eventDate: row.event_date,
    noticeEndDate: row.notice_end_date,
    summary: row.summary,
    isSecondarySource: row.data_origin !== 'PUBLIC_OFFICIAL_SOURCE',
    provenance: pickProvenance(row)
  };
}

function formatParcelGroup(row) {
  return {
    id: row.id,
    parcelGroupKey: row.parcel_group_key,
    projectRefKey: row.project_ref_key,
    recordCategory: row.record_category,
    unitType: row.unit_type,
    parentBody: row.parent_body,
    unitName: row.unit_name,
    portalUnitName: row.portal_unit_name,
    revenueIdentifier: row.revenue_identifier,
    landCategory: row.land_category,
    plotCount: row.plot_count,
    extentOriginalValue: row.extent_original_value,
    extentOriginalUnit: row.extent_original_unit,
    extentAcres: row.extent_acres,
    extentHectares: row.extent_hectares,
    sec11Sec19ListedOnPortal: row.sec11_sec19_listed_on_portal,
    isPartialSubsetMember: row.is_partial_subset_member,
    notes: row.notes,
    provenance: pickProvenance(row)
  };
}

function formatRrSummary(row) {
  return {
    id: row.id,
    rrSummaryKey: row.rr_summary_key,
    projectRefKey: row.project_ref_key,
    recordCategory: row.record_category,
    directPlotOwnerCount: row.direct_plot_owner_count,
    confirmedPafCount: row.confirmed_paf_count,
    indirectAffectedHouseholdsApprox: row.indirect_affected_households_approx,
    displacedFamiliesEstimated: row.displaced_families_estimated,
    affectedHousesDescription: row.affected_houses_description,
    keyMitigations: row.key_mitigations || [],
    isSecondarySource: row.data_origin !== 'PUBLIC_OFFICIAL_SOURCE',
    provenance: pickProvenance(row)
  };
}

async function getSummary() {
  const [manifest, projectsRaw, breakdown] = await Promise.all([
    repo.getLatestImportManifest(),
    repo.listProjects(),
    repo.getOriginBreakdown()
  ]);

  const projects = projectsRaw.map(formatProject);
  const totalDiscrepancies = projects.reduce((sum, p) => sum + p.discrepancyFlags.length, 0);

  return {
    recordCategory: 'REFERENCE_PUBLIC',
    strictlySeparateFromDemo: true,
    notPublishedLabel: NOT_PUBLISHED,
    disclaimers: [
      'Public reference research data only — NOT live DILRMP, LACRRIS, BhoomiRashi, NGDRS, or State revenue integrations.',
      'Strictly isolated from DEMO_FICTITIOUS records; totals are NEVER combined with demo KPIs.',
      'Zero personal landowner PII included. No statutory compensation or lapse countdowns computed.'
    ],
    manifest: manifest
      ? {
          packageName: manifest.package_name,
          schemaVersion: manifest.schema_version,
          sourceSha256: manifest.source_sha256,
          projectsCount: manifest.projects_count,
          eventsCount: manifest.events_count,
          parcelGroupsCount: manifest.parcel_groups_count,
          rrSummariesCount: manifest.rr_summaries_count,
          retrievedAt: manifest.retrieved_at,
          importedAt: manifest.imported_at,
          lastCheckedAt: manifest.last_checked_at
        }
      : null,
    originBreakdown: breakdown,
    totalDiscrepancies,
    projects: projects.map((p) => ({
      externalRefKey: p.externalRefKey,
      officialProjectName: p.officialProjectName,
      state: p.state,
      district: p.district,
      landExtent: p.landExtent,
      totalPlotsAcquired: p.counts.totalPlotsAcquired,
      directPlotOwnerCount: p.counts.directPlotOwnerCount,
      confirmedPafCount: p.counts.confirmedPafCount,
      verificationStatus: p.provenance.verificationStatus,
      dataOrigin: p.provenance.dataOrigin,
      discrepancyCount: p.discrepancyFlags.length,
      hasIndicativeCoords: p.indicativeLocation.lat !== null && p.indicativeLocation.lon !== null
    }))
  };
}

async function listProjects(queryParams = {}) {
  const verificationStatus = queryParams.verificationStatus
    ? requireEnum(queryParams.verificationStatus, ALLOWED_VERIFICATIONS, 'verificationStatus')
    : null;
  const rows = await repo.listProjects({
    state: queryParams.state ? String(queryParams.state).trim() : null,
    search: queryParams.search ? String(queryParams.search).trim() : null,
    verificationStatus
  });
  return rows.map(formatProject);
}

async function getProjectDetail(refKey) {
  const row = await repo.getProjectByRefKey(String(refKey || '').trim());
  if (!row) {
    throw new AppError('Public reference project not found', 404, 'PUBLIC_REF_NOT_FOUND');
  }
  const [eventsRaw, parcelGroupsRaw, rrRaw] = await Promise.all([
    repo.listEvents({ projectRefKey: row.external_ref_key }),
    repo.listParcelGroups({ projectRefKey: row.external_ref_key }),
    repo.listRrSummaries({ projectRefKey: row.external_ref_key })
  ]);

  const events = eventsRaw.map(formatEvent);
  const rrSummaries = rrRaw.map(formatRrSummary);
  const parcelGroups = parcelGroupsRaw.map(formatParcelGroup);

  const officialEvents = events.filter((e) => !e.isSecondarySource);
  const secondaryEvents = events.filter((e) => e.isSecondarySource);
  const officialRrSummaries = rrSummaries.filter((r) => !r.isSecondarySource);
  const secondaryRrSummaries = rrSummaries.filter((r) => r.isSecondarySource);

  const quantifiedRows = parcelGroups.filter((g) => g.extentAcres !== null);
  const microAcresSum = quantifiedRows.reduce((s, g) => s + decimalToMicroBigInt(g.extentAcres), 0n);
  const plotSum = parcelGroups.reduce((s, g) => s + (g.plotCount !== null ? Number(g.plotCount) : 0), 0);
  const hasAnyPlotCount = parcelGroups.some((g) => g.plotCount !== null);

  return {
    project: formatProject(row),
    officialRecords: {
      events: officialEvents,
      parcelGroups,
      rrSummaries: officialRrSummaries
    },
    secondaryRecords: {
      events: secondaryEvents,
      rrSummaries: secondaryRrSummaries,
      indicativeLocation: formatProject(row).indicativeLocation.lat !== null
        ? formatProject(row).indicativeLocation
        : null
    },
    aggregateChecks: {
      parcelGroupRowCount: parcelGroups.length,
      quantifiedRowCount: quantifiedRows.length,
      quantifiedAcresSum: quantifiedRows.length > 0 ? formatMicroAcres(microAcresSum, 3) : null,
      totalPlotsSum: hasAnyPlotCount ? plotSum : null,
      note:
        row.external_ref_key === 'REF-BR-PTN-METRO-2023'
          ? 'Partial sum strictly across 3 quantified station sub-parcels; ambiguous 0.645-acre entry excluded.'
          : row.external_ref_key === 'REF-JH-HZB-GONDALPURA-2022'
            ? '219.80 ha covers Forest Land (Gondalpura PF & Hahe PF) only. Private raiyat extent not published.'
            : '13 detailed SIA Mauza rows total 47.280 acres / 329 plots (GP summary prose shows 47.17 acres; -0.110-acre variance).'
    }
  };
}

async function listEvents(queryParams = {}) {
  const dataOrigin = queryParams.dataOrigin
    ? requireEnum(queryParams.dataOrigin, ALLOWED_ORIGINS, 'dataOrigin')
    : null;
  const rows = await repo.listEvents({
    projectRefKey: queryParams.projectRefKey ? String(queryParams.projectRefKey).trim() : null,
    dataOrigin
  });
  return rows.map(formatEvent);
}

async function listParcelGroups(queryParams = {}) {
  const rows = await repo.listParcelGroups({
    projectRefKey: queryParams.projectRefKey ? String(queryParams.projectRefKey).trim() : null
  });
  return rows.map(formatParcelGroup);
}

async function listRrSummaries(queryParams = {}) {
  const dataOrigin = queryParams.dataOrigin
    ? requireEnum(queryParams.dataOrigin, ALLOWED_ORIGINS, 'dataOrigin')
    : null;
  const rows = await repo.listRrSummaries({
    projectRefKey: queryParams.projectRefKey ? String(queryParams.projectRefKey).trim() : null,
    dataOrigin
  });
  return rows.map(formatRrSummary);
}

module.exports = {
  NOT_PUBLISHED,
  getSummary,
  listProjects,
  getProjectDetail,
  listEvents,
  listParcelGroups,
  listRrSummaries
};
