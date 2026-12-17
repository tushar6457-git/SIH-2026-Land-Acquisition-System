const { query } = require('../db/pool');

async function getLatestImportManifest() {
  const res = await query(
    `SELECT package_name, schema_version, source_sha256, projects_count,
            events_count, parcel_groups_count, rr_summaries_count,
            retrieved_at, imported_at, last_checked_at, metadata_json
     FROM public_ref_imports
     ORDER BY imported_at DESC
     LIMIT 1`
  );
  return res.rows[0] || null;
}

async function listProjects({ state, search, verificationStatus } = {}) {
  const params = [];
  const conds = [];
  if (state) {
    params.push(state);
    conds.push(`LOWER(state) = LOWER($${params.length})`);
  }
  if (verificationStatus) {
    params.push(verificationStatus);
    conds.push(`verification_status = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conds.push(`(external_ref_key ILIKE $${idx} OR official_project_name ILIKE $${idx} OR district ILIKE $${idx} OR state ILIKE $${idx})`);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
  const res = await query(
    `SELECT p.*,
            (SELECT count(*)::int FROM public_ref_events e WHERE e.project_id = p.id) AS event_count,
            (SELECT count(*)::int FROM public_ref_events e WHERE e.project_id = p.id AND e.data_origin <> 'PUBLIC_OFFICIAL_SOURCE') AS secondary_event_count,
            (SELECT count(*)::int FROM public_ref_parcel_groups pg WHERE pg.project_id = p.id) AS parcel_group_count,
            (SELECT count(*)::int FROM public_ref_rr_summaries r WHERE r.project_id = p.id) AS rr_summary_count
     FROM public_ref_projects p
     ${where}
     ORDER BY p.external_ref_key ASC`,
    params
  );
  return res.rows;
}

async function getProjectByRefKey(refKey) {
  const res = await query(
    'SELECT * FROM public_ref_projects WHERE external_ref_key = $1',
    [refKey]
  );
  return res.rows[0] || null;
}

async function listEvents({ projectRefKey, dataOrigin } = {}) {
  const params = [];
  const conds = [];
  if (projectRefKey) {
    params.push(projectRefKey);
    conds.push(`project_ref_key = $${params.length}`);
  }
  if (dataOrigin) {
    params.push(dataOrigin);
    conds.push(`data_origin = $${params.length}`);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
  const res = await query(
    `SELECT * FROM public_ref_events ${where} ORDER BY project_ref_key ASC, event_key ASC`,
    params
  );
  return res.rows;
}

async function listParcelGroups({ projectRefKey } = {}) {
  const params = [];
  const conds = [];
  if (projectRefKey) {
    params.push(projectRefKey);
    conds.push(`project_ref_key = $${params.length}`);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
  const res = await query(
    `SELECT * FROM public_ref_parcel_groups ${where} ORDER BY project_ref_key ASC, parcel_group_key ASC`,
    params
  );
  return res.rows;
}

async function listRrSummaries({ projectRefKey, dataOrigin } = {}) {
  const params = [];
  const conds = [];
  if (projectRefKey) {
    params.push(projectRefKey);
    conds.push(`project_ref_key = $${params.length}`);
  }
  if (dataOrigin) {
    params.push(dataOrigin);
    conds.push(`data_origin = $${params.length}`);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
  const res = await query(
    `SELECT * FROM public_ref_rr_summaries ${where} ORDER BY project_ref_key ASC, rr_summary_key ASC`,
    params
  );
  return res.rows;
}

async function getOriginBreakdown() {
  const [ev, pg, rr, pr] = await Promise.all([
    query('SELECT data_origin, count(*)::int AS count FROM public_ref_events GROUP BY data_origin ORDER BY data_origin'),
    query('SELECT data_origin, count(*)::int AS count FROM public_ref_parcel_groups GROUP BY data_origin ORDER BY data_origin'),
    query('SELECT data_origin, count(*)::int AS count FROM public_ref_rr_summaries GROUP BY data_origin ORDER BY data_origin'),
    query('SELECT data_origin, count(*)::int AS count FROM public_ref_projects GROUP BY data_origin ORDER BY data_origin')
  ]);
  return {
    projects: pr.rows,
    events: ev.rows,
    parcelGroups: pg.rows,
    rrSummaries: rr.rows
  };
}

module.exports = {
  getLatestImportManifest,
  listProjects,
  getProjectByRefKey,
  listEvents,
  listParcelGroups,
  listRrSummaries,
  getOriginBreakdown
};
