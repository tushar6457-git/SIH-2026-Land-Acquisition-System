-- =============================================================================
-- NLAMS Migration 002: Non-Destructive Test Fixture Isolation
-- Adds is_test_fixture flags so automated integration-test rows never pollute
-- normal demo UI views while keeping append-only audit/history rows intact.
-- Zero rows are deleted.
-- =============================================================================

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS is_test_fixture BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE acquisition_proposals
  ADD COLUMN IF NOT EXISTS is_test_fixture BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE land_parcels
  ADD COLUMN IF NOT EXISTS is_test_fixture BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE compensation_assessments
  ADD COLUMN IF NOT EXISTS is_test_fixture BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE compensation_payments
  ADD COLUMN IF NOT EXISTS is_test_fixture BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE affected_families
  ADD COLUMN IF NOT EXISTS is_test_fixture BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE field_verifications
  ADD COLUMN IF NOT EXISTS is_test_fixture BOOLEAN NOT NULL DEFAULT FALSE;

-- Tag previously created integration-test rows (append-only audit history untouched)
UPDATE users
SET is_test_fixture = TRUE
WHERE username LIKE 'it_%' AND is_demo = FALSE AND is_active = FALSE;

UPDATE acquisition_proposals
SET is_test_fixture = TRUE
WHERE data_origin = 'USER_ENTERED'
  AND project_name LIKE 'Integration Test Corridor %';

UPDATE land_parcels
SET is_test_fixture = TRUE
WHERE is_demo = FALSE
  AND parcel_code LIKE 'IT-%';

UPDATE compensation_assessments
SET is_test_fixture = TRUE
WHERE is_demo = FALSE
  AND assessment_code LIKE 'COMP-IT-%';

UPDATE compensation_payments
SET is_test_fixture = TRUE
WHERE is_demo = FALSE
  AND payment_ref LIKE 'PAY-IT-%';

UPDATE affected_families
SET is_test_fixture = TRUE
WHERE is_demo = FALSE
  AND head_of_family = 'IT Family Head';

UPDATE field_verifications
SET is_test_fixture = TRUE
WHERE is_demo = FALSE
  AND notes = 'IT field note';

CREATE INDEX IF NOT EXISTS idx_proposals_test_fixture ON acquisition_proposals(is_test_fixture);
CREATE INDEX IF NOT EXISTS idx_parcels_test_fixture ON land_parcels(is_test_fixture);
CREATE INDEX IF NOT EXISTS idx_families_test_fixture ON affected_families(is_test_fixture);
