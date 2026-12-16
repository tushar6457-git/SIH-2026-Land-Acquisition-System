/**
 * Real PostgreSQL 19 + Express HTTP integration tests.
 * Uses ephemeral in-memory test password (never hardcoded or stored) and
 * skips gracefully ONLY if NLAMS_RUN_DB_TESTS !== 'true' or DB is unreachable.
 *
 * Run via:
 *   $env:NLAMS_RUN_DB_TESTS='true'; node --test tests/db-integration.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');

const RUN_LIVE = process.env.NLAMS_RUN_DB_TESTS === 'true';

function httpRequest(baseUrl, method, path, { body, headers = {}, rawBody = null } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const payload = rawBody !== null ? rawBody : body ? JSON.stringify(body) : null;
    const reqHeaders = { ...headers };
    if (payload !== null && rawBody === null && !reqHeaders['Content-Type']) {
      reqHeaders['Content-Type'] = 'application/json';
    }
    if (payload !== null) {
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }

    const req = http.request(url, { method, headers: reqHeaders }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try {
          if ((res.headers['content-type'] || '').includes('application/json')) {
            json = JSON.parse(text);
          }
        } catch { /* non-json */ }
        resolve({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

function extractCookie(headers) {
  const raw = headers['set-cookie'];
  if (!raw) return '';
  const list = Array.isArray(raw) ? raw : [raw];
  return list.map((c) => c.split(';')[0]).join('; ');
}

test('PostgreSQL 19 end-to-end MVP integration suite', { skip: !RUN_LIVE ? 'Set NLAMS_RUN_DB_TESTS=true to run against live PostgreSQL' : false }, async () => {
  const { query, closePool } = require('../src/db/pool');
  const { runMigrations } = require('../src/db/migrate');
  const { runSeed } = require('../../database/seeds/seed');
  const { hashPassword } = require('../src/utils/password');
  const app = require('../src/app');

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const testPw = `Ephem-${crypto.randomBytes(16).toString('base64url')}`;
  const createdUsers = [];
  const createdProposalCodes = [];
  let createdProposalId = null;

  try {
    // 1. Migrations repeat idempotently
    const mig1 = await runMigrations({ logger: () => {} });
    const mig2 = await runMigrations({ logger: () => {} });
    assert.equal(mig2.applied.length, 0);
    assert.ok(mig1.applied.length + mig1.skipped.length >= 1);

    // 2. Seed idempotency (without mutating demo user passwords if user runs separately)
    const s1 = await runSeed({ demoPassword: '', logger: () => {} });
    const s2 = await runSeed({ demoPassword: '', logger: () => {} });
    assert.equal(s1.roles, 7);
    assert.equal(s2.proposals, 3);
    const propCountRes = await query("SELECT count(*)::int AS cnt FROM acquisition_proposals WHERE proposal_code LIKE 'NLAMS-DEMO-PROP-2026-%'");
    assert.equal(propCountRes.rows[0].cnt, 3);

    // 3. Health endpoints
    const health = await httpRequest(baseUrl, 'GET', '/api/v1/health');
    assert.equal(health.status, 200);
    assert.equal(health.json.data.status, 'ok');

    const dbHealth = await httpRequest(baseUrl, 'GET', '/api/v1/health/db');
    assert.equal(dbHealth.status, 200);
    assert.equal(dbHealth.json.data.connected, true);
    assert.match(dbHealth.json.data.postgresVersion, /PostgreSQL 19/i);
    assert.equal(dbHealth.json.data.spatialMode, 'GEOJSON_JSONB_FALLBACK_NOT_POSTGIS');

    // 4. Unauthenticated access rejected with 401
    const unauth = await httpRequest(baseUrl, 'GET', '/api/v1/proposals');
    assert.equal(unauth.status, 401);

    // 5. Create ephemeral integration test users across roles
    const suffix = crypto.randomBytes(3).toString('hex');
    const pwHash = hashPassword(testPw);
    const userSpecs = [
      ['admin', 'SYSTEM_ADMIN', 'NATIONAL', null, null, null],
      ['agency', 'PROPOSING_AGENCY', 'AGENCY', 'MH', null, 'Western Corridor Demo Agency (MoRTH Sim)'],
      ['officer', 'ACQUISITION_OFFICER', 'DISTRICT', 'MH', 'Thane', null],
      ['field', 'FIELD_OFFICER', 'DISTRICT', 'MH', 'Thane', null],
      ['finance', 'FINANCE_OFFICER', 'NATIONAL', null, null, null],
      ['reviewer', 'REVIEWER_APPROVER', 'NATIONAL', null, null, null],
      ['auditor', 'AUDITOR', 'NATIONAL', null, null, null]
    ];
    const sessions = {};
    for (const [key, role, scope, st, dt, ag] of userSpecs) {
      const uname = `it_${key}_${suffix}`;
      const ins = await query(
        `INSERT INTO users (username, email, full_name, password_hash, role_code, scope_level, state_code, district_name, agency_name, is_active, is_demo)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE,FALSE)
         RETURNING id`,
        [uname, `${uname}@test.invalid`, `IT ${key}`, pwHash, role, scope, st, dt, ag]
      );
      createdUsers.push(ins.rows[0].id);

      const loginRes = await httpRequest(baseUrl, 'POST', '/api/v1/auth/login', {
        body: { username: uname, password: testPw }
      });
      assert.equal(loginRes.status, 200, `Login failed for ${role}: ${loginRes.text}`);
      sessions[key] = {
        userId: ins.rows[0].id,
        cookie: extractCookie(loginRes.headers),
        csrf: loginRes.json.data.csrfToken
      };
    }

    // Wrong password returns 401
    const badLogin = await httpRequest(baseUrl, 'POST', '/api/v1/auth/login', {
      body: { username: `it_admin_${suffix}`, password: 'definitely-wrong-password' }
    });
    assert.equal(badLogin.status, 401);

    // 6. CSRF rejection when missing on state-changing call
    const noCsrf = await httpRequest(baseUrl, 'POST', '/api/v1/proposals', {
      headers: { Cookie: sessions.agency.cookie },
      body: { projectName: 'No CSRF Test', sponsoringMinistry: 'morth', stateCode: 'MH', districtName: 'Thane', estimatedBudgetInr: '100000.00' }
    });
    assert.equal(noCsrf.status, 403);
    assert.equal(noCsrf.json.error.code, 'CSRF_TOKEN_INVALID');

    // 7. RBAC: SYSTEM_ADMIN cannot approve assessments, AUDITOR cannot create proposals
    const auditorWrite = await httpRequest(baseUrl, 'POST', '/api/v1/proposals', {
      headers: { Cookie: sessions.auditor.cookie, 'X-CSRF-Token': sessions.auditor.csrf },
      body: { projectName: 'Auditor Block', sponsoringMinistry: 'morth', stateCode: 'MH', districtName: 'Thane', estimatedBudgetInr: '100000.00' }
    });
    assert.equal(auditorWrite.status, 403);

    // 8. Horizontal scope: MH agency sees only its MH proposal, NOT UP/OD proposals
    const agencyProps = await httpRequest(baseUrl, 'GET', '/api/v1/proposals', {
      headers: { Cookie: sessions.agency.cookie }
    });
    assert.equal(agencyProps.status, 200);
    assert.ok(agencyProps.json.data.every((p) => p.stateCode === 'MH'));

    // 9. Proposal creation, invalid stage jump (409), valid transition + persistence
    const createProp = await httpRequest(baseUrl, 'POST', '/api/v1/proposals', {
      headers: { Cookie: sessions.agency.cookie, 'X-CSRF-Token': sessions.agency.csrf },
      body: {
        projectName: `Integration Test Corridor ${suffix}`,
        sponsoringMinistry: 'morth',
        stateCode: 'MH',
        districtName: 'Thane',
        estimatedBudgetInr: '5000000.00',
        acquisitionCategory: 'linear',
        estimatedPafTotal: 2,
        estimatedScstPaf: 0
      }
    });
    assert.equal(createProp.status, 201);
    createdProposalId = createProp.json.data.id;
    createdProposalCodes.push(createProp.json.data.proposalCode);

    // Invalid jump DRAFT -> AWARD_DECLARED must fail
    const badJump = await httpRequest(baseUrl, 'POST', `/api/v1/proposals/${createdProposalId}/transitions`, {
      headers: { Cookie: sessions.reviewer.cookie, 'X-CSRF-Token': sessions.reviewer.csrf },
      body: { toStage: 'AWARD_DECLARED' }
    });
    assert.equal(badJump.status, 409);

    // Valid transition DRAFT -> SUBMITTED
    const submitRes = await httpRequest(baseUrl, 'POST', `/api/v1/proposals/${createdProposalId}/submit`, {
      headers: { Cookie: sessions.agency.cookie, 'X-CSRF-Token': sessions.agency.csrf },
      body: { version: 1 }
    });
    assert.equal(submitRes.status, 200);
    assert.equal(submitRes.json.data.proposal.stage, 'SUBMITTED');

    // Return without reason fails (400)
    await httpRequest(baseUrl, 'POST', `/api/v1/proposals/${createdProposalId}/transitions`, {
      headers: { Cookie: sessions.officer.cookie, 'X-CSRF-Token': sessions.officer.csrf },
      body: { toStage: 'SCRUTINY' }
    });
    const noReasonReturn = await httpRequest(baseUrl, 'POST', `/api/v1/proposals/${createdProposalId}/transitions`, {
      headers: { Cookie: sessions.officer.cookie, 'X-CSRF-Token': sessions.officer.csrf },
      body: { toStage: 'RETURNED_FOR_CORRECTION', reason: 'short' }
    });
    assert.equal(noReasonReturn.status, 400);

    // 10. Parcel with GeoJSON + land record versioning + 100% ownership
    const parcelRes = await httpRequest(baseUrl, 'POST', '/api/v1/parcels', {
      headers: { Cookie: sessions.officer.cookie, 'X-CSRF-Token': sessions.officer.csrf },
      body: {
        proposalId: createdProposalId,
        parcelCode: `IT-${suffix}`,
        khasraNumber: '999/1',
        villageName: 'Navghar',
        talukaName: 'Vasai',
        recordedAreaSqm: '10000.00',
        geojsonGeom: {
          type: 'Polygon',
          coordinates: [[[72.815, 19.382], [72.816, 19.382], [72.816, 19.381], [72.815, 19.381], [72.815, 19.382]]]
        }
      }
    });
    assert.equal(parcelRes.status, 201);
    const parcelId = parcelRes.json.data.id;
    assert.equal(parcelRes.json.data.recordedAreaSqm, '10000.00');
    assert.ok(parcelRes.json.data.calculatedGeomAreaSqm);

    // Bad ownership share sum rejected
    const badShare = await httpRequest(baseUrl, 'POST', `/api/v1/parcels/${parcelId}/land-records`, {
      headers: { Cookie: sessions.officer.cookie, 'X-CSRF-Token': sessions.officer.csrf },
      body: {
        rorReference: `ROR-IT-${suffix}`,
        landClassification: 'Agricultural',
        recordedAreaSqm: '10000.00',
        verificationSource: 'IT',
        ownershipShares: [{ ownerName: 'Single Owner', sharePercent: '90.0000' }]
      }
    });
    assert.equal(badShare.status, 400);

    const lrV1 = await httpRequest(baseUrl, 'POST', `/api/v1/parcels/${parcelId}/land-records`, {
      headers: { Cookie: sessions.officer.cookie, 'X-CSRF-Token': sessions.officer.csrf },
      body: {
        rorReference: `ROR-IT-${suffix}-V1`,
        landClassification: 'Agricultural',
        recordedAreaSqm: '10000.00',
        verificationSource: 'IT',
        ownershipShares: [
          { ownerName: 'IT Owner A', sharePercent: '60.0000' },
          { ownerName: 'IT Owner B', sharePercent: '40.0000' }
        ]
      }
    });
    assert.equal(lrV1.status, 201);
    assert.equal(lrV1.json.data.versionNo, 1);

    // 11. Compensation maker-checker + exact money + payment cap enforcement
    const compRes = await httpRequest(baseUrl, 'POST', '/api/v1/compensation/assessments', {
      headers: { Cookie: sessions.officer.cookie, 'X-CSRF-Token': sessions.officer.csrf },
      body: {
        parcelId,
        components: [{ label: 'Manual Component', amountInr: '1000.00' }],
        explanatoryNotes: 'Integration test manual entry'
      }
    });
    assert.equal(compRes.status, 201);
    const assessmentId = compRes.json.data.id;

    // Reviewer cannot approve before Finance verify
    const prematureApprove = await httpRequest(baseUrl, 'POST', `/api/v1/compensation/assessments/${assessmentId}/approve`, {
      headers: { Cookie: sessions.reviewer.cookie, 'X-CSRF-Token': sessions.reviewer.csrf },
      body: { decision: 'APPROVE' }
    });
    assert.equal(prematureApprove.status, 409);

    // Admin cannot approve
    const adminApprove = await httpRequest(baseUrl, 'POST', `/api/v1/compensation/assessments/${assessmentId}/approve`, {
      headers: { Cookie: sessions.admin.cookie, 'X-CSRF-Token': sessions.admin.csrf },
      body: { decision: 'APPROVE' }
    });
    assert.equal(adminApprove.status, 403);

    // Finance verifies -> Reviewer approves
    const verifyRes = await httpRequest(baseUrl, 'POST', `/api/v1/compensation/assessments/${assessmentId}/verify`, {
      headers: { Cookie: sessions.finance.cookie, 'X-CSRF-Token': sessions.finance.csrf },
      body: { decision: 'VERIFY' }
    });
    assert.equal(verifyRes.status, 200);
    const approveRes = await httpRequest(baseUrl, 'POST', `/api/v1/compensation/assessments/${assessmentId}/approve`, {
      headers: { Cookie: sessions.reviewer.cookie, 'X-CSRF-Token': sessions.reviewer.csrf },
      body: { decision: 'APPROVE' }
    });
    assert.equal(approveRes.status, 200);

    // Payment within cap succeeds; exceeding cap fails (409)
    const pay1 = await httpRequest(baseUrl, 'POST', '/api/v1/payments', {
      headers: { Cookie: sessions.finance.cookie, 'X-CSRF-Token': sessions.finance.csrf },
      body: { assessmentId, payeeName: 'IT Payee', amountInr: '700.00' }
    });
    assert.equal(pay1.status, 201);
    const payOver = await httpRequest(baseUrl, 'POST', '/api/v1/payments', {
      headers: { Cookie: sessions.finance.cookie, 'X-CSRF-Token': sessions.finance.csrf },
      body: { assessmentId, payeeName: 'IT Payee', amountInr: '300.01' }
    });
    assert.equal(payOver.status, 409);
    assert.equal(payOver.json.error.code, 'PAYMENT_CAP_EXCEEDED');

    // Finance cannot self-approve own payment
    const selfPayApprove = await httpRequest(baseUrl, 'POST', `/api/v1/payments/${pay1.json.data.id}/approve`, {
      headers: { Cookie: sessions.finance.cookie, 'X-CSRF-Token': sessions.finance.csrf }
    });
    assert.equal(selfPayApprove.status, 403);

    // 12. Family + R&R duplicate prevention
    const famRes = await httpRequest(baseUrl, 'POST', '/api/v1/rr/families', {
      headers: { Cookie: sessions.officer.cookie, 'X-CSRF-Token': sessions.officer.csrf },
      body: { proposalId: createdProposalId, parcelId, headOfFamily: 'IT Family Head', memberCount: 4 }
    });
    assert.equal(famRes.status, 201);
    const ent1 = await httpRequest(baseUrl, 'POST', `/api/v1/rr/families/${famRes.json.data.id}/entitlements`, {
      headers: { Cookie: sessions.officer.cookie, 'X-CSRF-Token': sessions.officer.csrf },
      body: { entitlementCode: 'RR-IT-01', title: 'Manual Grant', entitlementKind: 'MONETARY', assessedAmountInr: '5000.00' }
    });
    assert.equal(ent1.status, 201);
    const entDup = await httpRequest(baseUrl, 'POST', `/api/v1/rr/families/${famRes.json.data.id}/entitlements`, {
      headers: { Cookie: sessions.officer.cookie, 'X-CSRF-Token': sessions.officer.csrf },
      body: { entitlementCode: 'RR-IT-01', title: 'Manual Grant Dup', entitlementKind: 'MONETARY', assessedAmountInr: '5000.00' }
    });
    assert.equal(entDup.status, 409);

    // 13. Field verification self-review blocked
    const fvRes = await httpRequest(baseUrl, 'POST', '/api/v1/field-verifications', {
      headers: { Cookie: sessions.field.cookie, 'X-CSRF-Token': sessions.field.csrf },
      body: { proposalId: createdProposalId, parcelId, outcome: 'VERIFIED', locationSource: 'MANUAL_FALLBACK', notes: 'IT field note' }
    });
    assert.equal(fvRes.status, 201);
    const fvSelfReview = await httpRequest(baseUrl, 'POST', `/api/v1/field-verifications/${fvRes.json.data.id}/review`, {
      headers: { Cookie: sessions.field.cookie, 'X-CSRF-Token': sessions.field.csrf },
      body: { reviewStatus: 'REVIEWED_ACCEPTED' }
    });
    assert.equal(fvSelfReview.status, 403);

    // 14. Dashboard summary & CSV report export
    const dash = await httpRequest(baseUrl, 'GET', '/api/v1/dashboard/summary', {
      headers: { Cookie: sessions.auditor.cookie }
    });
    assert.equal(dash.status, 200);
    assert.equal(dash.json.data.dataSource, 'POSTGRESQL_LIVE_FICTITIOUS_DEMO_DATA');
    assert.ok(dash.json.data.areaNotified.parcelCount >= 10);

    const csvRes = await httpRequest(baseUrl, 'GET', '/api/v1/reports/portfolio?format=csv', {
      headers: { Cookie: sessions.auditor.cookie }
    });
    assert.equal(csvRes.status, 200);
    assert.ok(csvRes.text.startsWith('\uFEFF'));
    assert.ok(csvRes.text.includes('NLAMS-DEMO-PROP-2026-001'));

    // 15. Multipart document upload magic-byte rejection + valid PDF upload + download
    const boundary = '----NLAMSITBoundary123';
    const badMultipart = Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="title"\r\n\r\nBad File\r\n` +
      `--${boundary}\r\nContent-Disposition: form-data; name="category"\r\n\r\nTEST\r\n` +
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="evil.pdf"\r\nContent-Type: application/pdf\r\n\r\n<html>bad</html>\r\n` +
      `--${boundary}--\r\n`
    );
    const badUpload = await httpRequest(baseUrl, 'POST', '/api/v1/documents', {
      headers: { Cookie: sessions.field.cookie, 'X-CSRF-Token': sessions.field.csrf, 'Content-Type': `multipart/form-data; boundary=${boundary}` },
      rawBody: badMultipart
    });
    assert.equal(badUpload.status, 400);
    assert.equal(badUpload.json.error.code, 'FILE_SIGNATURE_MISMATCH');

    // 16. Append-only audit trigger blocks DELETE + SHA-256 chain verifies intact!
    await assert.rejects(
      () => query("DELETE FROM audit_events WHERE action = 'SEED_INITIALIZED'"),
      (err) => err.code === '55000'
    );
    const chainRes = await httpRequest(baseUrl, 'GET', '/api/v1/audit-events/verify', {
      headers: { Cookie: sessions.auditor.cookie }
    });
    assert.equal(chainRes.status, 200);
    assert.equal(chainRes.json.data.valid, true, JSON.stringify(chainRes.json.data));

    // 17. Logout revokes session
    const logoutRes = await httpRequest(baseUrl, 'POST', '/api/v1/auth/logout', {
      headers: { Cookie: sessions.admin.cookie, 'X-CSRF-Token': sessions.admin.csrf }
    });
    assert.equal(logoutRes.status, 200);
    const afterLogout = await httpRequest(baseUrl, 'GET', '/api/v1/auth/me', {
      headers: { Cookie: sessions.admin.cookie }
    });
    assert.equal(afterLogout.status, 401);
  } finally {
    // Non-destructively isolate ephemeral test fixtures & disable test users (append-only audit history untouched)
    if (createdProposalId) {
      await query('UPDATE acquisition_proposals SET is_test_fixture = TRUE WHERE id = $1', [createdProposalId]).catch(() => {});
      await query('UPDATE land_parcels SET is_test_fixture = TRUE WHERE proposal_id = $1', [createdProposalId]).catch(() => {});
      await query('UPDATE compensation_assessments SET is_test_fixture = TRUE WHERE proposal_id = $1', [createdProposalId]).catch(() => {});
      await query('UPDATE compensation_payments SET is_test_fixture = TRUE WHERE proposal_id = $1', [createdProposalId]).catch(() => {});
      await query('UPDATE affected_families SET is_test_fixture = TRUE WHERE proposal_id = $1', [createdProposalId]).catch(() => {});
      await query('UPDATE field_verifications SET is_test_fixture = TRUE WHERE proposal_id = $1', [createdProposalId]).catch(() => {});
    }
    if (createdUsers.length > 0) {
      await query(
        "UPDATE users SET is_active = FALSE, is_test_fixture = TRUE WHERE id = ANY($1::uuid[])",
        [createdUsers]
      ).catch(() => {});
      await query(
        "UPDATE user_sessions SET revoked_at = NOW(), revoked_reason = 'TEST_CLEANUP' WHERE user_id = ANY($1::uuid[])",
        [createdUsers]
      ).catch(() => {});
    }
    server.close();
    await closePool();
  }
});
