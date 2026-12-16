/**
 * Least-privilege RBAC definition (7 application roles, default-deny).
 * - SYSTEM_ADMIN cannot approve awards, execute payments, or mutate audit history.
 * - AUDITOR is strictly read-only.
 * - Finance verification and Reviewer approval are separated.
 */

const ROLES = Object.freeze([
  {
    code: 'SYSTEM_ADMIN',
    name: 'System Administrator',
    description: 'Manages user accounts, scopes, and system audit monitoring. Cannot approve awards, execute payments, or modify audit history.'
  },
  {
    code: 'PROPOSING_AGENCY',
    name: 'Proposing Agency',
    description: 'Submits and edits draft/returned proposals within assigned agency/state scope.'
  },
  {
    code: 'ACQUISITION_OFFICER',
    name: 'Acquisition Officer (CALA)',
    description: 'Manages proposals, parcels, land records, compensation drafts, R&R tracking, and operational deadlines within state/district scope.'
  },
  {
    code: 'FIELD_OFFICER',
    name: 'Field Verification Officer',
    description: 'Records immutable field verification visits and evidence uploads. Cannot review own visits.'
  },
  {
    code: 'FINANCE_OFFICER',
    name: 'Finance Officer',
    description: 'Verifies compensation assessments and initiates/disburses approved payment records. Cannot approve assessments.'
  },
  {
    code: 'REVIEWER_APPROVER',
    name: 'Reviewer / Approver',
    description: 'Approves verified compensation assessments, payment authorizations, stage decisions, land records, and field reviews.'
  },
  {
    code: 'AUDITOR',
    name: 'Auditor (Read-Only)',
    description: 'Read-only access to all records, reports, and audit hash-chain verification.'
  }
]);

const PERMISSIONS = Object.freeze([
  ['users:read', 'View user directory', 'identity'],
  ['users:manage', 'Create, update, disable users and revoke sessions', 'identity'],
  ['roles:read', 'View roles and permissions matrix', 'identity'],
  ['audit:read', 'View append-only audit trail', 'audit'],
  ['audit:verify', 'Verify audit SHA-256 hash-chain integrity', 'audit'],
  ['dashboard:read', 'View database-backed dashboard summaries', 'dashboard'],
  ['reports:read', 'Generate reports and export CSV', 'reports'],
  ['alerts:read', 'View operational notifications', 'alerts'],
  ['proposals:read', 'View acquisition proposals', 'proposals'],
  ['proposals:create', 'Create new draft proposals', 'proposals'],
  ['proposals:edit_draft', 'Edit draft or returned proposals', 'proposals'],
  ['proposals:submit', 'Submit draft proposals for scrutiny', 'proposals'],
  ['proposals:withdraw', 'Withdraw permitted proposals', 'proposals'],
  ['proposals:transition', 'Advance proposal lifecycle stage', 'proposals'],
  ['proposals:stay', 'Record court stay orders and resume', 'proposals'],
  ['proposals:lapse_decision', 'Record authorized lapse decisions', 'proposals'],
  ['parcels:read', 'View land parcels and GeoJSON geometry', 'gis'],
  ['parcels:write', 'Create or update parcel metadata and GeoJSON', 'gis'],
  ['records:read', 'View versioned land records and ownership', 'records'],
  ['records:write', 'Create new versioned land records and ownership shares', 'records'],
  ['records:verify', 'Verify versioned land records', 'records'],
  ['compensation:read', 'View compensation assessments', 'finance'],
  ['compensation:draft', 'Draft or revise compensation assessments', 'finance'],
  ['compensation:verify', 'Finance-verify compensation assessments', 'finance'],
  ['compensation:approve', 'Approve finance-verified compensation assessments', 'finance'],
  ['payments:read', 'View payment ledger records', 'finance'],
  ['payments:initiate', 'Initiate or retry payment records', 'finance'],
  ['payments:approve', 'Approve payment records for disbursement', 'finance'],
  ['payments:disburse', 'Mark approved payments disbursed/deposited/failed', 'finance'],
  ['rr:read', 'View affected families and R&R tracking', 'rr'],
  ['rr:write', 'Record affected families, R&R entitlements, and milestones', 'rr'],
  ['verifications:read', 'View field verification visits', 'field'],
  ['verifications:create', 'Record new field verification visits', 'field'],
  ['verifications:review', 'Review field verification visits', 'field'],
  ['documents:read', 'View and download authorized documents', 'documents'],
  ['documents:upload', 'Upload PDF/JPEG/PNG evidence documents', 'documents'],
  ['deadlines:read', 'View operational deadline tracking', 'deadlines'],
  ['deadlines:write', 'Record, extend, stay, or close operational deadlines', 'deadlines']
].map(([code, description, module]) => ({ code, description, module })));

