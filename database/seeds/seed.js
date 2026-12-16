/**
 * NLAMS Idempotent Fictional Demo Seed Script.
 * All names, parcels, projects, amounts, and events are FICTITIOUS DEMO DATA.
 *
 * SECURITY: Never hardcodes user passwords.
 * Demo accounts are created/updated ONLY when DEMO_USER_PASSWORD is set in env
 * (minimum 10 characters). If absent, reference and fictional domain data are
 * seeded safely and a setup instruction is printed.
 */

const crypto = require('node:crypto');

// Load backend/.env via backend config (avoids module resolution outside backend/node_modules)
require('../../backend/src/config/env');

const { withTransaction, closePool } = require('../../backend/src/db/pool');
const { ROLES, PERMISSIONS, ROLE_PERMISSION_MAP } = require('../../backend/src/config/rbac');
const { hashPassword } = require('../../backend/src/utils/password');
const { validateGeoJsonGeometry } = require('../../backend/src/utils/geojson');
const { canonicalizeSnapshot, computeAuditEventHash } = require('../../backend/src/services/auditService');

// Fixed deterministic IDs for idempotency across repeat runs
const DEMO_USERS = [
  {
    username: 'demo_admin',
    email: 'admin.demo@nlams.example.invalid',
    fullName: 'Aarav Kulkarni (Demo Admin)',
    roleCode: 'SYSTEM_ADMIN',
    scopeLevel: 'NATIONAL',
    stateCode: null,
    districtName: null,
    agencyName: null
  },
  {
    username: 'demo_agency',
    email: 'agency.demo@nlams.example.invalid',
    fullName: 'Meera Deshmukh (Demo Agency)',
    roleCode: 'PROPOSING_AGENCY',
    scopeLevel: 'AGENCY',
    stateCode: 'MH',
    districtName: null,
    agencyName: 'Western Corridor Demo Agency (MoRTH Sim)'
  },
  {
    username: 'demo_officer',
    email: 'officer.demo@nlams.example.invalid',
    fullName: 'Vikram Joshi (Demo CALA Officer)',
    roleCode: 'ACQUISITION_OFFICER',
    scopeLevel: 'DISTRICT',
    stateCode: 'MH',
    districtName: 'Thane',
    agencyName: null
  },
  {
    username: 'demo_field',
    email: 'field.demo@nlams.example.invalid',
    fullName: 'Sunita Sawant (Demo Field Officer)',
    roleCode: 'FIELD_OFFICER',
    scopeLevel: 'DISTRICT',
    stateCode: 'MH',
    districtName: 'Thane',
    agencyName: null
  },
  {
    username: 'demo_finance',
    email: 'finance.demo@nlams.example.invalid',
    fullName: 'Rohan Nair (Demo Finance Officer)',
    roleCode: 'FINANCE_OFFICER',
    scopeLevel: 'NATIONAL',
    stateCode: null,
    districtName: null,
    agencyName: null
  },
  {
    username: 'demo_reviewer',
    email: 'reviewer.demo@nlams.example.invalid',
    fullName: 'Ananya Verma (Demo Reviewer)',
    roleCode: 'REVIEWER_APPROVER',
    scopeLevel: 'NATIONAL',
    stateCode: null,
    districtName: null,
    agencyName: null
  },
  {
    username: 'demo_auditor',
    email: 'auditor.demo@nlams.example.invalid',
    fullName: 'Kabir Mehta (Demo Auditor)',
    roleCode: 'AUDITOR',
    scopeLevel: 'NATIONAL',
    stateCode: null,
    districtName: null,
    agencyName: null
  }
];

const DEMO_PROPOSALS = [
  {
    proposalCode: 'NLAMS-DEMO-PROP-2026-001',
    projectName: 'Western Dedicated Freight Corridor (Thane-Palghar Expressway Connector)',
    sponsoringMinistry: 'morth',
    proposingAgency: 'Western Corridor Demo Agency (MoRTH Sim)',
    stateCode: 'MH',
    districtName: 'Thane',
    acquisitionCategory: 'linear',
    urgencyFlag: false,
    publicPurpose:
      'Fictitious prototype corridor linking Navghar and Chinchoti sample parcels (Vasai, Thane) for workflow demonstration only.',
    estimatedBudgetInr: '4805000000.00',
    agriAreaHa: '184.5000',
    govtAreaHa: '42.8000',
    forestAreaHa: '16.2000',
    affectedPlotsCount: 6,
    estimatedPafTotal: 6,
    estimatedScstPaf: 1,
    rrColonyProvision: 'model-colony',
    stage: 'SEC19_DECLARED',
    profileCode: 'MH-DEMO'
  },
  {
    proposalCode: 'NLAMS-DEMO-PROP-2026-002',
    projectName: 'Ganga Link Corridor Sample Phase-2 (Fictitious Demo)',
    sponsoringMinistry: 'railways',
    proposingAgency: 'Eastern Link Demo Authority',
    stateCode: 'UP',
    districtName: 'Varanasi',
    acquisitionCategory: 'linear',
    urgencyFlag: false,
    publicPurpose:
      'Fictitious Uttar Pradesh rail link corridor sample for multi-state dashboard and scope testing.',
    estimatedBudgetInr: '1250000000.00',
    agriAreaHa: '92.4000',
    govtAreaHa: '14.6000',
    forestAreaHa: '0.0000',
    affectedPlotsCount: 2,
    estimatedPafTotal: 3,
    estimatedScstPaf: 0,
    rrColonyProvision: 'lump-sum',
    stage: 'SIA_IN_PROGRESS',
    profileCode: 'UP-DEMO'
  },
  {
    proposalCode: 'NLAMS-DEMO-PROP-2026-003',
    projectName: 'Sambalpur Greenfield Mineral Link Sample (Fictitious Demo)',
    sponsoringMinistry: 'coal',
    proposingAgency: 'Odisha Corridor Demo Authority',
    stateCode: 'OD',
    districtName: 'Sambalpur',
    acquisitionCategory: 'nonlinear',
    urgencyFlag: false,
    publicPurpose:
      'Fictitious Odisha industrial logistics park sample demonstrating multi-state tracking and operational deadlines.',
    estimatedBudgetInr: '960000000.00',
    agriAreaHa: '60.0000',
    govtAreaHa: '28.5000',
    forestAreaHa: '12.0000',
    affectedPlotsCount: 2,
    estimatedPafTotal: 2,
    estimatedScstPaf: 1,
    rrColonyProvision: 'model-colony',
    stage: 'SEC11_PRELIM_NOTIFIED',
    profileCode: 'OD-DEMO'
  }
];

