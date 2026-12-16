const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const { validateDbConfig } = require('../src/db/pool');
const { hashPassword, verifyPassword, SCRYPT_PARAMS } = require('../src/utils/password');
const {
  parseMoneyToPaise,
  paiseToDecimalString,
  sumMoneyStrings,
  compareMoneyStrings,
  parsePercentToBasisTenThousand,
  formatScaledPercent
} = require('../src/utils/money');
const {
  isValidIsoDate,
  diffDaysIso,
  addDaysIso,
  computeOperationalDeadlineStatus
} = require('../src/utils/dates');
const { validateGeoJsonGeometry } = require('../src/utils/geojson');
const { buildCsv, sanitizeCsvCell, UTF8_BOM } = require('../src/utils/csv');
const { validateFileBufferAndExtension } = require('../src/utils/multipart');
const { isTransitionAllowed, getAllowedNextStages, STAGES } = require('../src/config/workflow');
const { hasPermission } = require('../src/config/rbac');
const { computeAuditEventHash, verifyChainRecords } = require('../src/services/auditService');
const { validateAndSumOwnershipShares } = require('../src/services/parcelService');

test('1. DB config validator reports missing variables without exposing secrets', () => {
  assert.throws(
    () => validateDbConfig({ host: '', database: 'db', user: 'u', password: 'secret-value-never-shown' }),
    (err) => err.code === 'DB_CONFIG_MISSING' && !err.message.includes('secret-value-never-shown')
  );
  const ok = validateDbConfig({ host: 'localhost', database: 'db', user: 'u', password: 'pw' });
  assert.equal(ok.host, 'localhost');
});

test('2. Native scrypt password hashing uses N=131072, r=8, p=1, 64-byte key, constant-time verify', () => {
  assert.equal(SCRYPT_PARAMS.N, 131072);
  assert.equal(SCRYPT_PARAMS.r, 8);
  assert.equal(SCRYPT_PARAMS.p, 1);
  assert.equal(SCRYPT_PARAMS.keylen, 64);
  assert.equal(SCRYPT_PARAMS.saltBytes, 16);
  assert.equal(SCRYPT_PARAMS.maxmem, 256 * 1024 * 1024);

  const pw = `Test-${crypto.randomBytes(8).toString('hex')}`;
  const hash = hashPassword(pw);
  assert.match(hash, /^scrypt\$131072\$8\$1\$/);
  assert.equal(verifyPassword(pw, hash), true);
  assert.equal(verifyPassword(`${pw}-wrong`, hash), false);
  assert.equal(verifyPassword(pw, 'invalid-format'), false);
});

test('3. Exact BigInt paise money arithmetic avoids IEEE-754 float errors', () => {
  assert.equal(sumMoneyStrings(['0.10', '0.20']), '0.30');
  assert.equal(paiseToDecimalString(parseMoneyToPaise('14820000.5')), '14820000.50');
  assert.equal(compareMoneyStrings('100.01', '100.00'), 1);
  assert.throws(() => parseMoneyToPaise(10.5), /decimal string/);
  assert.throws(() => parseMoneyToPaise('-1.00'), /cannot be negative/);
  assert.throws(() => parseMoneyToPaise('0.00', { allowZero: false }), /greater than zero/);
});

test('4. Ownership shares must total exactly 100.0000%', () => {
  const scaled = parsePercentToBasisTenThousand('33.3333');
  assert.equal(formatScaledPercent(scaled), '33.3333');
  const valid = validateAndSumOwnershipShares([
    { ownerName: 'Owner A', sharePercent: '33.3333' },
    { ownerName: 'Owner B', sharePercent: '33.3333' },
    { ownerName: 'Owner C', sharePercent: '33.3334' }
  ]);
  assert.equal(valid.length, 3);
  assert.throws(
    () => validateAndSumOwnershipShares([{ ownerName: 'Owner A', sharePercent: '99.9999' }]),
    /100\.0000%/
  );
});

test('5. RBAC enforces least privilege (ADMIN no finance/audit edit, AUDITOR read-only)', () => {
  assert.equal(hasPermission('SYSTEM_ADMIN', 'users:manage'), true);
  assert.equal(hasPermission('SYSTEM_ADMIN', 'compensation:approve'), false);
  assert.equal(hasPermission('SYSTEM_ADMIN', 'payments:disburse'), false);
  assert.equal(hasPermission('SYSTEM_ADMIN', 'proposals:transition'), false);
  assert.equal(hasPermission('AUDITOR', 'audit:verify'), true);
  assert.equal(hasPermission('AUDITOR', 'proposals:create'), false);
  assert.equal(hasPermission('AUDITOR', 'payments:initiate'), false);
  assert.equal(hasPermission('FINANCE_OFFICER', 'compensation:verify'), true);
  assert.equal(hasPermission('FINANCE_OFFICER', 'compensation:approve'), false);
  assert.equal(hasPermission('REVIEWER_APPROVER', 'compensation:approve'), true);
  assert.equal(hasPermission('REVIEWER_APPROVER', 'compensation:verify'), false);
});