const ROLE_PERMISSION_MAP = Object.freeze({
  SYSTEM_ADMIN: [
    'users:read', 'users:manage', 'roles:read', 'audit:read', 'audit:verify',
    'dashboard:read', 'reports:read', 'alerts:read',
    'proposals:read', 'parcels:read', 'records:read',
    'compensation:read', 'payments:read', 'rr:read',
    'verifications:read', 'documents:read', 'deadlines:read'
  ],
  PROPOSING_AGENCY: [
    'dashboard:read', 'reports:read', 'alerts:read',
    'proposals:read', 'proposals:create', 'proposals:edit_draft', 'proposals:submit', 'proposals:withdraw',
    'parcels:read', 'records:read', 'rr:read',
    'documents:read', 'documents:upload', 'deadlines:read'
  ],
  ACQUISITION_OFFICER: [
    'dashboard:read', 'reports:read', 'alerts:read',
    'proposals:read', 'proposals:edit_draft', 'proposals:transition', 'proposals:stay', 'proposals:lapse_decision',
    'parcels:read', 'parcels:write',
    'records:read', 'records:write',
    'compensation:read', 'compensation:draft',
    'payments:read', 'payments:initiate',
    'rr:read', 'rr:write',
    'verifications:read', 'verifications:review',
    'documents:read', 'documents:upload',
    'deadlines:read', 'deadlines:write'
  ],
  FIELD_OFFICER: [
    'dashboard:read', 'alerts:read',
    'proposals:read', 'parcels:read', 'records:read', 'rr:read',
    'verifications:read', 'verifications:create',
    'documents:read', 'documents:upload', 'deadlines:read'
  ],
  FINANCE_OFFICER: [
    'dashboard:read', 'reports:read', 'alerts:read',
    'proposals:read', 'parcels:read', 'records:read', 'rr:read',
    'compensation:read', 'compensation:verify',
    'payments:read', 'payments:initiate', 'payments:disburse',
    'documents:read', 'documents:upload', 'deadlines:read'
  ],
  REVIEWER_APPROVER: [
    'dashboard:read', 'reports:read', 'alerts:read', 'audit:read',
    'proposals:read', 'proposals:transition', 'proposals:stay', 'proposals:lapse_decision',
    'parcels:read', 'records:read', 'records:verify',
    'compensation:read', 'compensation:approve',
    'payments:read', 'payments:approve',
    'rr:read',
    'verifications:read', 'verifications:review',
    'documents:read',
    'deadlines:read', 'deadlines:write'
  ],
  AUDITOR: [
    'users:read', 'roles:read', 'audit:read', 'audit:verify',
    'dashboard:read', 'reports:read', 'alerts:read',
    'proposals:read', 'parcels:read', 'records:read',
    'compensation:read', 'payments:read', 'rr:read',
    'verifications:read', 'documents:read', 'deadlines:read'
  ]
});

function hasPermission(roleCode, permissionCode) {
  const perms = ROLE_PERMISSION_MAP[roleCode];
  return Array.isArray(perms) && perms.includes(permissionCode);
}

function getPermissionsForRole(roleCode) {
  return [...(ROLE_PERMISSION_MAP[roleCode] || [])];
}

module.exports = {
  ROLES,
  PERMISSIONS,
  ROLE_PERMISSION_MAP,
  hasPermission,
  getPermissionsForRole
};
