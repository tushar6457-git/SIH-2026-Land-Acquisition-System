/**
 * NLAMS Phase 3 — Public Reference Data Layer Tests.
 *
 * Pure/static/guardrail/DOM tests always run (no DB required).
 * Live PostgreSQL + HTTP read-only API assertions run when NLAMS_RUN_DB_TESTS=true.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const vm = require('node:vm');

const REPO_ROOT = path.resolve(__dirname, '../..');
const SEED_PATH = path.join(REPO_ROOT, 'database/seeds/public_reference/nlams_public_reference_seed.json');
const PUBLIC_REF_JS = path.join(REPO_ROOT, 'frontend/js/publicRef.js');
const { validateSeedGuardrails, scanForPiiKeys } = require('../../database/seeds/import_public_reference');

const RUN_LIVE = process.env.NLAMS_RUN_DB_TESTS === 'true';

function httpRequest(baseUrl, method, reqPath, { body, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(reqPath, baseUrl);
    const payload = body ? JSON.stringify(body) : null;
    const reqHeaders = { ...headers };
    if (payload !== null) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = http.request(url, { method, headers: reqHeaders }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try {
          if ((res.headers['content-type'] || '').includes('application/json')) json = JSON.parse(text);
        } catch { /* non-json */ }
        resolve({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

function makeStrictPublicRefDom(mockFetch) {
  const byId = new Map();
  const docListeners = new Map();
  const winListeners = new Map();

  function createNode(tag, nodeType = 1) {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    const node = {
      tagName: String(tag).toUpperCase(),
      nodeType,
      style: {},
      value: '',
      selected: false,
      disabled: false,
      textContent: '',
      className: '',
      children,
      appendChild(child) {
        if (!child || typeof child !== 'object' || typeof child.nodeType !== 'number') {
          throw new TypeError("Failed to execute 'appendChild' on 'Node': parameter 1 is not of type 'Node'.");
        }
        children.push(child);
        return child;
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'class') node.className = String(v);
      },
      getAttribute(k) {
        return attrs.has(k) ? attrs.get(k) : null;
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      scrollIntoView() {},
      click() {
        (listeners.get('click') || []).forEach((fn) => fn({ preventDefault() {}, target: node }));
      },
      set innerHTML(val) {
        throw new Error(`Unsafe innerHTML forbidden in publicRef.js: ${val}`);
      }
    };
    return node;
  }

  byId.set('public-ref-mount', createNode('div'));
  byId.set('btn-open-auth-modal', createNode('button'));

  const windowObj = {
    NLAMS_CURRENT_LANG: 'en',
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    dispatchEvent(ev) {
      (winListeners.get(ev.type) || []).forEach((fn) => fn(ev));
    }
  };
  const documentObj = {
    createElement: (tag) => createNode(tag, 1),
    createTextNode: (text) => {
      const n = createNode('#text', 3);
      n.textContent = String(text);
      return n;
    },
    getElementById: (id) => byId.get(id) || null,
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    }
  };

  function textOf(node) {
    if (!node) return '';
    let out = node.textContent || '';
    for (const c of node.children || []) out += ` ${textOf(c)}`;
    return out;
  }

  const context = vm.createContext({
    window: windowObj,
    document: documentObj,
    fetch: mockFetch,
    Headers,
    URL,
    URLSearchParams,
    console
  });
  vm.runInContext(fs.readFileSync(path.join(REPO_ROOT, 'frontend/js/api.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(PUBLIC_REF_JS, 'utf8'), context);

  return {
    api: windowObj.NLAMS_API,
    pubRef: windowObj.NLAMS_PUBLIC_REF,
    mount: byId.get('public-ref-mount'),
    textOf,
    windowObj,
    fireDomReady: () => (docListeners.get('DOMContentLoaded') || []).forEach((fn) => fn())
  };
}

test('Canonical JSON seed passes counts, Pakur, Gondalpura, Patna, provenance, and zero-PII guardrails', () => {
  const pkg = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8'));
  // Calls importer's exact validator (checks 3/19/20/2, Pakur 47.280/329, Gondalpura 219.8 forest-only, Patna 0.59579 3-row subset, nulls, non-cadastral, zero PII)
  assert.doesNotThrow(() => validateSeedGuardrails(pkg));

  // Verify Pakur discrepancies & RCD separation
  const pakur = pkg.projects.find((p) => p.external_ref_key === 'REF-JH-PKR-BYPASS-2017');
  assert.ok(pakur.discrepancy_flags.some((f) => f.includes('47.17') && f.includes('47.280')));
  assert.ok(pakur.discrepancy_flags.some((f) => f.includes('Mauja No-29')));
  assert.ok(pakur.discrepancy_flags.some((f) => f.includes('7.23 km') && f.includes('6.340 km')));
  assert.ok(pakur.discrepancy_flags.some((f) => f.includes('3685.06') && f.includes('not LA compensation')));
  assert.equal(pakur.indicative_centroid.lat, null);
  assert.equal(pakur.indicative_centroid.lon, null);

  // Duplicate Mauza No. 29 preserved in Pakur rows (never deduplicated)
  const pakurNo29 = pkg.jurisdiction_land_parcels.filter(
    (r) => r.project_ref_key === 'REF-JH-PKR-BYPASS-2017' && String(r.revenue_identifier).includes('29')
  );
  assert.ok(pakurNo29.length >= 2);
  const mahuadangaRows = pkg.jurisdiction_land_parcels.filter(
    (r) => r.project_ref_key === 'REF-JH-PKR-BYPASS-2017' && /mahuadanga/i.test(r.unit_name)
  );
  assert.equal(mahuadangaRows.length, 2);

  // Gondalpura secondary isolation & indicative coords warning
  const gond = pkg.projects.find((p) => p.external_ref_key === 'REF-JH-HZB-GONDALPURA-2022');
  assert.equal(gond.land_extent_original_unit, 'hectare_forest_only');
  assert.equal(gond.indicative_centroid.coordinate_origin, 'SECONDARY_REFERENCE_WIKIPEDIA');
  assert.equal(gond.indicative_centroid.is_authoritative_cadastral, false);
  const evtGnd05 = pkg.statutory_events.find((e) => e.event_key === 'EVT-GND-05');
  const rrGnd01 = pkg.rr_impact_summaries.find((r) => r.rr_summary_key === 'RR-GND-01');
  assert.equal(evtGnd05.data_origin, 'SECONDARY_PRESS_SOURCE');
  assert.equal(rrGnd01.data_origin, 'SECONDARY_PRESS_SOURCE');

  // Patna Metro excludes 0.645-acre truncated entry and preserves Sadikpur/Sakidpur conflict
  const patnaRows = pkg.jurisdiction_land_parcels.filter((r) => r.project_ref_key === 'REF-BR-PTN-METRO-2023');
  assert.ok(patnaRows.every((r) => Number(r.extent_acres || 0) !== 0.645));
  const patna = pkg.projects.find((p) => p.external_ref_key === 'REF-BR-PTN-METRO-2023');
  assert.ok(patna.discrepancy_flags.some((f) => /Sadikpur|Sakidpur/i.test(f)));
  assert.equal(patna.indicative_centroid.lat, null);

  // Mandatory provenance fields present on every record (published_at may be null where unextracted)
  const requiredProv = ['data_origin', 'source_url', 'issuing_authority', 'source_document', 'retrieved_at', 'source_page_or_reference', 'verification_status'];
  for (const list of [pkg.projects, pkg.statutory_events, pkg.jurisdiction_land_parcels, pkg.rr_impact_summaries]) {
    for (const item of list) {
      for (const field of requiredProv) {
        assert.ok(item[field] && String(item[field]).trim().length > 0, `Missing ${field} on ${item.external_ref_key || item.event_key || item.parcel_group_key || item.rr_summary_key}`);
      }
      assert.ok(Object.prototype.hasOwnProperty.call(item, 'published_at'));
    }
  }

  // Rejects synthetic PII key injection
  assert.throws(() => scanForPiiKeys({ landowner: { aadhaar: '1234' } }), /Forbidden PII/);
  assert.throws(() => scanForPiiKeys({ mobile: '9999999999' }), /Forbidden PII/);
});

test('Frontend publicRef.js uses zero innerHTML, validates https URLs, and renders nulls as Not Published', async () => {
  const src = fs.readFileSync(PUBLIC_REF_JS, 'utf8');
  assert.equal(/\.innerHTML\s*=/.test(src), false);
  assert.equal(/\.outerHTML\s*=/.test(src), false);
  assert.equal(/document\.write\s*\(/.test(src), false);

  const sampleSummary = {
    recordCategory: 'REFERENCE_PUBLIC',
    totalDiscrepancies: 9,
    disclaimers: ['Not live DILRMP/LACRRIS/BhoomiRashi/NGDRS integration.'],
    manifest: {
      packageName: 'nlams_public_reference_seed',
      schemaVersion: '1.1.0',
      sourceSha256: 'af873c1fc3cb709a3f2065c62177e2baf26f81d97cd01973ea0a9c426c788976',
      projectsCount: 3,
      eventsCount: 19,
      parcelGroupsCount: 20,
      rrSummariesCount: 2,
      retrievedAt: '2026-12-16'
    },
    originBreakdown: {
      projects: [{ data_origin: 'PUBLIC_OFFICIAL_SOURCE', count: 3 }],
      events: [{ data_origin: 'PUBLIC_OFFICIAL_SOURCE', count: 18 }, { data_origin: 'SECONDARY_PRESS_SOURCE', count: 1 }],
      parcelGroups: [{ data_origin: 'PUBLIC_OFFICIAL_SOURCE', count: 20 }],
      rrSummaries: [{ data_origin: 'PUBLIC_OFFICIAL_SOURCE', count: 1 }, { data_origin: 'SECONDARY_PRESS_SOURCE', count: 1 }]
    }
  };
  const sampleProject = {
    externalRefKey: 'REF-JH-PKR-BYPASS-2017',
    officialProjectName: 'Pakur Bypass Road Construction',
    alternateOfficialNames: [],
    sector: 'Road Infrastructure',
    state: 'Jharkhand',
    district: 'Pakur',
    tehsilCircleBlock: 'Pakur',
    ruralUrban: 'Mixed',
    requiringBody: 'DC Pakur',
    acquiringAuthority: 'DLAO Pakur',
    legislationApplicable: 'RFCTLARR framework',
    currentVerifiedStage: 'POST_NOTIFICATION_DECLARATION_AND_RCD_SANCTION',
    landExtent: { originalValue: '47.28000', originalUnit: 'acre', acres: '47.28000', hectares: '19.1335', scopeFlag: 'DETAILED_SIA_TOTAL', corridorLengthNotes: '7.23 km SIA / 6.340 km RCD' },
    counts: { totalPlotsAcquired: 329, directPlotOwnerCount: 329, confirmedPafCount: null, pafCountNote: 'Plot owners only', pdfCountEstimated: 10, pdfCountRangeNote: '10-15 houses' },
    statutoryFinancials: { awardDeclaredFlag: null, compensationAssessedInr: null, compensationDisbursedInr: null, possessionStatus: 'NOT_PUBLISHED' },
    indicativeLocation: { lat: null, lon: null, spatialPrecision: 'NOT_FOUND_IN_VERIFIED_SOURCES', isAuthoritativeCadastral: false, warning: 'Unmapped' },
    discrepancyFlags: ['GP variance -0.110 acres'],
    rcdEngineeringRefNote: '3685.06 is NOT LA compensation.',
    provenance: {
      dataOrigin: 'PUBLIC_OFFICIAL_SOURCE',
      sourceUrl: 'https://cdn.s3waas.gov.in/example.pdf',
      issuingAuthority: 'DC Pakur',
      sourceDocument: 'SIA Report',
      publishedAt: '2018-03',
      retrievedAt: '2026-12-16',
      sourcePageOrReference: 'Pages 1, 3, 6',
      verificationStatus: 'VERIFIED'
    }
  };
  const sampleDetail = {
    project: sampleProject,
    officialRecords: { events: [], parcelGroups: [], rrSummaries: [] },
    secondaryRecords: { events: [], rrSummaries: [], indicativeLocation: null },
    aggregateChecks: { parcelGroupRowCount: 13, quantifiedRowCount: 13, quantifiedAcresSum: '47.280', totalPlotsSum: 329, note: '13 rows = 47.280 acres' }
  };

  const dom = makeStrictPublicRefDom(async (url) => {
    const u = String(url);
    const data = u.endsWith('/summary') ? sampleSummary : u.includes('/projects/') ? sampleDetail : [sampleProject];
    return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ data }) };
  });

  // Safe URL validation
  assert.equal(dom.pubRef.internals.safeHttpsUrl('https://cdn.s3waas.gov.in/a.pdf'), 'https://cdn.s3waas.gov.in/a.pdf');
  assert.equal(dom.pubRef.internals.safeHttpsUrl('javascript:alert(1)'), null);
  assert.equal(dom.pubRef.internals.safeHttpsUrl('http://insecure.example/'), null);
  assert.equal(dom.pubRef.internals.valOrNotPublished(null), 'Not Published in Public Sources');
  assert.equal(dom.pubRef.internals.valOrNotPublished('NOT_PUBLISHED'), 'Not Published in Public Sources');

  // Signed-out placeholder renders cleanly
  dom.fireDomReady();
  assert.match(dom.textOf(dom.mount), /Sign in/i);

  // Authenticated render throws ZERO appendChild/innerHTML errors and shows Not Published for nulls
  dom.api.setSessionState({ username: 'demo_admin', roleCode: 'SYSTEM_ADMIN', permissions: ['proposals:read'] }, 'csrf');
  await dom.pubRef.refresh();
  const txt = dom.textOf(dom.mount);
  assert.match(txt, /Pakur Bypass Road Construction/);
  assert.match(txt, /Not Published in Public Sources/);
  assert.match(txt, /3685\.06 is NOT LA compensation/);
  assert.match(txt, /DIRECT PLOT OWNERS|direct plot owners/i);

  // Hindi toggle switches localized headings
  dom.windowObj.dispatchEvent({ type: 'nlams:langchange', detail: { lang: 'hi' } });
  assert.match(dom.textOf(dom.mount), /सार्वजनिक संदर्भ परियोजनाएं/);

  // Logout clears view cleanly
  dom.api.setSessionState(null, null);
  dom.pubRef.clear();
  assert.match(dom.textOf(dom.mount), /Sign in/i);
});

test(
  'PostgreSQL 19 live public reference counts, idempotency, read-only API, isolation & audit chain',
  { skip: !RUN_LIVE ? 'Set NLAMS_RUN_DB_TESTS=true to run against live PostgreSQL' : false },
  async () => {
    const { query, closePool } = require('../src/db/pool');
    const { hashPassword } = require('../src/utils/password');
    const { importPublicReference } = require('../../database/seeds/import_public_reference');
    const { verifyAuditChain } = require('../src/services/auditService');
    const app = require('../src/app');

    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const testUser = `pubref_test_${crypto.randomBytes(4).toString('hex')}`;
    const testPw = `Ephem-${crypto.randomBytes(16).toString('base64url')}`;

    try {
      // Snapshot counts before re-running importer
      const preImports = (await query('SELECT count(*)::int AS c FROM public_ref_imports')).rows[0].c;
      const preAudit = (await query('SELECT count(*)::int AS c FROM audit_events')).rows[0].c;
      const preDemoProps = (await query("SELECT count(*)::int AS c FROM acquisition_proposals WHERE proposal_code LIKE 'NLAMS-DEMO-PROP-2026-%'")).rows[0].c;
      const preDemoParcels = (await query("SELECT count(*)::int AS c FROM land_parcels WHERE proposal_id IN (SELECT id FROM acquisition_proposals WHERE proposal_code LIKE 'NLAMS-DEMO-PROP-2026-%')")).rows[0].c;

      // Re-run importer — MUST be idempotent with zero new manifest/audit rows
      const imp = await importPublicReference({ logger: () => {} });
      assert.equal(imp.alreadyImported, true);
      assert.equal(imp.projects, 3);
      assert.equal(imp.events, 19);
      assert.equal(imp.parcelGroups, 20);
      assert.equal(imp.rrSummaries, 2);

      assert.equal((await query('SELECT count(*)::int AS c FROM public_ref_imports')).rows[0].c, preImports);
      assert.equal((await query('SELECT count(*)::int AS c FROM audit_events')).rows[0].c, preAudit);

      // Verify exact DB cardinalities and semantics
      assert.equal((await query('SELECT count(*)::int AS c FROM public_ref_projects')).rows[0].c, 3);
      assert.equal((await query('SELECT count(*)::int AS c FROM public_ref_events')).rows[0].c, 19);
      assert.equal((await query('SELECT count(*)::int AS c FROM public_ref_parcel_groups')).rows[0].c, 20);
      assert.equal((await query('SELECT count(*)::int AS c FROM public_ref_rr_summaries')).rows[0].c, 2);

      // Verify NO demo data changed
      assert.equal((await query("SELECT count(*)::int AS c FROM acquisition_proposals WHERE proposal_code LIKE 'NLAMS-DEMO-PROP-2026-%'")).rows[0].c, preDemoProps);
      assert.equal((await query("SELECT count(*)::int AS c FROM land_parcels WHERE proposal_id IN (SELECT id FROM acquisition_proposals WHERE proposal_code LIKE 'NLAMS-DEMO-PROP-2026-%')")).rows[0].c, preDemoParcels);

      // Verify Pakur direct plot owners != confirmed PAFs & nulls stay NULL
      const pakurRow = (await query("SELECT * FROM public_ref_projects WHERE external_ref_key = 'REF-JH-PKR-BYPASS-2017'")).rows[0];
      assert.equal(pakurRow.direct_plot_owner_count, 329);
      assert.equal(pakurRow.confirmed_paf_count, null);
      assert.equal(pakurRow.award_declared_flag, null);
      assert.equal(pakurRow.compensation_assessed_inr, null);
      assert.equal(pakurRow.compensation_disbursed_inr, null);
      assert.equal(pakurRow.indicative_lat, null);

      // Verify unauthenticated request rejected
      const unauth = await httpRequest(baseUrl, 'GET', '/api/v1/public-reference/projects');
      assert.equal(unauth.status, 401);

      // Create temporary read-only AUDITOR user to test authenticated GET & verify no write routes exist
      const pwHash = hashPassword(testPw);
      await query(
        `INSERT INTO users (username, email, full_name, password_hash, role_code, scope_level, is_active, is_demo, is_test_fixture)
         VALUES ($1, $2, 'Temp PubRef Verifier', $3, 'AUDITOR', 'NATIONAL', TRUE, FALSE, TRUE)`,
        [testUser, `${testUser}@test.invalid`, pwHash]
      );

      const login = await httpRequest(baseUrl, 'POST', '/api/v1/auth/login', { body: { username: testUser, password: testPw } });
      assert.equal(login.status, 200);
      const cookie = (Array.isArray(login.headers['set-cookie']) ? login.headers['set-cookie'] : [login.headers['set-cookie']])
        .map((c) => c.split(';')[0]).join('; ');
      const csrf = login.json.data.csrfToken;
      const authHeaders = { Cookie: cookie, 'X-CSRF-Token': csrf };

      // Summary & list
      const sumRes = await httpRequest(baseUrl, 'GET', '/api/v1/public-reference/summary', { headers: authHeaders });
      assert.equal(sumRes.status, 200);
      assert.equal(sumRes.json.data.strictlySeparateFromDemo, true);
      assert.equal(sumRes.json.data.manifest.projectsCount, 3);
      assert.equal(sumRes.json.data.manifest.eventsCount, 19);

      // Pakur detail — exact BigInt-formatted sum '47.280'
      const pkrDet = await httpRequest(baseUrl, 'GET', '/api/v1/public-reference/projects/REF-JH-PKR-BYPASS-2017', { headers: authHeaders });
      assert.equal(pkrDet.status, 200);
      assert.equal(pkrDet.json.data.aggregateChecks.quantifiedAcresSum, '47.280');
      assert.equal(pkrDet.json.data.aggregateChecks.totalPlotsSum, 329);
      assert.equal(pkrDet.json.data.secondaryRecords.events.length, 0);

      // Gondalpura detail — secondary events & R&R strictly isolated from officialRecords
      const gndDet = await httpRequest(baseUrl, 'GET', '/api/v1/public-reference/projects/REF-JH-HZB-GONDALPURA-2022', { headers: authHeaders });
      assert.equal(gndDet.status, 200);
      assert.equal(gndDet.json.data.aggregateChecks.quantifiedAcresSum, '543.1376');
      assert.ok(gndDet.json.data.officialRecords.events.every((e) => e.provenance.dataOrigin === 'PUBLIC_OFFICIAL_SOURCE'));
      assert.ok(gndDet.json.data.secondaryRecords.events.some((e) => e.eventKey === 'EVT-GND-05'));
      assert.ok(gndDet.json.data.secondaryRecords.rrSummaries.some((r) => r.rrSummaryKey === 'RR-GND-01'));
      assert.equal(gndDet.json.data.secondaryRecords.indicativeLocation.coordinateOrigin, 'SECONDARY_REFERENCE_WIKIPEDIA');
      assert.equal(gndDet.json.data.secondaryRecords.indicativeLocation.isAuthoritativeCadastral, false);

      // Patna detail — partial 3-station sum '0.59579'
      const ptnDet = await httpRequest(baseUrl, 'GET', '/api/v1/public-reference/projects/REF-BR-PTN-METRO-2023', { headers: authHeaders });
      assert.equal(ptnDet.status, 200);
      assert.equal(ptnDet.json.data.aggregateChecks.quantifiedRowCount, 3);
      assert.equal(ptnDet.json.data.aggregateChecks.quantifiedAcresSum, '0.59579');

      // Read-only guardrail: POST & DELETE do NOT exist
      const postTry = await httpRequest(baseUrl, 'POST', '/api/v1/public-reference/projects', { headers: authHeaders, body: { test: true } });
      assert.equal(postTry.status, 404);
      const delTry = await httpRequest(baseUrl, 'DELETE', '/api/v1/public-reference/projects/REF-JH-PKR-BYPASS-2017', { headers: authHeaders });
      assert.equal(delTry.status, 404);

      // Logout temp user & verify hash chain integrity across all events
      await httpRequest(baseUrl, 'POST', '/api/v1/auth/logout', { headers: authHeaders });
      const chain = await verifyAuditChain();
      assert.equal(chain.valid, true);
    } finally {
      await query('UPDATE users SET is_active = FALSE WHERE username = $1', [testUser]).catch(() => {});
      await new Promise((resolve) => server.close(resolve));
      await closePool();
    }
  }
);