test('6. Canonical 20-stage transition matrix blocks out-of-order jumps and preserves court stay', () => {
  assert.equal(STAGES.length, 20);
  assert.equal(isTransitionAllowed('DRAFT', 'SUBMITTED'), true);
  assert.equal(isTransitionAllowed('DRAFT', 'AWARD_DECLARED'), false);
  assert.equal(isTransitionAllowed('SEC19_DECLARED', 'CLOSED'), false);
  assert.equal(isTransitionAllowed('CLOSED', 'DRAFT'), false);
  assert.deepEqual(getAllowedNextStages('STAYED_BY_COURT', 'SEC19_DECLARED')[0], 'SEC19_DECLARED');
  assert.equal(isTransitionAllowed('STAYED_BY_COURT', 'SEC19_DECLARED', 'SEC19_DECLARED'), true);
  assert.equal(isTransitionAllowed('STAYED_BY_COURT', 'AWARD_DECLARED', 'SEC19_DECLARED'), false);
});

test('7. Audit SHA-256 hash chain verification detects payload tampering', () => {
  const ts1 = '2026-12-16T10:00:00.000Z';
  const prev0 = '0'.repeat(64);
  const h1 = computeAuditEventHash({
    prevHash: prev0, actorId: null, actorUsername: 'u1', actorRole: 'SYSTEM_ADMIN',
    action: 'TEST_A', entityType: 'PROPOSAL', entityId: 'p1', requestId: 'r1',
    outcome: 'SUCCESS', beforeSnapshot: null, afterSnapshot: { stage: 'DRAFT' }, eventTsIso: ts1
  });
  const ts2 = '2026-12-16T10:01:00.000Z';
  const h2 = computeAuditEventHash({
    prevHash: h1, actorId: null, actorUsername: 'u2', actorRole: 'REVIEWER_APPROVER',
    action: 'TEST_B', entityType: 'PROPOSAL', entityId: 'p1', requestId: 'r2',
    outcome: 'SUCCESS', beforeSnapshot: { stage: 'DRAFT' }, afterSnapshot: { stage: 'SUBMITTED' }, eventTsIso: ts2
  });
  const rows = [
    { id: '1', seq_no: 1, prev_hash: prev0, event_hash: h1, actor_id: null, actor_username: 'u1', actor_role: 'SYSTEM_ADMIN', action: 'TEST_A', entity_type: 'PROPOSAL', entity_id: 'p1', request_id: 'r1', outcome: 'SUCCESS', before_snapshot: null, after_snapshot: { stage: 'DRAFT' }, event_ts_iso: ts1 },
    { id: '2', seq_no: 2, prev_hash: h1, event_hash: h2, actor_id: null, actor_username: 'u2', actor_role: 'REVIEWER_APPROVER', action: 'TEST_B', entity_type: 'PROPOSAL', entity_id: 'p1', request_id: 'r2', outcome: 'SUCCESS', before_snapshot: { stage: 'DRAFT' }, after_snapshot: { stage: 'SUBMITTED' }, event_ts_iso: ts2 }
  ];
  assert.equal(verifyChainRecords(rows).valid, true);
  const tampered = [rows[0], { ...rows[1], after_snapshot: { stage: 'CLOSED' } }];
  const res = verifyChainRecords(tampered);
  assert.equal(res.valid, false);
  assert.equal(res.brokenAtSeqNo, 2);
  assert.equal(res.reason, 'EVENT_HASH_MISMATCH');
});