const DEMO_OWNERS = [
  { ownerCode: 'OWN-DEMO-409A-1', fullName: 'Smt. Shakuntala Patil', ownerType: 'INDIVIDUAL', contactMasked: 'XXXX-DEMO-01' },
  { ownerCode: 'OWN-DEMO-409A-2', fullName: 'Shri Mahesh Patil (Demo Co-owner)', ownerType: 'INDIVIDUAL', contactMasked: 'XXXX-DEMO-02' },
  { ownerCode: 'OWN-DEMO-409A-3', fullName: 'Smt. Rekha Patil (Demo Co-owner)', ownerType: 'INDIVIDUAL', contactMasked: 'XXXX-DEMO-03' },
  { ownerCode: 'OWN-DEMO-409B-1', fullName: 'Shri Ramchandra G. Mhatre', ownerType: 'INDIVIDUAL', contactMasked: 'XXXX-DEMO-04' },
  { ownerCode: 'OWN-DEMO-410-1', fullName: 'Tribal Co-operative Society (Demo)', ownerType: 'COOPERATIVE', contactMasked: 'XXXX-DEMO-05' },
  { ownerCode: 'OWN-DEMO-411-1', fullName: 'Shri Ganesh Narayan Raut', ownerType: 'INDIVIDUAL', contactMasked: 'XXXX-DEMO-06' },
  { ownerCode: 'OWN-DEMO-412-1', fullName: 'Gram Panchayat Forest Land (Demo)', ownerType: 'GOVERNMENT', contactMasked: 'N/A' },
  { ownerCode: 'OWN-DEMO-413-1', fullName: 'Shri Prakash V. Bhoir (Demo)', ownerType: 'INDIVIDUAL', contactMasked: 'XXXX-DEMO-08' },
  { ownerCode: 'OWN-DEMO-UP-1', fullName: 'Shri Devendra Tiwari (Demo)', ownerType: 'INDIVIDUAL', contactMasked: 'XXXX-DEMO-09' },
  { ownerCode: 'OWN-DEMO-UP-2', fullName: 'Smt. Kavita Yadav (Demo)', ownerType: 'INDIVIDUAL', contactMasked: 'XXXX-DEMO-10' },
  { ownerCode: 'OWN-DEMO-OD-1', fullName: 'Shri Santosh Mohanty (Demo)', ownerType: 'INDIVIDUAL', contactMasked: 'XXXX-DEMO-11' },
  { ownerCode: 'OWN-DEMO-OD-2', fullName: 'Odisha Demo Village Commons', ownerType: 'GOVERNMENT', contactMasked: 'N/A' }
];

