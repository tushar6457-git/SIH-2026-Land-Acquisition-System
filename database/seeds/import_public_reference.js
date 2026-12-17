/**
 * NLAMS Phase 3 — Idempotent Public Reference Data Importer.
 *
 * Canonical source: database/seeds/public_reference/nlams_public_reference_seed.json
 * (Never imports the companion CSV files as duplicate rows.)
 *
 * Safety guardrails:
 * - Strictly separate public_ref_* tables; NEVER touches DEMO_FICTITIOUS records.
 * - Single transaction with deterministic UPSERTs keyed by external_ref_key,
 *   event_key, parcel_group_key, and rr_summary_key.
 * - Import manifest check skips re-inserting duplicate manifest/audit rows when
 *   the identical JSON package SHA-256 has already been imported.
 * - Enforces Pakur, Gondalpura, and Patna data guardrails and rejects PII keys.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

// Load backend/.env via existing backend config module
require('../../backend/src/config/env');

const { withTransaction, closePool } = require('../../backend/src/db/pool');
const { logAuditEvent } = require('../../backend/src/services/auditService');

const DEFAULT_SEED_PATH = path.resolve(
  __dirname,
  'public_reference/nlams_public_reference_seed.json'
);

const FORBIDDEN_PII_KEYS = new Set([
  'aadhaar', 'aadhar', 'mobile', 'phone', 'bank_account', 'ifsc', 'owner_name', 'landowner_name', 'email', 'pan'
]);

function scanForPiiKeys(obj, trail = '') {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => scanForPiiKeys(item, `${trail}[${idx}]`));
    return;
  }
  for (const [k, v] of Object.entries(obj)) {
    const lk = k.toLowerCase();
    if (FORBIDDEN_PII_KEYS.has(lk)) {
      throw new Error(`Forbidden PII field "${k}" detected at ${trail}.${k}`);
    }
    scanForPiiKeys(v, `${trail}.${k}`);
  }
}

function deriveExtentScopeFlag(project) {
  if (project.external_ref_key === 'REF-JH-PKR-BYPASS-2017') return 'DETAILED_SIA_TOTAL';
  if (project.external_ref_key === 'REF-JH-HZB-GONDALPURA-2022') return 'FOREST_LAND_ONLY';
  if (project.external_ref_key === 'REF-BR-PTN-METRO-2023') return 'PARTIAL_THREE_STATION_SUBSET';
  return 'UNSPECIFIED';
}

function validateSeedGuardrails(pkg) {
  scanForPiiKeys(pkg, 'root');
  if (!pkg.package_metadata || !Array.isArray(pkg.projects) || !Array.isArray(pkg.statutory_events) ||
      !Array.isArray(pkg.jurisdiction_land_parcels) || !Array.isArray(pkg.rr_impact_summaries)) {
    throw new Error('Invalid public reference JSON seed structure');
  }

  // Exact pack cardinalities
  if (pkg.projects.length !== 3 || pkg.statutory_events.length !== 19 ||
      pkg.jurisdiction_land_parcels.length !== 20 || pkg.rr_impact_summaries.length !== 2) {
    throw new Error(
      `Unexpected seed counts: projects=${pkg.projects.length}, events=${pkg.statutory_events.length}, ` +
      `parcelGroups=${pkg.jurisdiction_land_parcels.length}, rrSummaries=${pkg.rr_impact_summaries.length}`
    );
  }

  // Guardrail: Pakur 13 detailed rows must sum to 47.280 acres and 329 plots (using integer milli-acres)
  const pakurRows = pkg.jurisdiction_land_parcels.filter(
    (r) => r.project_ref_key === 'REF-JH-PKR-BYPASS-2017'
  );
  if (pakurRows.length !== 13) {
    throw new Error(`Expected 13 Pakur detailed Mauza rows, got ${pakurRows.length}`);
  }
  const pakurMilliAcres = pakurRows.reduce((sum, r) => sum + Math.round(Number(r.extent_acres) * 1000), 0);
  const pakurPlots = pakurRows.reduce((sum, r) => sum + Number(r.plot_count), 0);
  if (pakurMilliAcres !== 47280 || pakurPlots !== 329) {
    throw new Error(`Pakur guardrail mismatch: acres=${pakurMilliAcres / 1000}, plots=${pakurPlots}`);
  }

  // Guardrail: Gondalpura forest-only extent preserved
  const gondProject = pkg.projects.find((p) => p.external_ref_key === 'REF-JH-HZB-GONDALPURA-2022');
  if (!gondProject || gondProject.land_extent_original_unit !== 'hectare_forest_only' || Number(gondProject.land_extent_hectares) !== 219.8) {
    throw new Error('Gondalpura forest-only guardrail failed');
  }

  // Guardrail: Patna Metro partial 3-station subset (excludes 0.645-acre truncated entry)
  const patnaQuant = pkg.jurisdiction_land_parcels.filter(
    (r) => r.project_ref_key === 'REF-BR-PTN-METRO-2023' && r.extent_acres !== null
  );
  if (patnaQuant.length !== 3) {
    throw new Error(`Expected 3 quantified Patna station rows, got ${patnaQuant.length}`);
  }
  const patnaMicroAcres = patnaQuant.reduce((sum, r) => sum + Math.round(Number(r.extent_acres) * 100000), 0);
  if (patnaMicroAcres !== 59579) {
    throw new Error(`Patna partial subset guardrail failed: ${patnaMicroAcres / 100000}`);
  }

  // Guardrail: No award/compensation/payment/authoritative cadastral fabrications
  for (const p of pkg.projects) {
    if (p.award_declared_flag !== null || p.compensation_assessed_inr !== null || p.compensation_disbursed_inr !== null) {
      throw new Error(`Project ${p.external_ref_key} unexpectedly contains award/compensation values`);
    }
    if (p.indicative_centroid && p.indicative_centroid.is_authoritative_cadastral !== false) {
      throw new Error(`Project ${p.external_ref_key} must never be marked authoritative cadastral`);
    }
  }
}

async function importPublicReference({
  seedPath = DEFAULT_SEED_PATH,
  logger = console.log,
  closeWhenDone = false
} = {}) {
  const rawContent = fs.readFileSync(seedPath, 'utf8');
  const sourceSha256 = crypto.createHash('sha256').update(rawContent, 'utf8').digest('hex');
  const pkg = JSON.parse(rawContent);
  validateSeedGuardrails(pkg);

  const meta = pkg.package_metadata;

  try {
    const result = await withTransaction(async (client) => {
      // Check import manifest ledger so repeated runs do NOT create duplicate manifest or audit rows
      const existingManifest = await client.query(
        `SELECT id, package_name, schema_version, source_sha256, projects_count,
                events_count, parcel_groups_count, rr_summaries_count, imported_at
         FROM public_ref_imports
         WHERE package_name = $1 AND source_sha256 = $2`,
        [meta.package_name, sourceSha256]
      );

      if (existingManifest.rows.length > 0) {
        await client.query(
          'UPDATE public_ref_imports SET last_checked_at = NOW() WHERE id = $1',
          [existingManifest.rows[0].id]
        );
        logger(`[seed:public-ref] SKIP (already imported identical SHA-256 ${sourceSha256.slice(0, 12)}…)`);
        return {
          alreadyImported: true,
          sourceSha256,
          projects: existingManifest.rows[0].projects_count,
          events: existingManifest.rows[0].events_count,
          parcelGroups: existingManifest.rows[0].parcel_groups_count,
          rrSummaries: existingManifest.rows[0].rr_summaries_count
        };
      }

      // 1. Projects (keyed by external_ref_key)
      const projectIdByKey = new Map();
      for (const p of pkg.projects) {
        const centroid = p.indicative_centroid || {};
        const rcdNote =
          p.external_ref_key === 'REF-JH-PKR-BYPASS-2017'
            ? 'RCD engineering figure 3685.06 (Mar 2024 variant 3685.055) has NO verified monetary unit and represents road construction execution — NOT land-acquisition compensation.'
            : null;
        // Semantically keep plot-owner count separate from confirmed PAF/family count (always NULL unless primary source confirms families)
        const directPlotOwnerCount = p.external_ref_key === 'REF-JH-PKR-BYPASS-2017' ? 329 : null;
        const confirmedPafCount = null;

        const up = await client.query(
          `INSERT INTO public_ref_projects (
             external_ref_key, record_category, is_demo, official_project_name,
             alternate_official_names, sector, state, district, tehsil_circle_block,
             rural_urban, requiring_body, acquiring_authority, legislation_applicable,
             current_verified_stage, land_extent_original_value, land_extent_original_unit,
             land_extent_acres, land_extent_hectares, extent_scope_flag, corridor_length_notes,
             total_plots_acquired, direct_plot_owner_count, confirmed_paf_count, paf_count_note,
             pdf_count_estimated, pdf_count_range_note, award_declared_flag,
             compensation_assessed_inr, compensation_disbursed_inr, possession_status,
             indicative_lat, indicative_lon, original_coordinates_text, spatial_precision,
             coordinate_origin, coordinate_source_url, coordinate_verification_status,
             is_authoritative_cadastral, discrepancy_flags, secondary_context_note,
             rcd_engineering_ref_note, data_origin, source_url, issuing_authority,
             source_document, published_at, retrieved_at, source_page_or_reference,
             verification_status
           )
           VALUES (
             $1,'REFERENCE_PUBLIC',FALSE,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,
             $13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,NULL,NULL,NULL,$25,
             $26,$27,$28,$29,$30,$31,$32,FALSE,$33,$34,$35,$36,$37,$38,$39,$40,$41,$42,$43
           )
           ON CONFLICT (external_ref_key) DO UPDATE SET
             official_project_name = EXCLUDED.official_project_name,
             alternate_official_names = EXCLUDED.alternate_official_names,
             sector = EXCLUDED.sector,
             state = EXCLUDED.state,
             district = EXCLUDED.district,
             tehsil_circle_block = EXCLUDED.tehsil_circle_block,
             rural_urban = EXCLUDED.rural_urban,
             requiring_body = EXCLUDED.requiring_body,
             acquiring_authority = EXCLUDED.acquiring_authority,
             legislation_applicable = EXCLUDED.legislation_applicable,
             current_verified_stage = EXCLUDED.current_verified_stage,
             land_extent_original_value = EXCLUDED.land_extent_original_value,
             land_extent_original_unit = EXCLUDED.land_extent_original_unit,
             land_extent_acres = EXCLUDED.land_extent_acres,
             land_extent_hectares = EXCLUDED.land_extent_hectares,
             extent_scope_flag = EXCLUDED.extent_scope_flag,
             corridor_length_notes = EXCLUDED.corridor_length_notes,
             total_plots_acquired = EXCLUDED.total_plots_acquired,
             direct_plot_owner_count = EXCLUDED.direct_plot_owner_count,
             confirmed_paf_count = EXCLUDED.confirmed_paf_count,
             paf_count_note = EXCLUDED.paf_count_note,
             pdf_count_estimated = EXCLUDED.pdf_count_estimated,
             pdf_count_range_note = EXCLUDED.pdf_count_range_note,
             award_declared_flag = NULL,
             compensation_assessed_inr = NULL,
             compensation_disbursed_inr = NULL,
             possession_status = EXCLUDED.possession_status,
             indicative_lat = EXCLUDED.indicative_lat,
             indicative_lon = EXCLUDED.indicative_lon,
             original_coordinates_text = EXCLUDED.original_coordinates_text,
             spatial_precision = EXCLUDED.spatial_precision,
             coordinate_origin = EXCLUDED.coordinate_origin,
             coordinate_source_url = EXCLUDED.coordinate_source_url,
             coordinate_verification_status = EXCLUDED.coordinate_verification_status,
             is_authoritative_cadastral = FALSE,
             discrepancy_flags = EXCLUDED.discrepancy_flags,
             secondary_context_note = EXCLUDED.secondary_context_note,
             rcd_engineering_ref_note = EXCLUDED.rcd_engineering_ref_note,
             data_origin = EXCLUDED.data_origin,
             source_url = EXCLUDED.source_url,
             issuing_authority = EXCLUDED.issuing_authority,
             source_document = EXCLUDED.source_document,
             published_at = EXCLUDED.published_at,
             retrieved_at = EXCLUDED.retrieved_at,
             source_page_or_reference = EXCLUDED.source_page_or_reference,
             verification_status = EXCLUDED.verification_status
           RETURNING id`,
          [
            p.external_ref_key,
            p.official_project_name,
            JSON.stringify(p.alternate_official_names || []),
            p.sector || null,
            p.state,
            p.district,
            p.tehsil_circle_block || null,
            p.rural_urban || null,
            p.requiring_body || null,
            p.acquiring_authority || null,
            p.legislation_applicable || null,
            p.current_verified_stage || null,
            p.land_extent_original_value !== null && p.land_extent_original_value !== undefined ? String(p.land_extent_original_value) : null,
            p.land_extent_original_unit || null,
            p.land_extent_acres !== null && p.land_extent_acres !== undefined ? String(p.land_extent_acres) : null,
            p.land_extent_hectares !== null && p.land_extent_hectares !== undefined ? String(p.land_extent_hectares) : null,
            deriveExtentScopeFlag(p),
            p.corridor_length_notes || null,
            p.total_plots_acquired ?? null,
            directPlotOwnerCount,
            confirmedPafCount,
            p.paf_count_note || null,
            p.pdf_count_estimated ?? null,
            p.pdf_count_range_note || null,
            p.possession_status || 'NOT_PUBLISHED',
            centroid.lat !== null && centroid.lat !== undefined ? String(centroid.lat) : null,
            centroid.lon !== null && centroid.lon !== undefined ? String(centroid.lon) : null,
            centroid.original_coordinates_text || null,
            centroid.spatial_precision || 'NOT_FOUND_IN_VERIFIED_SOURCES',
            centroid.coordinate_origin || null,
            centroid.coordinate_source_url || null,
            centroid.coordinate_verification_status || null,
            JSON.stringify(p.discrepancy_flags || []),
            p.secondary_context_note || null,
            rcdNote,
            p.data_origin,
            p.source_url,
            p.issuing_authority,
            p.source_document,
            p.published_at || null,
            p.retrieved_at,
            p.source_page_or_reference,
            p.verification_status
          ]
        );
        projectIdByKey.set(p.external_ref_key, up.rows[0].id);
      }

      // 2. Historical / public notice events (keyed by event_key)
      for (const e of pkg.statutory_events) {
        const projectId = projectIdByKey.get(e.project_ref_key);
        if (!projectId) throw new Error(`Unknown project_ref_key on event ${e.event_key}`);
        await client.query(
          `INSERT INTO public_ref_events (
             event_key, project_id, project_ref_key, record_category, stage_code,
             sub_scope, letter_ref_no, notification_date, published_at, event_date,
             notice_end_date, summary, data_origin, source_url, issuing_authority,
             source_document, retrieved_at, source_page_or_reference, verification_status
           )
           VALUES ($1,$2,$3,'REFERENCE_PUBLIC',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
           ON CONFLICT (event_key) DO UPDATE SET
             stage_code = EXCLUDED.stage_code,
             sub_scope = EXCLUDED.sub_scope,
             letter_ref_no = EXCLUDED.letter_ref_no,
             notification_date = EXCLUDED.notification_date,
             published_at = EXCLUDED.published_at,
             event_date = EXCLUDED.event_date,
             notice_end_date = EXCLUDED.notice_end_date,
             summary = EXCLUDED.summary,
             data_origin = EXCLUDED.data_origin,
             source_url = EXCLUDED.source_url,
             issuing_authority = EXCLUDED.issuing_authority,
             source_document = EXCLUDED.source_document,
             retrieved_at = EXCLUDED.retrieved_at,
             source_page_or_reference = EXCLUDED.source_page_or_reference,
             verification_status = EXCLUDED.verification_status`,
          [
            e.event_key,
            projectId,
            e.project_ref_key,
            e.stage_code,
            e.sub_scope || null,
            e.letter_ref_no || null,
            e.notification_date || null,
            e.published_at || null,
            e.event_date || null,
            e.notice_end_date || null,
            e.summary || null,
            e.data_origin,
            e.source_url,
            e.issuing_authority,
            e.source_document,
            e.retrieved_at,
            e.source_page_or_reference,
            e.verification_status
          ]
        );
      }

      // 3. Parcel / station aggregates (keyed by parcel_group_key — never unique on Mauza no.)
      for (const l of pkg.jurisdiction_land_parcels) {
        const projectId = projectIdByKey.get(l.project_ref_key);
        if (!projectId) throw new Error(`Unknown project_ref_key on parcel group ${l.parcel_group_key}`);
        const isPartialMember =
          l.project_ref_key === 'REF-BR-PTN-METRO-2023' && l.extent_acres !== null;
        await client.query(
          `INSERT INTO public_ref_parcel_groups (
             parcel_group_key, project_id, project_ref_key, record_category, unit_type,
             parent_body, unit_name, portal_unit_name, revenue_identifier, land_category,
             plot_count, extent_original_value, extent_original_unit, extent_acres,
             extent_hectares, sec11_sec19_listed_on_portal, is_partial_subset_member, notes,
             data_origin, source_url, issuing_authority, source_document, published_at,
             retrieved_at, source_page_or_reference, verification_status
           )
           VALUES ($1,$2,$3,'REFERENCE_PUBLIC',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25)
           ON CONFLICT (parcel_group_key) DO UPDATE SET
             unit_type = EXCLUDED.unit_type,
             parent_body = EXCLUDED.parent_body,
             unit_name = EXCLUDED.unit_name,
             portal_unit_name = EXCLUDED.portal_unit_name,
             revenue_identifier = EXCLUDED.revenue_identifier,
             land_category = EXCLUDED.land_category,
             plot_count = EXCLUDED.plot_count,
             extent_original_value = EXCLUDED.extent_original_value,
             extent_original_unit = EXCLUDED.extent_original_unit,
             extent_acres = EXCLUDED.extent_acres,
             extent_hectares = EXCLUDED.extent_hectares,
             sec11_sec19_listed_on_portal = EXCLUDED.sec11_sec19_listed_on_portal,
             is_partial_subset_member = EXCLUDED.is_partial_subset_member,
             notes = EXCLUDED.notes,
             data_origin = EXCLUDED.data_origin,
             source_url = EXCLUDED.source_url,
             issuing_authority = EXCLUDED.issuing_authority,
             source_document = EXCLUDED.source_document,
             published_at = EXCLUDED.published_at,
             retrieved_at = EXCLUDED.retrieved_at,
             source_page_or_reference = EXCLUDED.source_page_or_reference,
             verification_status = EXCLUDED.verification_status`,
          [
            l.parcel_group_key,
            projectId,
            l.project_ref_key,
            l.unit_type,
            l.parent_body || null,
            l.unit_name,
            l.portal_unit_name || null,
            l.revenue_identifier || null,
            l.land_category || null,
            l.plot_count ?? null,
            l.extent_original_value !== null && l.extent_original_value !== undefined ? String(l.extent_original_value) : null,
            l.extent_original_unit || null,
            l.extent_acres !== null && l.extent_acres !== undefined ? String(l.extent_acres) : null,
            l.extent_hectares !== null && l.extent_hectares !== undefined ? String(l.extent_hectares) : null,
            l.sec11_sec19_listed_on_portal ?? null,
            isPartialMember,
            l.notes || null,
            l.data_origin,
            l.source_url,
            l.issuing_authority,
            l.source_document,
            l.published_at || null,
            l.retrieved_at,
            l.source_page_or_reference,
            l.verification_status
          ]
        );
      }

      // 4. R&R aggregate summaries (keyed by rr_summary_key)
      for (const r of pkg.rr_impact_summaries) {
        const projectId = projectIdByKey.get(r.project_ref_key);
        if (!projectId) throw new Error(`Unknown project_ref_key on R&R summary ${r.rr_summary_key}`);
        await client.query(
          `INSERT INTO public_ref_rr_summaries (
             rr_summary_key, project_id, project_ref_key, record_category,
             direct_plot_owner_count, confirmed_paf_count, indirect_affected_households_approx,
             displaced_families_estimated, affected_houses_description, key_mitigations,
             data_origin, source_url, issuing_authority, source_document, published_at,
             retrieved_at, source_page_or_reference, verification_status
           )
           VALUES ($1,$2,$3,'REFERENCE_PUBLIC',$4,NULL,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
           ON CONFLICT (rr_summary_key) DO UPDATE SET
             direct_plot_owner_count = EXCLUDED.direct_plot_owner_count,
             confirmed_paf_count = NULL,
             indirect_affected_households_approx = EXCLUDED.indirect_affected_households_approx,
             displaced_families_estimated = EXCLUDED.displaced_families_estimated,
             affected_houses_description = EXCLUDED.affected_houses_description,
             key_mitigations = EXCLUDED.key_mitigations,
             data_origin = EXCLUDED.data_origin,
             source_url = EXCLUDED.source_url,
             issuing_authority = EXCLUDED.issuing_authority,
             source_document = EXCLUDED.source_document,
             published_at = EXCLUDED.published_at,
             retrieved_at = EXCLUDED.retrieved_at,
             source_page_or_reference = EXCLUDED.source_page_or_reference,
             verification_status = EXCLUDED.verification_status`,
          [
            r.rr_summary_key,
            projectId,
            r.project_ref_key,
            r.direct_paf_plot_owners ?? null, // semantically stored as direct_plot_owner_count, NOT confirmed PAFs
            r.indirect_affected_households_approx ?? null,
            r.displaced_families_estimated ?? null,
            r.affected_houses_description || null,
            JSON.stringify(r.key_mitigations || []),
            r.data_origin,
            r.source_url,
            r.issuing_authority,
            r.source_document,
            r.published_at || null,
            r.retrieved_at,
            r.source_page_or_reference,
            r.verification_status
          ]
        );
      }

      // 5. Record import manifest ledger & single audit event
      await client.query(
        `INSERT INTO public_ref_imports (
           package_name, schema_version, source_sha256, projects_count,
           events_count, parcel_groups_count, rr_summaries_count, retrieved_at, metadata_json
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          meta.package_name,
          meta.schema_version,
          sourceSha256,
          pkg.projects.length,
          pkg.statutory_events.length,
          pkg.jurisdiction_land_parcels.length,
          pkg.rr_impact_summaries.length,
          meta.retrieved_at || null,
          JSON.stringify({
            defaultDataOrigin: meta.default_data_origin,
            unitConversions: meta.unit_conversion_standards,
            disclaimers: meta.legal_and_data_disclaimers
          })
        ]
      );

      await logAuditEvent(client, {
        actor: { id: null, username: 'public-ref-importer', roleCode: 'SYSTEM' },
        action: 'PUBLIC_REF_IMPORTED',
        entityType: 'PUBLIC_REF_PACKAGE',
        entityId: `${meta.package_name}@${meta.schema_version}`,
        requestId: `public-ref-${sourceSha256.slice(0, 12)}`,
        outcome: 'SUCCESS',
        afterSnapshot: {
          sourceSha256,
          projects: pkg.projects.length,
          events: pkg.statutory_events.length,
          parcelGroups: pkg.jurisdiction_land_parcels.length,
          rrSummaries: pkg.rr_impact_summaries.length,
          demoDataModified: false
        }
      });

      return {
        alreadyImported: false,
        sourceSha256,
        projects: pkg.projects.length,
        events: pkg.statutory_events.length,
        parcelGroups: pkg.jurisdiction_land_parcels.length,
        rrSummaries: pkg.rr_impact_summaries.length
      };
    });

    logger('[seed:public-ref] Result:', JSON.stringify(result));
    return result;
  } finally {
    if (closeWhenDone) await closePool();
  }
}

if (require.main === module) {
  importPublicReference({ closeWhenDone: true }).catch((err) => {
    console.error('[seed:public-ref] Error:', err.code || '', err.message);
    process.exit(1);
  });
}

module.exports = {
  importPublicReference,
  validateSeedGuardrails,
  scanForPiiKeys
};