test('8. GeoJSON validator accepts valid Polygon/MultiPolygon and rejects invalid/self-intersecting', () => {
  const valid = validateGeoJsonGeometry({
    type: 'Polygon',
    coordinates: [[[72.815, 19.382], [72.817, 19.382], [72.817, 19.380], [72.815, 19.380], [72.815, 19.382]]]
  });
  assert.equal(valid.spatialStorageNote, 'GEOJSON_JSONB_FALLBACK_NOT_POSTGIS');
  assert.ok(Number(valid.calculatedAreaSqm) > 10000);

  // Unclosed ring
  assert.throws(() => validateGeoJsonGeometry({
    type: 'Polygon',
    coordinates: [[[72.8, 19.3], [72.9, 19.3], [72.9, 19.4], [72.8, 19.4]]]
  }), /closed/);

  // Self-intersecting bowtie
  assert.throws(() => validateGeoJsonGeometry({
    type: 'Polygon',
    coordinates: [[[72.8, 19.3], [72.9, 19.4], [72.9, 19.3], [72.8, 19.4], [72.8, 19.3]]]
  }), /self-intersect/);

  // Out of range lat
  assert.throws(() => validateGeoJsonGeometry({
    type: 'Polygon',
    coordinates: [[[72.8, 95.0], [72.9, 95.0], [72.9, 96.0], [72.8, 95.0]]]
  }), /latitude/);

  // Mismatched bbox
  assert.throws(() => validateGeoJsonGeometry({
    type: 'Polygon',
    coordinates: [[[72.8, 19.3], [72.9, 19.3], [72.9, 19.4], [72.8, 19.4], [72.8, 19.3]]]
  }, [0, 0, 1, 1]), /bbox/);
});

test('9. File upload magic-byte signature validation and 10 MB size cap', () => {
  const validPdf = Buffer.from('%PDF-1.4\n%prototype\n');
  assert.equal(validateFileBufferAndExtension('sample.pdf', validPdf).mimeType, 'application/pdf');

  const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
  assert.equal(validateFileBufferAndExtension('photo.png', validPng).mimeType, 'image/png');

  const validJpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]);
  assert.equal(validateFileBufferAndExtension('photo.jpeg', validJpg).mimeType, 'image/jpeg');

  // Renamed executable / HTML disguised as PDF
  const fakePdf = Buffer.from('<html><script>alert(1)</script></html>');
  assert.throws(() => validateFileBufferAndExtension('evil.pdf', fakePdf), /signature/i);

  const exe = Buffer.from('MZfakeexe');
  assert.throws(() => validateFileBufferAndExtension('evil.exe', exe), /extension/i);

  // Oversize > 10 MB
  const big = Buffer.alloc(10 * 1024 * 1024 + 1, 0x25);
  assert.throws(() => validateFileBufferAndExtension('big.pdf', big), /10 MB/);
});

test('10. Operational date arithmetic and deadline status evaluation', () => {
  assert.equal(isValidIsoDate('2026-12-16'), true);
  assert.equal(isValidIsoDate('2026-02-30'), false);
  assert.equal(diffDaysIso('2026-12-16', '2026-12-26'), 10);
  assert.equal(addDaysIso('2026-12-28', 5), '2027-01-02');

  assert.equal(computeOperationalDeadlineStatus({ dueDate: '2026-12-10', today: '2026-12-16' }).status, 'OVERDUE');
  assert.equal(computeOperationalDeadlineStatus({ dueDate: '2026-12-18', today: '2026-12-16' }).status, 'DUE_SOON');
  assert.equal(computeOperationalDeadlineStatus({ dueDate: '2026-12-25', today: '2026-12-16' }).status, 'APPROACHING');
  assert.equal(computeOperationalDeadlineStatus({ dueDate: '2027-01-30', today: '2026-12-16' }).status, 'ON_TRACK');
  assert.equal(computeOperationalDeadlineStatus({ dueDate: '2026-12-10', isStayed: true, today: '2026-12-16' }).status, 'STAYED');
  assert.equal(computeOperationalDeadlineStatus({ dueDate: '2026-12-10', metDate: '2026-12-09', today: '2026-12-16' }).status, 'MET');
});

test('11. CSV builder includes UTF-8 BOM, CRLF, Hindi text, and formula neutralization', () => {
  assert.equal(sanitizeCsvCell('=1+1'), `"'=1+1"`);
  assert.equal(sanitizeCsvCell('+cmd'), `"'+cmd"`);
  assert.equal(sanitizeCsvCell('-5'), `"'-5"`);
  assert.equal(sanitizeCsvCell('@sum'), `"'@sum"`);
  assert.equal(sanitizeCsvCell('\t=1'), `"' =1"`.replace(' ', '\t'));
  const csv = buildCsv(['शीर्षक', 'मान'], [['नवघर भूखंड', '=HYPERLINK("http://x")']]);
  assert.equal(csv.startsWith(UTF8_BOM), true);
  assert.ok(csv.includes('\r\n'));
  assert.ok(csv.includes('नवघर भूखंड'));
  assert.ok(csv.includes(`"'=HYPERLINK(""http://x"")"`));
});