// Coordinates in WGS 84 [lon, lat] around Vasai (19.38N, 72.82E), Varanasi, and Sambalpur (fictitious)
const DEMO_PARCELS = [
  {
    parcelCode: '409A',
    proposalCode: 'NLAMS-DEMO-PROP-2026-001',
    khasraNumber: '142/3',
    villageName: 'Navghar',
    talukaName: 'Vasai',
    districtName: 'Thane',
    stateCode: 'MH',
    landType: 'AGRICULTURAL_PRIVATE',
    recordedAreaSqm: '24000.00',
    svgPathId: '409A',
    acquisitionStatus: 'Compensation Paid',
    badgeClass: 'badge-green',
    possessionStatus: 'POSSESSION_TAKEN',
    possessionDate: '2026-08-18',
    illustrativeAmountInr: '14820000.00',
    displayAmountNote: '₹ 1,48,20,000',
    rorRef: 'ROR-MH-VAS-142-3-DEMO',
    khataNumber: 'KH-101',
    landClassification: 'Irrigated Agricultural (Demo)',
    verificationStatus: 'VERIFIED',
    geom: {
      type: 'Polygon',
      coordinates: [[[72.8150, 19.3820], [72.8172, 19.3821], [72.8174, 19.3809], [72.8152, 19.3808], [72.8150, 19.3820]]]
    },
    shares: [
      { ownerCode: 'OWN-DEMO-409A-1', sharePercent: '50.0000', note: 'Primary recorded holder (demo)' },
      { ownerCode: 'OWN-DEMO-409A-2', sharePercent: '25.0000', note: 'Co-owner (demo)' },
      { ownerCode: 'OWN-DEMO-409A-3', sharePercent: '25.0000', note: 'Co-owner (demo)' }
    ]
  },
  {
    parcelCode: '409B',
    proposalCode: 'NLAMS-DEMO-PROP-2026-001',
    khasraNumber: '142/4',
    villageName: 'Navghar',
    talukaName: 'Vasai',
    districtName: 'Thane',
    stateCode: 'MH',
    landType: 'AGRICULTURAL_PRIVATE',
    recordedAreaSqm: '18000.00',
    svgPathId: '409B',
    acquisitionStatus: 'Sec 19 Notice Issued',
    badgeClass: 'badge-saffron',
    possessionStatus: 'PENDING_VERIFICATION',
    possessionDate: null,
    illustrativeAmountInr: '11250000.00',
    displayAmountNote: '₹ 1,12,50,000 (Award Drafted — Illustrative)',
    rorRef: 'ROR-MH-VAS-142-4-DEMO',
    khataNumber: 'KH-102',
    landClassification: 'Agricultural (Demo)',
    verificationStatus: 'VERIFIED',
    geom: {
      type: 'Polygon',
      coordinates: [[[72.8172, 19.3821], [72.8190, 19.3823], [72.8191, 19.3812], [72.8174, 19.3809], [72.8172, 19.3821]]]
    },
    shares: [{ ownerCode: 'OWN-DEMO-409B-1', sharePercent: '100.0000', note: 'Sole holder (demo)' }]
  },
  {
    parcelCode: '410',
    proposalCode: 'NLAMS-DEMO-PROP-2026-001',
    khasraNumber: '143/1',
    villageName: 'Chinchoti',
    talukaName: 'Vasai',
    districtName: 'Thane',
    stateCode: 'MH',
    landType: 'COOPERATIVE_COMMUNITY',
    recordedAreaSqm: '31000.00',
    svgPathId: '410',
    acquisitionStatus: 'Court Stay / Disputed',
    badgeClass: 'badge-rejected',
    possessionStatus: 'STAYED',
    possessionDate: null,
    illustrativeAmountInr: '19440000.00',
    displayAmountNote: '₹ 1,94,40,000 (Disputed — Illustrative)',
    rorRef: 'ROR-MH-CHI-143-1-DEMO',
    khataNumber: 'KH-103',
    landClassification: 'Community Cooperative Land (Demo)',
    verificationStatus: 'DISCREPANCY_FOUND',
    geom: {
      type: 'Polygon',
      coordinates: [[[72.8190, 19.3823], [72.8213, 19.3825], [72.8215, 19.3812], [72.8191, 19.3812], [72.8190, 19.3823]]]
    },
    shares: [{ ownerCode: 'OWN-DEMO-410-1', sharePercent: '100.0000', note: 'Cooperative society (demo)' }]
  },
  {
    parcelCode: '411',
    proposalCode: 'NLAMS-DEMO-PROP-2026-001',
    khasraNumber: '144/2',
    villageName: 'Chinchoti',
    talukaName: 'Vasai',
    districtName: 'Thane',
    stateCode: 'MH',
    landType: 'AGRICULTURAL_PRIVATE',
    recordedAreaSqm: '45000.00',
    svgPathId: '411',
    acquisitionStatus: 'Compensation Disbursed',
    badgeClass: 'badge-green',
    possessionStatus: 'POSSESSION_TAKEN',
    possessionDate: '2026-09-02',
    illustrativeAmountInr: '28560000.00',
    displayAmountNote: '₹ 2,85,60,000 (Disbursed — Illustrative)',
    rorRef: 'ROR-MH-CHI-144-2-DEMO',
    khataNumber: 'KH-104',
    landClassification: 'Agricultural (Demo)',
    verificationStatus: 'VERIFIED',
    geom: {
      type: 'Polygon',
      coordinates: [[[72.8213, 19.3825], [72.8240, 19.3827], [72.8242, 19.3813], [72.8215, 19.3812], [72.8213, 19.3825]]]
    },
    shares: [{ ownerCode: 'OWN-DEMO-411-1', sharePercent: '100.0000', note: 'Sole holder (demo)' }]
  },
  {
    parcelCode: '412',
    proposalCode: 'NLAMS-DEMO-PROP-2026-001',
    khasraNumber: '145/1A',
    villageName: 'Navghar',
    talukaName: 'Vasai',
    districtName: 'Thane',
    stateCode: 'MH',
    landType: 'GOVERNMENT_FOREST',
    recordedAreaSqm: '29000.00',
    svgPathId: '412',
    acquisitionStatus: 'Possession Taken',
    badgeClass: 'badge-green',
    possessionStatus: 'POSSESSION_TAKEN',
    possessionDate: '2026-07-22',
    illustrativeAmountInr: '0.00',
    displayAmountNote: 'Inter-Departmental Transfer',
    rorRef: 'ROR-MH-NAV-145-1A-DEMO',
    khataNumber: 'KH-105',
    landClassification: 'Gram Panchayat Forest (Demo)',
    verificationStatus: 'VERIFIED',
    geom: {
      type: 'Polygon',
      coordinates: [[[72.8152, 19.3808], [72.8174, 19.3809], [72.8176, 19.3794], [72.8154, 19.3793], [72.8152, 19.3808]]]
    },
    shares: [{ ownerCode: 'OWN-DEMO-412-1', sharePercent: '100.0000', note: 'Local body / revenue record (demo)' }]
  },
  {
    parcelCode: '413',
    proposalCode: 'NLAMS-DEMO-PROP-2026-001',
    khasraNumber: '145/2',
    villageName: 'Chinchoti',
    talukaName: 'Vasai',
    districtName: 'Thane',
    stateCode: 'MH',
    landType: 'AGRICULTURAL_PRIVATE',
    recordedAreaSqm: '22000.00',
    svgPathId: '413',
    acquisitionStatus: 'Pending Survey & Hearing',
    badgeClass: 'badge-saffron',
    possessionStatus: 'NOT_TAKEN',
    possessionDate: null,
    illustrativeAmountInr: '13640000.00',
    displayAmountNote: '₹ 1,36,40,000 (Illustrative Estimate)',
    rorRef: 'ROR-MH-CHI-145-2-DEMO',
    khataNumber: 'KH-106',
    landClassification: 'Agricultural (Demo)',
    verificationStatus: 'UNVERIFIED',
    geom: {
      type: 'Polygon',
      coordinates: [[[72.8174, 19.3809], [72.8191, 19.3812], [72.8194, 19.3796], [72.8176, 19.3794], [72.8174, 19.3809]]]
    },
    shares: [{ ownerCode: 'OWN-DEMO-413-1', sharePercent: '100.0000', note: 'Sole holder (demo)' }]
  },
  {
    parcelCode: 'UP-201',
    proposalCode: 'NLAMS-DEMO-PROP-2026-002',
    khasraNumber: '88/1',
    villageName: 'Kashi Demo Village',
    talukaName: 'Pindra',
    districtName: 'Varanasi',
    stateCode: 'UP',
    landType: 'AGRICULTURAL_PRIVATE',
    recordedAreaSqm: '32000.00',
    svgPathId: null,
    acquisitionStatus: 'SIA In Progress',
    badgeClass: 'badge-blue',
    possessionStatus: 'NOT_TAKEN',
    possessionDate: null,
    illustrativeAmountInr: '9800000.00',
    displayAmountNote: '₹ 98,00,000 (Illustrative Estimate)',
    rorRef: 'ROR-UP-VAR-88-1-DEMO',
    khataNumber: 'KH-201',
    landClassification: 'Agricultural (Demo)',
    verificationStatus: 'UNVERIFIED',
    geom: {
      type: 'Polygon',
      coordinates: [[[82.9710, 25.3180], [82.9732, 25.3180], [82.9732, 25.3168], [82.9710, 25.3168], [82.9710, 25.3180]]]
    },
    shares: [{ ownerCode: 'OWN-DEMO-UP-1', sharePercent: '100.0000', note: 'Demo owner' }]
  },
  {
    parcelCode: 'UP-202',
    proposalCode: 'NLAMS-DEMO-PROP-2026-002',
    khasraNumber: '88/2',
    villageName: 'Kashi Demo Village',
    talukaName: 'Pindra',
    districtName: 'Varanasi',
    stateCode: 'UP',
    landType: 'AGRICULTURAL_PRIVATE',
    recordedAreaSqm: '21500.00',
    svgPathId: null,
    acquisitionStatus: 'SIA In Progress',
    badgeClass: 'badge-blue',
    possessionStatus: 'NOT_TAKEN',
    possessionDate: null,
    illustrativeAmountInr: '6400000.00',
    displayAmountNote: '₹ 64,00,000 (Illustrative Estimate)',
    rorRef: 'ROR-UP-VAR-88-2-DEMO',
    khataNumber: 'KH-202',
    landClassification: 'Agricultural (Demo)',
    verificationStatus: 'UNVERIFIED',
    geom: {
      type: 'Polygon',
      coordinates: [[[82.9732, 25.3180], [82.9750, 25.3180], [82.9750, 25.3168], [82.9732, 25.3168], [82.9732, 25.3180]]]
    },
    shares: [{ ownerCode: 'OWN-DEMO-UP-2', sharePercent: '100.0000', note: 'Demo owner' }]
  },
  {
    parcelCode: 'OD-301',
    proposalCode: 'NLAMS-DEMO-PROP-2026-003',
    khasraNumber: '21/4',
    villageName: 'Hirakud Sample',
    talukaName: 'Sambalpur Sadar',
    districtName: 'Sambalpur',
    stateCode: 'OD',
    landType: 'AGRICULTURAL_PRIVATE',
    recordedAreaSqm: '41000.00',
    svgPathId: null,
    acquisitionStatus: 'Sec 11 Notified (Demo)',
    badgeClass: 'badge-saffron',
    possessionStatus: 'NOT_TAKEN',
    possessionDate: null,
    illustrativeAmountInr: '11200000.00',
    displayAmountNote: '₹ 1,12,00,000 (Illustrative Estimate)',
    rorRef: 'ROR-OD-SAM-21-4-DEMO',
    khataNumber: 'KH-301',
    landClassification: 'Dry Agricultural (Demo)',
    verificationStatus: 'VERIFIED',
    geom: {
      type: 'Polygon',
      coordinates: [[[83.9700, 21.4660], [83.9724, 21.4660], [83.9724, 21.4646], [83.9700, 21.4646], [83.9700, 21.4660]]]
    },
    shares: [{ ownerCode: 'OWN-DEMO-OD-1', sharePercent: '100.0000', note: 'Demo owner' }]
  },
  {
    parcelCode: 'OD-302',
    proposalCode: 'NLAMS-DEMO-PROP-2026-003',
    khasraNumber: '21/5',
    villageName: 'Hirakud Sample',
    talukaName: 'Sambalpur Sadar',
    districtName: 'Sambalpur',
    stateCode: 'OD',
    landType: 'GOVERNMENT_REVENUE',
    recordedAreaSqm: '26000.00',
    svgPathId: null,
    acquisitionStatus: 'Sec 11 Notified (Demo)',
    badgeClass: 'badge-saffron',
    possessionStatus: 'NOT_TAKEN',
    possessionDate: null,
    illustrativeAmountInr: '0.00',
    displayAmountNote: 'Inter-Departmental Transfer',
    rorRef: 'ROR-OD-SAM-21-5-DEMO',
    khataNumber: 'KH-302',
    landClassification: 'Revenue Commons (Demo)',
    verificationStatus: 'VERIFIED',
    geom: {
      type: 'Polygon',
      coordinates: [[[83.9724, 21.4660], [83.9742, 21.4660], [83.9742, 21.4646], [83.9724, 21.4646], [83.9724, 21.4660]]]
    },
    shares: [{ ownerCode: 'OWN-DEMO-OD-2', sharePercent: '100.0000', note: 'Demo commons' }]
  }
];

async function runSeed({
  demoPassword = process.env.DEMO_USER_PASSWORD,
  logger = console.log,
  closeWhenDone = false
} = {}) {
  const hasValidDemoPassword = typeof demoPassword === 'string' && demoPassword.length >= 10;

  // Pre-hash passwords outside the DB transaction so locks aren't held during scrypt
  const preHashedUsers = new Map();
  if (hasValidDemoPassword) {
    logger('[seed] Hashing passwords for 7 demo accounts with native crypto.scrypt (N=131072)...');
    for (const u of DEMO_USERS) {
      preHashedUsers.set(u.username, hashPassword(demoPassword));
    }
  } else {
    logger(
      '[seed] DEMO_USER_PASSWORD is not set (or shorter than 10 chars). Skipping demo user account creation. Set DEMO_USER_PASSWORD in backend/.env and re-run npm run db:seed to create the 7 demo accounts.'
    );
  }

  try {
    const stats = await withTransaction(async (client) => {
      // 1. Roles
      for (const role of ROLES) {
        await client.query(
          `INSERT INTO roles (code, name, description, is_system_role)
           VALUES ($1, $2, $3, TRUE)
           ON CONFLICT (code) DO UPDATE
             SET name = EXCLUDED.name, description = EXCLUDED.description`,
          [role.code, role.name, role.description]
        );
      }

      // 2. Permissions & Role-Permissions
      for (const perm of PERMISSIONS) {
        await client.query(
          `INSERT INTO permissions (code, description, module)
           VALUES ($1, $2, $3)
           ON CONFLICT (code) DO UPDATE
             SET description = EXCLUDED.description, module = EXCLUDED.module`,
          [perm.code, perm.description, perm.module]
        );
      }
      for (const [roleCode, permCodes] of Object.entries(ROLE_PERMISSION_MAP)) {
        for (const permCode of permCodes) {
          await client.query(
            `INSERT INTO role_permissions (role_code, permission_code)
             VALUES ($1, $2)
             ON CONFLICT (role_code, permission_code) DO NOTHING`,
            [roleCode, permCode]
          );
        }
      }

      // 3. Demo Users (only when DEMO_USER_PASSWORD is configured)
      const userIdByUsername = new Map();
      if (hasValidDemoPassword) {
        for (const u of DEMO_USERS) {
          const res = await client.query(
            `INSERT INTO users (
               username, email, full_name, password_hash, role_code,
               scope_level, state_code, district_name, agency_name, is_active, is_demo
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE, TRUE)
             ON CONFLICT (username) DO UPDATE SET
               email = EXCLUDED.email,
               full_name = EXCLUDED.full_name,
               password_hash = EXCLUDED.password_hash,
               role_code = EXCLUDED.role_code,
               scope_level = EXCLUDED.scope_level,
               state_code = EXCLUDED.state_code,
               district_name = EXCLUDED.district_name,
               agency_name = EXCLUDED.agency_name,
               is_active = TRUE
             RETURNING id`,
            [
              u.username,
              u.email,
              u.fullName,
              preHashedUsers.get(u.username),
              u.roleCode,
              u.scopeLevel,
              u.stateCode,
              u.districtName,
              u.agencyName
            ]
          );
          userIdByUsername.set(u.username, res.rows[0].id);
        }
      } else {
        const existingUsers = await client.query(
          'SELECT id, username FROM users WHERE username = ANY($1::text[])',
          [DEMO_USERS.map((u) => u.username)]
        );
        for (const r of existingUsers.rows) userIdByUsername.set(r.username, r.id);
      }

      const officerId = userIdByUsername.get('demo_officer') || null;
      const financeId = userIdByUsername.get('demo_finance') || null;
      const reviewerId = userIdByUsername.get('demo_reviewer') || null;
      const fieldId = userIdByUsername.get('demo_field') || null;
      const agencyId = userIdByUsername.get('demo_agency') || null;

      // 4. Jurisdiction Rule Profiles (honestly marked pending D4 review)
      const profiles = [
        ['MH', 'MH-DEMO', 'Maharashtra Demo Profile (Pending D4 Review)', 'No automated statutory formulas enabled; manual entries only.'],
        ['UP', 'UP-DEMO', 'Uttar Pradesh Demo Profile (Pending D4 Review)', 'No automated statutory formulas enabled; manual entries only.'],
        ['OD', 'OD-DEMO', 'Odisha Demo Profile (Pending D4 Review)', 'No automated statutory formulas enabled; manual entries only.']
      ];
      const profileIdByCode = new Map();
      for (const [stateCode, profileCode, label, note] of profiles) {
        const res = await client.query(
          `INSERT INTO jurisdiction_rule_profiles (state_code, profile_code, label, statutory_basis_note, verification_status)
           VALUES ($1, $2, $3, $4, 'UNVERIFIED_PENDING_D4_REVIEW')
           ON CONFLICT (profile_code) DO UPDATE SET label = EXCLUDED.label
           RETURNING id`,
          [stateCode, profileCode, label, note]
        );
        profileIdByCode.set(profileCode, res.rows[0].id);
      }

      // 5. Proposals (3 fictitious projects across MH, UP, OD)
      const proposalIdByCode = new Map();
      for (const p of DEMO_PROPOSALS) {
        const res = await client.query(
          `INSERT INTO acquisition_proposals (
             proposal_code, project_name, sponsoring_ministry, proposing_agency,
             state_code, district_name, acquisition_category, urgency_flag, public_purpose,
             estimated_budget_inr, agri_area_ha, govt_area_ha, forest_area_ha,
             affected_plots_count, estimated_paf_total, estimated_scst_paf, rr_colony_provision,
             stage, jurisdiction_profile_id, data_origin, created_by, updated_by
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,'FICTITIOUS_DEMO',$20,$21)
           ON CONFLICT (proposal_code) DO UPDATE SET
             jurisdiction_profile_id = EXCLUDED.jurisdiction_profile_id,
             created_by = COALESCE(acquisition_proposals.created_by, EXCLUDED.created_by)
           RETURNING id`,
          [
            p.proposalCode, p.projectName, p.sponsoringMinistry, p.proposingAgency,
            p.stateCode, p.districtName, p.acquisitionCategory, p.urgencyFlag, p.publicPurpose,
            p.estimatedBudgetInr, p.agriAreaHa, p.govtAreaHa, p.forestAreaHa,
            p.affectedPlotsCount, p.estimatedPafTotal, p.estimatedScstPaf, p.rrColonyProvision,
            p.stage, profileIdByCode.get(p.profileCode), agencyId || officerId, officerId
          ]
        );
        const proposalId = res.rows[0].id;
        proposalIdByCode.set(p.proposalCode, proposalId);

        // Initial stage transition (only if none exists yet)
        const txCheck = await client.query(
          'SELECT count(*)::int AS cnt FROM proposal_stage_transitions WHERE proposal_id = $1',
          [proposalId]
        );
        if (txCheck.rows[0].cnt === 0) {
          await client.query(
            `INSERT INTO proposal_stage_transitions (proposal_id, from_stage, to_stage, reason, actor_id, actor_role, request_id)
             VALUES ($1, NULL, $2, $3, $4, $5, 'seed-init')`,
            [proposalId, p.stage, 'Fictitious demo baseline record seeded (not an official filing).', officerId, officerId ? 'ACQUISITION_OFFICER' : 'SEED']
          );
        }
      }

      // 6. Land Owners
      const ownerIdByCode = new Map();
      for (const o of DEMO_OWNERS) {
        const res = await client.query(
          `INSERT INTO land_owners (owner_code, full_name, owner_type, contact_masked, is_demo)
           VALUES ($1, $2, $3, $4, TRUE)
           ON CONFLICT (owner_code) DO UPDATE SET full_name = EXCLUDED.full_name
           RETURNING id`,
          [o.ownerCode, o.fullName, o.ownerType, o.contactMasked]
        );
        ownerIdByCode.set(o.ownerCode, res.rows[0].id);
      }

      // 7. Land Parcels, Versioned Land Records & Ownership Shares (100.0000%)
      const parcelIdByCode = new Map();
      for (const pcl of DEMO_PARCELS) {
        const proposalId = proposalIdByCode.get(pcl.proposalCode);
        const validated = validateGeoJsonGeometry(pcl.geom);
        const res = await client.query(
          `INSERT INTO land_parcels (
             parcel_code, proposal_id, khasra_number, village_name, taluka_name,
             district_name, state_code, land_type, recorded_area_sqm,
             calculated_geom_area_sqm, area_calculation_method, geojson_geom, bbox,
             svg_path_id, acquisition_status, badge_class, possession_status, possession_date,
             illustrative_amount_inr, display_amount_note, spatial_storage_note, is_demo
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,TRUE)
           ON CONFLICT (parcel_code) DO UPDATE SET
             svg_path_id = EXCLUDED.svg_path_id,
             geojson_geom = EXCLUDED.geojson_geom,
             bbox = EXCLUDED.bbox,
             calculated_geom_area_sqm = EXCLUDED.calculated_geom_area_sqm
           RETURNING id`,
          [
            pcl.parcelCode, proposalId, pcl.khasraNumber, pcl.villageName, pcl.talukaName,
            pcl.districtName, pcl.stateCode, pcl.landType, pcl.recordedAreaSqm,
            validated.calculatedAreaSqm, validated.areaCalculationMethod,
            JSON.stringify(validated.geometry), JSON.stringify(validated.bbox),
            pcl.svgPathId, pcl.acquisitionStatus, pcl.badgeClass, pcl.possessionStatus,
            pcl.possessionDate, pcl.illustrativeAmountInr, pcl.displayAmountNote,
            validated.spatialStorageNote
          ]
        );
        const parcelId = res.rows[0].id;
        parcelIdByCode.set(pcl.parcelCode, parcelId);

        // Insert initial land record version 1 if none exists
        const lrExisting = await client.query(
          'SELECT id FROM land_records WHERE parcel_id = $1 AND version_no = 1',
          [parcelId]
        );
        let landRecordId;
        if (lrExisting.rows.length === 0) {
          const lrIns = await client.query(
            `INSERT INTO land_records (
               parcel_id, version_no, is_current, ror_reference, khata_number,
               land_classification, recorded_area_sqm, encumbrance_note,
               verification_source, verification_status, verified_by, verified_at, created_by, notes, is_demo
             )
             VALUES ($1, 1, TRUE, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, TRUE)
             RETURNING id`,
            [
              parcelId, pcl.rorRef, pcl.khataNumber, pcl.landClassification, pcl.recordedAreaSqm,
              pcl.parcelCode === '410' ? 'Simulated dispute / stay order pending review (fictitious).' : 'No encumbrance recorded (fictitious demo).',
              'Fictitious Seed RoR Entry (Mock)',
              pcl.verificationStatus,
              pcl.verificationStatus === 'VERIFIED' ? reviewerId : null,
              pcl.verificationStatus === 'VERIFIED' && reviewerId ? new Date().toISOString() : null,
              officerId,
              'Fictitious prototype baseline land record.',
            ]
          );
          landRecordId = lrIns.rows[0].id;
        } else {
          landRecordId = lrExisting.rows[0].id;
        }

        for (const share of pcl.shares) {
          await client.query(
            `INSERT INTO parcel_ownership_shares (land_record_id, owner_id, share_percent, ownership_note)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (land_record_id, owner_id) DO NOTHING`,
            [landRecordId, ownerIdByCode.get(share.ownerCode), share.sharePercent, share.note]
          );
        }
      }

      // 8. Compensation Assessments (illustrative manual amounts — no statutory formula!)
      const assessments = [
        {
          code: 'COMP-DEMO-409A',
          parcelCode: '409A',
          proposalCode: 'NLAMS-DEMO-PROP-2026-001',
          status: 'APPROVED',
          total: '14820000.00',
          components: [{ label: 'Illustrative Manual Component A (Demo)', amountInr: '14820000.00', note: 'Manual mock value — not a statutory formula' }],
          verified: true,
          approved: true
        },
        {
          code: 'COMP-DEMO-411',
          parcelCode: '411',
          proposalCode: 'NLAMS-DEMO-PROP-2026-001',
          status: 'APPROVED',
          total: '28560000.00',
          components: [{ label: 'Illustrative Manual Component A (Demo)', amountInr: '28560000.00', note: 'Manual mock value — not a statutory formula' }],
          verified: true,
          approved: true
        },
        {
          code: 'COMP-DEMO-409B',
          parcelCode: '409B',
          proposalCode: 'NLAMS-DEMO-PROP-2026-001',
          status: 'FINANCE_VERIFIED',
          total: '11250000.00',
          components: [{ label: 'Illustrative Draft Valuation (Demo)', amountInr: '11250000.00', note: 'Pending Reviewer approval' }],
          verified: true,
          approved: false
        },
        {
          code: 'COMP-DEMO-413',
          parcelCode: '413',
          proposalCode: 'NLAMS-DEMO-PROP-2026-001',
          status: 'DRAFT',
          total: '13640000.00',
          components: [{ label: 'Illustrative Preliminary Entry (Demo)', amountInr: '13640000.00', note: 'Pending Finance verification' }],
          verified: false,
          approved: false
        }
      ];

      const assessmentIdByCode = new Map();
      for (const a of assessments) {
        const parcelId = parcelIdByCode.get(a.parcelCode);
        const proposalId = proposalIdByCode.get(a.proposalCode);
        const existing = await client.query(
          'SELECT id FROM compensation_assessments WHERE parcel_id = $1 AND version_no = 1',
          [parcelId]
        );
        if (existing.rows.length > 0) {
          assessmentIdByCode.set(a.code, existing.rows[0].id);
          continue;
        }
        const ins = await client.query(
          `INSERT INTO compensation_assessments (
             assessment_code, proposal_id, parcel_id, version_no, is_current, status,
             currency, components, total_amount_inr, legal_label, explanatory_notes,
             prepared_by, verified_by, verified_at, approved_by, approved_at, is_demo
           )
           VALUES ($1,$2,$3,1,TRUE,$4,'INR',$5,$6,'ILLUSTRATIVE — NOT A LEGAL DETERMINATION',$7,$8,$9,$10,$11,$12,TRUE)
           RETURNING id`,
          [
            a.code, proposalId, parcelId, a.status,
            JSON.stringify(a.components), a.total,
            'Fictitious manually entered prototype amount pending statutory review (D4).',
            officerId,
            a.verified ? financeId : null,
            a.verified && financeId ? new Date().toISOString() : null,
            a.approved ? reviewerId : null,
            a.approved && reviewerId ? new Date().toISOString() : null
          ]
        );
        assessmentIdByCode.set(a.code, ins.rows[0].id);
      }

      // 9. Compensation Payments (linked to approved assessments only)
      const payments = [
        {
          ref: 'PAY-DEMO-409A-01',
          assessmentCode: 'COMP-DEMO-409A',
          parcelCode: '409A',
          proposalCode: 'NLAMS-DEMO-PROP-2026-001',
          payeeName: 'Smt. Shakuntala Patil & Co-owners (Demo)',
          ownerCode: 'OWN-DEMO-409A-1',
          amount: '14820000.00',
          utr: 'DEMO-UTR-409A-0001',
          status: 'DISBURSED',
          date: '2026-08-12'
        },
        {
          ref: 'PAY-DEMO-411-01',
          assessmentCode: 'COMP-DEMO-411',
          parcelCode: '411',
          proposalCode: 'NLAMS-DEMO-PROP-2026-001',
          payeeName: 'Shri Ganesh Narayan Raut (Demo)',
          ownerCode: 'OWN-DEMO-411-1',
          amount: '28560000.00',
          utr: 'DEMO-UTR-411-0001',
          status: 'DISBURSED',
          date: '2026-08-29'
        }
      ];
      for (const pay of payments) {
        await client.query(
          `INSERT INTO compensation_payments (
             payment_ref, assessment_id, parcel_id, proposal_id, payee_name, payee_owner_id,
             amount_inr, currency, payment_mode, utr_reference, status, payment_date,
             initiated_by, approved_by, approved_at, notes, is_demo
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,'INR','PFMS_DBT_MOCK',$8,$9,$10,$11,$12,$13,$14,TRUE)
           ON CONFLICT (payment_ref) DO NOTHING`,
          [
            pay.ref,
            assessmentIdByCode.get(pay.assessmentCode),
            parcelIdByCode.get(pay.parcelCode),
            proposalIdByCode.get(pay.proposalCode),
            pay.payeeName,
            ownerIdByCode.get(pay.ownerCode),
            pay.amount,
            pay.utr,
            pay.status,
            pay.date,
            financeId,
            reviewerId,
            reviewerId ? new Date().toISOString() : null,
            'Fictitious prototype disbursement record — not connected to PFMS or any bank.'
          ]
        );
      }

      // 10. Affected Families, R&R Entitlements & Infrastructure Milestones
      const families = [
        { ref: 'FAM-DEMO-001', proposal: 'NLAMS-DEMO-PROP-2026-001', parcel: '409A', head: 'Smt. Shakuntala Patil (Demo)', members: 5, landowner: true, livelihood: true, disp: 'RESETTLED', cat: 'General (Demo)', scst: false },
        { ref: 'FAM-DEMO-002', proposal: 'NLAMS-DEMO-PROP-2026-001', parcel: '409B', head: 'Shri Ramchandra G. Mhatre (Demo)', members: 4, landowner: true, livelihood: true, disp: 'PENDING_RESETTLEMENT', cat: 'General (Demo)', scst: false },
        { ref: 'FAM-DEMO-003', proposal: 'NLAMS-DEMO-PROP-2026-001', parcel: '410', head: 'Tribal Co-operative Member Household (Demo)', members: 6, landowner: false, livelihood: true, disp: 'DISPLACED', cat: 'ST (Demo — Sec. 41 Review Pending)', scst: true },
        { ref: 'FAM-DEMO-004', proposal: 'NLAMS-DEMO-PROP-2026-001', parcel: '411', head: 'Shri Ganesh Narayan Raut (Demo)', members: 4, landowner: true, livelihood: false, disp: 'NOT_DISPLACED', cat: 'OBC (Demo)', scst: false },
        { ref: 'FAM-DEMO-005', proposal: 'NLAMS-DEMO-PROP-2026-002', parcel: 'UP-201', head: 'Shri Devendra Tiwari (Demo)', members: 5, landowner: true, livelihood: true, disp: 'NOT_DISPLACED', cat: 'General (Demo)', scst: false },
        { ref: 'FAM-DEMO-006', proposal: 'NLAMS-DEMO-PROP-2026-003', parcel: 'OD-301', head: 'Shri Santosh Mohanty (Demo)', members: 4, landowner: true, livelihood: true, disp: 'PENDING_RESETTLEMENT', cat: 'SC (Demo)', scst: true }
      ];
      const familyIdByRef = new Map();
      for (const f of families) {
        const res = await client.query(
          `INSERT INTO affected_families (
             family_ref, proposal_id, parcel_id, head_of_family, member_count,
             is_landowner, is_livelihood_dependent, displacement_status, admin_category,
             is_sc_st_flag, notes, is_demo, created_by
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,TRUE,$12)
           ON CONFLICT (family_ref) DO UPDATE SET head_of_family = EXCLUDED.head_of_family
           RETURNING id`,
          [
            f.ref, proposalIdByCode.get(f.proposal), parcelIdByCode.get(f.parcel),
            f.head, f.members, f.landowner, f.livelihood, f.disp, f.cat, f.scst,
            'Fictitious household record for prototype tracking only.', officerId
          ]
        );
        familyIdByRef.set(f.ref, res.rows[0].id);
      }

      const entitlements = [
        { fam: 'FAM-DEMO-001', code: 'RR-HOUSING-DEMO', title: 'Illustrative Housing Plot Allotment', kind: 'NON_MONETARY', amount: '0.00', desc: 'Mock Allotment: Plot #18-B, Navghar Sample Colony', status: 'DELIVERED', date: '2026-09-01' },
        { fam: 'FAM-DEMO-001', code: 'RR-RESETTLE-DEMO', title: 'Illustrative Resettlement Support', kind: 'MONETARY', amount: '50000.00', desc: 'Manual mock amount (not a statutory calculation)', status: 'DELIVERED', date: '2026-09-01' },
        { fam: 'FAM-DEMO-002', code: 'RR-SUBSIST-DEMO', title: 'Illustrative Subsistence Entry', kind: 'MONETARY', amount: '36000.00', desc: 'Manual mock amount pending verification', status: 'IN_PROGRESS', date: null },
        { fam: 'FAM-DEMO-003', code: 'RR-COMMUNITY-DEMO', title: 'Illustrative Community Grant Entry', kind: 'BOTH', amount: '75000.00', desc: 'Sec 41 legal review pending — fictitious placeholder', status: 'RECORDED', date: null }
      ];
      for (const e of entitlements) {
        await client.query(
          `INSERT INTO rr_entitlements (
             family_id, entitlement_code, title, entitlement_kind, assessed_amount_inr,
             non_monetary_description, delivery_status, delivered_date, legal_label, notes, is_demo, created_by
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'ILLUSTRATIVE — NOT A LEGAL DETERMINATION',$9,TRUE,$10)
           ON CONFLICT (family_id, entitlement_code) DO NOTHING`,
          [
            familyIdByRef.get(e.fam), e.code, e.title, e.kind, e.amount,
            e.desc, e.status, e.date,
            'Manually assigned illustrative demo entitlement — statutory eligibility not auto-calculated.', officerId
          ]
        );
      }

      const existingMilestones = await client.query('SELECT count(*)::int AS cnt FROM rr_infrastructure_milestones WHERE is_demo = TRUE');
      if (existingMilestones.rows[0].cnt === 0) {
        await client.query(
          `INSERT INTO rr_infrastructure_milestones (proposal_id, colony_name, milestone_name, target_units, completed_units, status, target_date, completed_date, notes, is_demo)
           VALUES
             ($1, 'Navghar Sample Colony (Mock)', 'Internal Approach Roads', 10, 8, 'IN_PROGRESS', '2027-01-31', NULL, 'Fictitious milestone', TRUE),
             ($1, 'Navghar Sample Colony (Mock)', 'Potable Water Supply Lines', 24, 24, 'COMPLETED', '2026-10-15', '2026-10-10', 'Fictitious milestone', TRUE),
             ($2, 'Sambalpur Sample Site (Mock)', 'Site Leveling & Survey', 1, 0, 'PLANNED', '2027-03-15', NULL, 'Fictitious milestone', TRUE)`,
          [proposalIdByCode.get('NLAMS-DEMO-PROP-2026-001'), proposalIdByCode.get('NLAMS-DEMO-PROP-2026-003')]
        );
      }

      // 11. Operational Deadlines (D4-safe: strictly CONFIGURED_OPERATIONAL / USER_RECORDED_EVENT)
      const existingDeadlines = await client.query('SELECT count(*)::int AS cnt FROM statutory_deadlines WHERE is_demo = TRUE');
      if (existingDeadlines.rows[0].cnt === 0) {
        await client.query(
          `INSERT INTO statutory_deadlines (
             proposal_id, parcel_id, label, deadline_type, statutory_reference_note,
             source_order_ref, event_date, due_date, met_date, is_stayed, stay_reason, notes, is_demo, created_by
           )
           VALUES
             ($1, $4, 'Internal Award File Review SLA (Demo)', 'CONFIGURED_OPERATIONAL', 'Pending legal verification (D4)', 'INTERNAL-DEMO-01', '2026-11-15', '2026-12-28', NULL, FALSE, NULL, 'Configured operational SLA only — NOT a statutory due date.', TRUE, $6),
             ($1, $5, 'Court Stay Status Review (Demo)', 'USER_RECORDED_EVENT', 'Simulated court order metadata', 'DEMO-STAY-410/2026', '2026-08-01', '2026-12-30', NULL, TRUE, 'Simulated interim stay order (fictitious).', 'Non-legal-advice prototype indicator.', TRUE, $6),
             ($2, NULL, 'Internal SIA Draft Submission Check (Demo)', 'CONFIGURED_OPERATIONAL', 'Pending legal verification (D4)', 'INTERNAL-DEMO-02', '2026-10-01', '2026-12-01', NULL, FALSE, NULL, 'Configured operational SLA only — NOT a statutory due date.', TRUE, $6),
             ($3, NULL, 'Preliminary Notice Publication Check (Demo)', 'USER_RECORDED_EVENT', 'User-recorded demo event date', 'DEMO-NOTIF-OD-01', '2026-09-25', '2026-10-10', '2026-09-28', FALSE, NULL, 'Fictitious demo record.', TRUE, $6)`,
          [
            proposalIdByCode.get('NLAMS-DEMO-PROP-2026-001'),
            proposalIdByCode.get('NLAMS-DEMO-PROP-2026-002'),
            proposalIdByCode.get('NLAMS-DEMO-PROP-2026-003'),
            parcelIdByCode.get('409B'),
            parcelIdByCode.get('410'),
            officerId
          ]
        );
      }

      // 12. Field Verifications (immutable sample visits)
      const existingFv = await client.query('SELECT count(*)::int AS cnt FROM field_verifications WHERE is_demo = TRUE');
      if (existingFv.rows[0].cnt === 0) {
        await client.query(
          `INSERT INTO field_verifications (
             proposal_id, parcel_id, gps_lat, gps_lon, gps_accuracy_m, location_source,
             checklist, outcome, notes, officer_id, review_status, reviewed_by, reviewed_at, review_notes, is_demo
           )
           VALUES
             ($1, $2, 19.3815000, 72.8162000, 6.50, 'GPS', '{"boundaryPillars":true,"occupantPresent":true,"photoCaptured":false}'::jsonb, 'VERIFIED', 'Fictitious field visit confirming boundary markers for Parcel 409A.', $5, 'REVIEWED_ACCEPTED', $6, $7, 'Reviewed demo visit.', TRUE),
             ($1, $3, 19.3818000, 72.8202000, 12.00, 'MANUAL_FALLBACK', '{"boundaryPillars":false,"occupantPresent":true,"disputeFlag":true}'::jsonb, 'DISCREPANCY_FOUND', 'Simulated boundary discrepancy on Parcel 410 (court stay demo).', $5, 'PENDING_REVIEW', NULL, NULL, NULL, TRUE),
             ($1, $4, 19.3802000, 72.8184000, NULL, 'MANUAL_FALLBACK', '{"boundaryPillars":true,"occupantPresent":false}'::jsonb, 'REQUIRES_RESURVEY', 'Fictitious pending verification for Parcel 413.', $5, 'PENDING_REVIEW', NULL, NULL, NULL, TRUE)`,
          [
            proposalIdByCode.get('NLAMS-DEMO-PROP-2026-001'),
            parcelIdByCode.get('409A'),
            parcelIdByCode.get('410'),
            parcelIdByCode.get('413'),
            fieldId,
            reviewerId,
            reviewerId ? new Date().toISOString() : null
          ]
        );
      }

      // 13. Alerts / Notifications
      const existingAlerts = await client.query('SELECT count(*)::int AS cnt FROM alerts_notifications WHERE is_demo = TRUE');
      if (existingAlerts.rows[0].cnt === 0) {
        await client.query(
          `INSERT INTO alerts_notifications (proposal_id, severity, title, message, state_code, district_name, is_demo)
           VALUES
             ($1, 'INFO', 'Sample Proposal Tracked (Mock)', 'Fictitious sample alert: Thane-Palghar demo corridor tracks parcels 409A through 413.', 'MH', 'Thane', TRUE),
             ($1, 'WARNING', 'Parcel 410 Discrepancy Open (Mock)', 'Simulated field discrepancy and court stay order recorded on Parcel 410.', 'MH', 'Thane', TRUE),
             ($2, 'INFO', 'SIA Stage Active (Mock)', 'Fictitious Varanasi corridor demo is currently in SIA_IN_PROGRESS.', 'UP', 'Varanasi', TRUE)`,
          [proposalIdByCode.get('NLAMS-DEMO-PROP-2026-001'), proposalIdByCode.get('NLAMS-DEMO-PROP-2026-002')]
        );
      }

      // 14. Genesis Audit Event (only if audit_events is empty)
      await client.query('SELECT pg_advisory_xact_lock(72616017)');
      const auditCount = await client.query('SELECT count(*)::int AS cnt FROM audit_events');
      if (auditCount.rows[0].cnt === 0) {
        const eventTsIso = new Date().toISOString();
        const prevHash = '0'.repeat(64);
        const afterSnapshot = canonicalizeSnapshot({
          seed: 'nlams-demo-v1',
          fictitious: true,
          rolesCount: ROLES.length,
          proposalsCount: DEMO_PROPOSALS.length,
          parcelsCount: DEMO_PARCELS.length,
          demoUsersCreated: hasValidDemoPassword
        });
        const eventHash = computeAuditEventHash({
          prevHash,
          actorId: null,
          actorUsername: 'system-seed',
          actorRole: 'SYSTEM',
          action: 'SEED_INITIALIZED',
          entityType: 'SYSTEM',
          entityId: 'nlams-mvp',
          requestId: 'seed-init',
          outcome: 'SUCCESS',
          beforeSnapshot: null,
          afterSnapshot,
          eventTsIso
        });
        await client.query(
          `INSERT INTO audit_events (
             id, actor_id, actor_username, actor_role, action, entity_type, entity_id,
             request_id, outcome, before_snapshot, after_snapshot, prev_hash, event_hash, event_ts_iso
           )
           VALUES ($1, NULL, 'system-seed', 'SYSTEM', 'SEED_INITIALIZED', 'SYSTEM', 'nlams-mvp', 'seed-init', 'SUCCESS', NULL, $2, $3, $4, $5)`,
          [crypto.randomUUID(), JSON.stringify(afterSnapshot), prevHash, eventHash, eventTsIso]
        );
      }

      return {
        roles: ROLES.length,
        permissions: PERMISSIONS.length,
        demoUsersConfigured: hasValidDemoPassword ? DEMO_USERS.length : 0,
        proposals: DEMO_PROPOSALS.length,
        parcels: DEMO_PARCELS.length,
        families: families.length
      };
    });

    logger('[seed] Complete:', JSON.stringify(stats));
    return stats;
  } finally {
    if (closeWhenDone) {
      await closePool();
    }
  }
}

if (require.main === module) {
  runSeed({ closeWhenDone: true }).catch((err) => {
    console.error('[seed] Error:', err.code || '', err.message);
    process.exit(1);
  });
}

module.exports = {
  runSeed,
  DEMO_USERS
};
