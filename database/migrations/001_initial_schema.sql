-- =============================================================================
-- NLAMS Migration 001: Initial Essential MVP Schema
-- Database: PostgreSQL 19 (no PostGIS extension required on Windows;
--           parcel geometry uses validated RFC 7946 GeoJSON in JSONB fallback)
-- IMPORTANT: Student prototype (SIH26016, Team SingularityX).
--            All statutory labels are workflow tracking markers pending legal
--            verification against official India Code text (Decision D4).
--            GeoJSON/JSONB spatial storage is NOT PostGIS (Decision D2).
-- =============================================================================

-- Helper trigger function for updated_at timestamps
CREATE OR REPLACE FUNCTION nlams_touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Strict append-only trigger (blocks UPDATE and DELETE)
CREATE OR REPLACE FUNCTION nlams_prevent_append_only_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only; % is not permitted', TG_TABLE_NAME, TG_OP
    USING ERRCODE = '55000';
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------------------------------
-- 1. Identity & Authorization
-- -----------------------------------------------------------------------------
CREATE TABLE roles (
  code            VARCHAR(40) PRIMARY KEY,
  name            VARCHAR(120) NOT NULL,
  description     TEXT NOT NULL,
  is_system_role  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE permissions (
  code            VARCHAR(60) PRIMARY KEY,
  description     TEXT NOT NULL,
  module          VARCHAR(40) NOT NULL
);

CREATE TABLE role_permissions (
  role_code       VARCHAR(40) NOT NULL REFERENCES roles(code) ON DELETE RESTRICT,
  permission_code VARCHAR(60) NOT NULL REFERENCES permissions(code) ON DELETE RESTRICT,
  PRIMARY KEY (role_code, permission_code)
);

CREATE TABLE users (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username               VARCHAR(50) NOT NULL UNIQUE,
  email                  VARCHAR(254) NOT NULL UNIQUE,
  full_name              VARCHAR(150) NOT NULL,
  password_hash          TEXT NOT NULL,
  role_code              VARCHAR(40) NOT NULL REFERENCES roles(code) ON DELETE RESTRICT,
  scope_level            VARCHAR(20) NOT NULL
                           CHECK (scope_level IN ('NATIONAL', 'STATE', 'DISTRICT', 'AGENCY')),
  state_code             VARCHAR(10),
  district_name          VARCHAR(100),
  agency_name            VARCHAR(150),
  preferred_language     VARCHAR(2) NOT NULL DEFAULT 'en'
                           CHECK (preferred_language IN ('en', 'hi')),
  is_active              BOOLEAN NOT NULL DEFAULT TRUE,
  is_demo                BOOLEAN NOT NULL DEFAULT FALSE,
  failed_login_attempts  INTEGER NOT NULL DEFAULT 0 CHECK (failed_login_attempts >= 0),
  locked_until           TIMESTAMPTZ,
  token_version          INTEGER NOT NULL DEFAULT 1 CHECK (token_version >= 1),
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION nlams_touch_updated_at();

CREATE TABLE user_sessions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash       CHAR(64) NOT NULL UNIQUE,
  csrf_token_hash  CHAR(64) NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at       TIMESTAMPTZ NOT NULL,
  last_seen_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at       TIMESTAMPTZ,
  revoked_reason   VARCHAR(120),
  ip_address       VARCHAR(64),
  user_agent       VARCHAR(300)
);

CREATE INDEX idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX idx_user_sessions_expires_at ON user_sessions(expires_at);

-- -----------------------------------------------------------------------------
-- 2. Acquisition Lifecycle
-- -----------------------------------------------------------------------------
CREATE TABLE jurisdiction_rule_profiles (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  state_code           VARCHAR(10) NOT NULL,
  profile_code         VARCHAR(40) NOT NULL UNIQUE,
  label                VARCHAR(180) NOT NULL,
  statutory_basis_note TEXT NOT NULL,
  verification_status  VARCHAR(40) NOT NULL DEFAULT 'UNVERIFIED_PENDING_D4_REVIEW'
                         CHECK (verification_status IN ('UNVERIFIED_PENDING_D4_REVIEW', 'CONFIGURED_OPERATIONAL')),
  is_active            BOOLEAN NOT NULL DEFAULT TRUE,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_jrp_updated_at
  BEFORE UPDATE ON jurisdiction_rule_profiles
  FOR EACH ROW EXECUTE FUNCTION nlams_touch_updated_at();

CREATE TABLE acquisition_proposals (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_code           VARCHAR(60) NOT NULL UNIQUE,
  project_name            VARCHAR(250) NOT NULL,
  sponsoring_ministry     VARCHAR(120) NOT NULL,
  proposing_agency        VARCHAR(150) NOT NULL,
  state_code              VARCHAR(10) NOT NULL,
  district_name           VARCHAR(100) NOT NULL,
  acquisition_category    VARCHAR(20) NOT NULL DEFAULT 'linear'
                            CHECK (acquisition_category IN ('linear', 'nonlinear')),
  urgency_flag            BOOLEAN NOT NULL DEFAULT FALSE,
  public_purpose          TEXT,
  estimated_budget_inr    NUMERIC(16,2) NOT NULL DEFAULT 0.00 CHECK (estimated_budget_inr >= 0),
  agri_area_ha            NUMERIC(14,4) NOT NULL DEFAULT 0.0000 CHECK (agri_area_ha >= 0),
  govt_area_ha            NUMERIC(14,4) NOT NULL DEFAULT 0.0000 CHECK (govt_area_ha >= 0),
  forest_area_ha          NUMERIC(14,4) NOT NULL DEFAULT 0.0000 CHECK (forest_area_ha >= 0),
  affected_plots_count    INTEGER NOT NULL DEFAULT 0 CHECK (affected_plots_count >= 0),
  estimated_paf_total     INTEGER NOT NULL DEFAULT 0 CHECK (estimated_paf_total >= 0),
  estimated_scst_paf      INTEGER NOT NULL DEFAULT 0 CHECK (estimated_scst_paf >= 0),
  rr_colony_provision     VARCHAR(40) NOT NULL DEFAULT 'model-colony',
  stage                   VARCHAR(40) NOT NULL DEFAULT 'DRAFT'
                            CHECK (stage IN (
                              'DRAFT',
                              'SUBMITTED',
                              'SCRUTINY',
                              'RETURNED_FOR_CORRECTION',
                              'REJECTED',
                              'WITHDRAWN',
                              'SIA_IN_PROGRESS',
                              'SIA_EXEMPTED',
                              'EXPERT_APPRAISAL',
                              'SEC11_PRELIM_NOTIFIED',
                              'OBJECTIONS_HEARING',
                              'RR_SCHEME_APPROVED',
                              'SEC19_DECLARED',
                              'AWARD_ENQUIRY',
                              'AWARD_DECLARED',
                              'COMPENSATION_DISBURSEMENT',
                              'POSSESSION_TAKEN',
                              'CLOSED',
                              'STAYED_BY_COURT',
                              'LAPSED'
                            )),
  prior_stage_before_stay VARCHAR(40)
                            CHECK (prior_stage_before_stay IS NULL OR prior_stage_before_stay IN (
                              'DRAFT', 'SUBMITTED', 'SCRUTINY', 'RETURNED_FOR_CORRECTION',
                              'REJECTED', 'WITHDRAWN', 'SIA_IN_PROGRESS', 'SIA_EXEMPTED',
                              'EXPERT_APPRAISAL', 'SEC11_PRELIM_NOTIFIED', 'OBJECTIONS_HEARING',
                              'RR_SCHEME_APPROVED', 'SEC19_DECLARED', 'AWARD_ENQUIRY',
                              'AWARD_DECLARED', 'COMPENSATION_DISBURSEMENT', 'POSSESSION_TAKEN',
                              'CLOSED', 'LAPSED'
                            )),
  stay_order_reference    VARCHAR(150),
  stay_order_date         DATE,
  jurisdiction_profile_id UUID REFERENCES jurisdiction_rule_profiles(id) ON DELETE SET NULL,
  data_origin             VARCHAR(30) NOT NULL DEFAULT 'USER_ENTERED'
                            CHECK (data_origin IN ('FICTITIOUS_DEMO', 'USER_ENTERED')),
  version                 INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_by              UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by              UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_proposal_scst_le_total CHECK (estimated_scst_paf <= estimated_paf_total)
);

CREATE INDEX idx_proposals_state_district ON acquisition_proposals(state_code, district_name);
CREATE INDEX idx_proposals_stage ON acquisition_proposals(stage);
CREATE INDEX idx_proposals_agency ON acquisition_proposals(proposing_agency);

CREATE TRIGGER trg_proposals_updated_at
  BEFORE UPDATE ON acquisition_proposals
  FOR EACH ROW EXECUTE FUNCTION nlams_touch_updated_at();

CREATE TABLE proposal_stage_transitions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id     UUID NOT NULL REFERENCES acquisition_proposals(id) ON DELETE RESTRICT,
  from_stage      VARCHAR(40),
  to_stage        VARCHAR(40) NOT NULL,
  reason          TEXT,
  order_reference VARCHAR(150),
  order_date      DATE,
  actor_id        UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_role      VARCHAR(40),
  request_id      VARCHAR(80),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_transitions_proposal ON proposal_stage_transitions(proposal_id, created_at DESC);

CREATE TRIGGER trg_transitions_append_only
  BEFORE UPDATE OR DELETE ON proposal_stage_transitions
  FOR EACH ROW EXECUTE FUNCTION nlams_prevent_append_only_mutation();

-- -----------------------------------------------------------------------------
-- 3. Land Parcels, GIS (GeoJSON/JSONB fallback), Records & Ownership
-- -----------------------------------------------------------------------------
CREATE TABLE land_parcels (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parcel_code              VARCHAR(40) NOT NULL UNIQUE,
  proposal_id              UUID NOT NULL REFERENCES acquisition_proposals(id) ON DELETE RESTRICT,
  khasra_number            VARCHAR(60) NOT NULL,
  village_name             VARCHAR(120) NOT NULL,
  taluka_name              VARCHAR(120) NOT NULL,
  district_name            VARCHAR(100) NOT NULL,
  state_code               VARCHAR(10) NOT NULL,
  land_type                VARCHAR(40) NOT NULL DEFAULT 'AGRICULTURAL_PRIVATE',
  recorded_area_sqm        NUMERIC(16,2) NOT NULL CHECK (recorded_area_sqm > 0),
  calculated_geom_area_sqm NUMERIC(16,2),
  area_calculation_method  VARCHAR(60),
  -- Validated RFC 7946 GeoJSON Polygon/MultiPolygon (WGS 84 [lon, lat]).
  -- NOT PostGIS geometry; temporary Windows development fallback per Decision D2.
  geojson_geom             JSONB,
  bbox                     JSONB,
  svg_path_id              VARCHAR(40),
  acquisition_status       VARCHAR(60) NOT NULL DEFAULT 'Pending Survey & Hearing',
  badge_class              VARCHAR(30) NOT NULL DEFAULT 'badge-saffron'
                             CHECK (badge_class IN ('badge-green', 'badge-blue', 'badge-saffron', 'badge-rejected')),
  possession_status        VARCHAR(30) NOT NULL DEFAULT 'NOT_TAKEN'
                             CHECK (possession_status IN ('NOT_TAKEN', 'PENDING_VERIFICATION', 'POSSESSION_TAKEN', 'STAYED')),
  possession_date          DATE,
  illustrative_amount_inr  NUMERIC(16,2),
  display_amount_note      VARCHAR(180),
  spatial_storage_note     VARCHAR(60) NOT NULL DEFAULT 'GEOJSON_JSONB_FALLBACK_NOT_POSTGIS',
  is_demo                  BOOLEAN NOT NULL DEFAULT FALSE,
  version                  INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_parcels_proposal ON land_parcels(proposal_id);
CREATE INDEX idx_parcels_state_village ON land_parcels(state_code, village_name);
CREATE INDEX idx_parcels_possession ON land_parcels(possession_status);

CREATE TRIGGER trg_parcels_updated_at
  BEFORE UPDATE ON land_parcels
  FOR EACH ROW EXECUTE FUNCTION nlams_touch_updated_at();

CREATE TABLE land_owners (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_code     VARCHAR(50) NOT NULL UNIQUE,
  full_name      VARCHAR(180) NOT NULL,
  owner_type     VARCHAR(25) NOT NULL DEFAULT 'INDIVIDUAL'
                   CHECK (owner_type IN ('INDIVIDUAL', 'COOPERATIVE', 'GOVERNMENT', 'TRUST', 'OTHER')),
  contact_masked VARCHAR(60),
  is_demo        BOOLEAN NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_owners_updated_at
  BEFORE UPDATE ON land_owners
  FOR EACH ROW EXECUTE FUNCTION nlams_touch_updated_at();

CREATE TABLE land_records (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parcel_id           UUID NOT NULL REFERENCES land_parcels(id) ON DELETE RESTRICT,
  version_no          INTEGER NOT NULL CHECK (version_no >= 1),
  is_current          BOOLEAN NOT NULL DEFAULT TRUE,
  ror_reference       VARCHAR(120) NOT NULL,
  khata_number        VARCHAR(80),
  land_classification VARCHAR(80) NOT NULL,
  recorded_area_sqm   NUMERIC(16,2) NOT NULL CHECK (recorded_area_sqm > 0),
  encumbrance_note    TEXT,
  verification_source VARCHAR(150) NOT NULL,
  verification_status VARCHAR(30) NOT NULL DEFAULT 'UNVERIFIED'
                        CHECK (verification_status IN ('UNVERIFIED', 'VERIFIED', 'DISCREPANCY_FOUND')),
  verified_by         UUID REFERENCES users(id) ON DELETE SET NULL,
  verified_at         TIMESTAMPTZ,
  superseded_at       TIMESTAMPTZ,
  created_by          UUID REFERENCES users(id) ON DELETE SET NULL,
  notes               TEXT,
  is_demo             BOOLEAN NOT NULL DEFAULT FALSE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_land_records_parcel_version UNIQUE (parcel_id, version_no)
);

CREATE UNIQUE INDEX uq_land_records_one_current
  ON land_records(parcel_id)
  WHERE is_current = TRUE;

CREATE OR REPLACE FUNCTION nlams_protect_land_record_history()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'land_records history cannot be deleted' USING ERRCODE = '55000';
  END IF;
  IF OLD.is_current = FALSE THEN
    RAISE EXCEPTION 'Superseded land_records version % is immutable', OLD.version_no USING ERRCODE = '55000';
  END IF;
  -- Only allow superseding (is_current true -> false) or recording verification status on current record
  IF NEW.ror_reference IS DISTINCT FROM OLD.ror_reference
     OR NEW.recorded_area_sqm IS DISTINCT FROM OLD.recorded_area_sqm
     OR NEW.land_classification IS DISTINCT FROM OLD.land_classification
     OR NEW.khata_number IS DISTINCT FROM OLD.khata_number
     OR NEW.version_no IS DISTINCT FROM OLD.version_no
     OR NEW.parcel_id IS DISTINCT FROM OLD.parcel_id THEN
    RAISE EXCEPTION 'Core land_records fields are immutable; create a new version instead' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_land_records_history
  BEFORE UPDATE OR DELETE ON land_records
  FOR EACH ROW EXECUTE FUNCTION nlams_protect_land_record_history();

CREATE TABLE parcel_ownership_shares (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  land_record_id UUID NOT NULL REFERENCES land_records(id) ON DELETE RESTRICT,
  owner_id       UUID NOT NULL REFERENCES land_owners(id) ON DELETE RESTRICT,
  share_percent  NUMERIC(7,4) NOT NULL CHECK (share_percent > 0 AND share_percent <= 100),
  ownership_note VARCHAR(200),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_record_owner UNIQUE (land_record_id, owner_id)
);

-- -----------------------------------------------------------------------------
-- 4. Deadlines & Operational Notifications (D4 Non-Legal-Advice Boundary)
-- -----------------------------------------------------------------------------
CREATE TABLE statutory_deadlines (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id              UUID NOT NULL REFERENCES acquisition_proposals(id) ON DELETE RESTRICT,
  parcel_id                UUID REFERENCES land_parcels(id) ON DELETE SET NULL,
  label                    VARCHAR(200) NOT NULL,
  deadline_type            VARCHAR(40) NOT NULL DEFAULT 'CONFIGURED_OPERATIONAL'
                             CHECK (deadline_type IN ('CONFIGURED_OPERATIONAL', 'USER_RECORDED_EVENT')),
  statutory_reference_note VARCHAR(200),
  source_order_ref         VARCHAR(150),
  event_date               DATE,
  due_date                 DATE NOT NULL,
  met_date                 DATE,
  is_stayed                BOOLEAN NOT NULL DEFAULT FALSE,
  stay_reason              TEXT,
  extension_count          INTEGER NOT NULL DEFAULT 0 CHECK (extension_count >= 0),
  extension_history        JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes                    TEXT,
  is_demo                  BOOLEAN NOT NULL DEFAULT FALSE,
  created_by               UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by               UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_deadlines_proposal ON statutory_deadlines(proposal_id);
CREATE INDEX idx_deadlines_due_date ON statutory_deadlines(due_date);

CREATE TRIGGER trg_deadlines_updated_at
  BEFORE UPDATE ON statutory_deadlines
  FOR EACH ROW EXECUTE FUNCTION nlams_touch_updated_at();

CREATE TABLE alerts_notifications (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id   UUID REFERENCES acquisition_proposals(id) ON DELETE SET NULL,
  severity      VARCHAR(20) NOT NULL DEFAULT 'INFO'
                  CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL')),
  title         VARCHAR(200) NOT NULL,
  message       TEXT NOT NULL,
  target_role   VARCHAR(40) REFERENCES roles(code) ON DELETE SET NULL,
  state_code    VARCHAR(10),
  district_name VARCHAR(100),
  is_read       BOOLEAN NOT NULL DEFAULT FALSE,
  is_demo       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_alerts_created_at ON alerts_notifications(created_at DESC);

-- -----------------------------------------------------------------------------
-- 5. Evidence: Documents & Field Verifications
-- -----------------------------------------------------------------------------
CREATE TABLE documents (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_group_id UUID NOT NULL DEFAULT gen_random_uuid(),
  version_no        INTEGER NOT NULL DEFAULT 1 CHECK (version_no >= 1),
  is_current        BOOLEAN NOT NULL DEFAULT TRUE,
  proposal_id       UUID REFERENCES acquisition_proposals(id) ON DELETE RESTRICT,
  parcel_id         UUID REFERENCES land_parcels(id) ON DELETE RESTRICT,
  family_id         UUID,
  verification_id   UUID,
  category          VARCHAR(60) NOT NULL,
  title             VARCHAR(200) NOT NULL,
  original_filename VARCHAR(200) NOT NULL,
  stored_filename   VARCHAR(120) NOT NULL UNIQUE,
  mime_type         VARCHAR(40) NOT NULL
                      CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  size_bytes        INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  sha256_hash       CHAR(64) NOT NULL,
  uploaded_by       UUID REFERENCES users(id) ON DELETE SET NULL,
  is_demo           BOOLEAN NOT NULL DEFAULT FALSE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_document_group_version UNIQUE (document_group_id, version_no)
);

CREATE UNIQUE INDEX uq_documents_one_current
  ON documents(document_group_id)
  WHERE is_current = TRUE;

CREATE INDEX idx_documents_proposal ON documents(proposal_id);

CREATE OR REPLACE FUNCTION nlams_protect_document_history()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'documents metadata cannot be deleted' USING ERRCODE = '55000';
  END IF;
  IF OLD.is_current = FALSE OR NEW.sha256_hash IS DISTINCT FROM OLD.sha256_hash
     OR NEW.stored_filename IS DISTINCT FROM OLD.stored_filename
     OR NEW.size_bytes IS DISTINCT FROM OLD.size_bytes THEN
    RAISE EXCEPTION 'documents rows are immutable; upload a new version instead' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_documents_history
  BEFORE UPDATE OR DELETE ON documents
  FOR EACH ROW EXECUTE FUNCTION nlams_protect_document_history();

-- -----------------------------------------------------------------------------
-- 6. Compensation Assessments & Payment Ledger (Manual Entry — D4 Boundary)
-- -----------------------------------------------------------------------------
CREATE TABLE compensation_assessments (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_code   VARCHAR(60) NOT NULL,
  proposal_id       UUID NOT NULL REFERENCES acquisition_proposals(id) ON DELETE RESTRICT,
  parcel_id         UUID NOT NULL REFERENCES land_parcels(id) ON DELETE RESTRICT,
  version_no        INTEGER NOT NULL DEFAULT 1 CHECK (version_no >= 1),
  is_current        BOOLEAN NOT NULL DEFAULT TRUE,
  status            VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
                      CHECK (status IN ('DRAFT', 'FINANCE_VERIFIED', 'APPROVED', 'RETURNED', 'DISPUTED', 'SUPERSEDED')),
  currency          CHAR(3) NOT NULL DEFAULT 'INR',
  components        JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_amount_inr  NUMERIC(16,2) NOT NULL CHECK (total_amount_inr >= 0),
  legal_label       VARCHAR(120) NOT NULL DEFAULT 'ILLUSTRATIVE — NOT A LEGAL DETERMINATION',
  explanatory_notes TEXT,
  return_reason     TEXT,
  supporting_doc_id UUID REFERENCES documents(id) ON DELETE SET NULL,
  prepared_by       UUID REFERENCES users(id) ON DELETE SET NULL,
  verified_by       UUID REFERENCES users(id) ON DELETE SET NULL,
  verified_at       TIMESTAMPTZ,
  approved_by       UUID REFERENCES users(id) ON DELETE SET NULL,
  approved_at       TIMESTAMPTZ,
  is_demo           BOOLEAN NOT NULL DEFAULT FALSE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_comp_parcel_version UNIQUE (parcel_id, version_no),
  CONSTRAINT chk_comp_no_self_verify CHECK (verified_by IS NULL OR prepared_by IS NULL OR verified_by <> prepared_by),
  CONSTRAINT chk_comp_no_self_approve_prep CHECK (approved_by IS NULL OR prepared_by IS NULL OR approved_by <> prepared_by),
  CONSTRAINT chk_comp_no_self_approve_ver CHECK (approved_by IS NULL OR verified_by IS NULL OR approved_by <> verified_by)
);

CREATE UNIQUE INDEX uq_comp_one_current
  ON compensation_assessments(parcel_id)
  WHERE is_current = TRUE;

CREATE INDEX idx_comp_proposal ON compensation_assessments(proposal_id);

CREATE TRIGGER trg_comp_updated_at
  BEFORE UPDATE ON compensation_assessments
  FOR EACH ROW EXECUTE FUNCTION nlams_touch_updated_at();

CREATE TABLE compensation_payments (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_ref          VARCHAR(60) NOT NULL UNIQUE,
  assessment_id        UUID NOT NULL REFERENCES compensation_assessments(id) ON DELETE RESTRICT,
  parcel_id            UUID NOT NULL REFERENCES land_parcels(id) ON DELETE RESTRICT,
  proposal_id          UUID NOT NULL REFERENCES acquisition_proposals(id) ON DELETE RESTRICT,
  payee_name           VARCHAR(180) NOT NULL,
  payee_owner_id       UUID REFERENCES land_owners(id) ON DELETE SET NULL,
  amount_inr           NUMERIC(16,2) NOT NULL CHECK (amount_inr > 0),
  currency             CHAR(3) NOT NULL DEFAULT 'INR',
  payment_mode         VARCHAR(40) NOT NULL DEFAULT 'PFMS_DBT_MOCK',
  utr_reference        VARCHAR(80),
  status               VARCHAR(30) NOT NULL DEFAULT 'PENDING'
                         CHECK (status IN ('PENDING', 'APPROVED_FOR_PAYMENT', 'DISBURSED', 'DEPOSITED_IN_AUTHORITY', 'FAILED')),
  payment_date         DATE,
  retry_of_payment_id  UUID REFERENCES compensation_payments(id) ON DELETE SET NULL,
  failure_reason       TEXT,
  evidence_document_id UUID REFERENCES documents(id) ON DELETE SET NULL,
  initiated_by         UUID REFERENCES users(id) ON DELETE SET NULL,
  approved_by          UUID REFERENCES users(id) ON DELETE SET NULL,
  approved_at          TIMESTAMPTZ,
  notes                TEXT,
  is_demo              BOOLEAN NOT NULL DEFAULT FALSE,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_payment_no_self_approve CHECK (approved_by IS NULL OR initiated_by IS NULL OR approved_by <> initiated_by)
);

CREATE INDEX idx_payments_assessment ON compensation_payments(assessment_id);
CREATE INDEX idx_payments_proposal ON compensation_payments(proposal_id);

CREATE TRIGGER trg_payments_updated_at
  BEFORE UPDATE ON compensation_payments
  FOR EACH ROW EXECUTE FUNCTION nlams_touch_updated_at();

-- -----------------------------------------------------------------------------
-- 7. Affected Families & R&R Tracking (Manual Entry — D4 Boundary)
-- -----------------------------------------------------------------------------
CREATE TABLE affected_families (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_ref              VARCHAR(60) NOT NULL UNIQUE,
  proposal_id             UUID NOT NULL REFERENCES acquisition_proposals(id) ON DELETE RESTRICT,
  parcel_id               UUID REFERENCES land_parcels(id) ON DELETE SET NULL,
  head_of_family          VARCHAR(180) NOT NULL,
  member_count            INTEGER NOT NULL DEFAULT 1 CHECK (member_count >= 1 AND member_count <= 500),
  is_landowner            BOOLEAN NOT NULL DEFAULT FALSE,
  is_livelihood_dependent BOOLEAN NOT NULL DEFAULT FALSE,
  displacement_status     VARCHAR(30) NOT NULL DEFAULT 'NOT_DISPLACED'
                            CHECK (displacement_status IN ('NOT_DISPLACED', 'PENDING_RESETTLEMENT', 'DISPLACED', 'RESETTLED')),
  admin_category          VARCHAR(60),
  is_sc_st_flag           BOOLEAN NOT NULL DEFAULT FALSE,
  notes                   TEXT,
  is_demo                 BOOLEAN NOT NULL DEFAULT FALSE,
  created_by              UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_families_proposal ON affected_families(proposal_id);

CREATE TRIGGER trg_families_updated_at
  BEFORE UPDATE ON affected_families
  FOR EACH ROW EXECUTE FUNCTION nlams_touch_updated_at();

CREATE TABLE rr_entitlements (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id               UUID NOT NULL REFERENCES affected_families(id) ON DELETE RESTRICT,
  entitlement_code        VARCHAR(60) NOT NULL,
  title                   VARCHAR(200) NOT NULL,
  entitlement_kind        VARCHAR(20) NOT NULL DEFAULT 'MONETARY'
                            CHECK (entitlement_kind IN ('MONETARY', 'NON_MONETARY', 'BOTH')),
  assessed_amount_inr     NUMERIC(16,2) NOT NULL DEFAULT 0.00 CHECK (assessed_amount_inr >= 0),
  non_monetary_description TEXT,
  delivery_status         VARCHAR(30) NOT NULL DEFAULT 'RECORDED'
                            CHECK (delivery_status IN ('RECORDED', 'IN_PROGRESS', 'DELIVERED', 'WITHHELD', 'CANCELLED')),
  delivered_date          DATE,
  evidence_document_id    UUID REFERENCES documents(id) ON DELETE SET NULL,
  legal_label             VARCHAR(120) NOT NULL DEFAULT 'ILLUSTRATIVE — NOT A LEGAL DETERMINATION',
  notes                   TEXT,
  is_demo                 BOOLEAN NOT NULL DEFAULT FALSE,
  created_by              UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_family_entitlement_code UNIQUE (family_id, entitlement_code)
);

CREATE TRIGGER trg_rr_entitlements_updated_at
  BEFORE UPDATE ON rr_entitlements
  FOR EACH ROW EXECUTE FUNCTION nlams_touch_updated_at();

CREATE TABLE rr_infrastructure_milestones (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id     UUID NOT NULL REFERENCES acquisition_proposals(id) ON DELETE RESTRICT,
  colony_name     VARCHAR(180) NOT NULL,
  milestone_name  VARCHAR(200) NOT NULL,
  target_units    INTEGER NOT NULL DEFAULT 0 CHECK (target_units >= 0),
  completed_units INTEGER NOT NULL DEFAULT 0 CHECK (completed_units >= 0),
  status          VARCHAR(30) NOT NULL DEFAULT 'PLANNED'
                    CHECK (status IN ('PLANNED', 'IN_PROGRESS', 'COMPLETED', 'DELAYED')),
  target_date     DATE,
  completed_date  DATE,
  notes           TEXT,
  is_demo         BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_rr_milestones_proposal ON rr_infrastructure_milestones(proposal_id);

CREATE TRIGGER trg_rr_milestones_updated_at
  BEFORE UPDATE ON rr_infrastructure_milestones
  FOR EACH ROW EXECUTE FUNCTION nlams_touch_updated_at();

-- -----------------------------------------------------------------------------
-- 8. Field Verifications (Immutable Visit Payload; Review by Another User)
-- -----------------------------------------------------------------------------
CREATE TABLE field_verifications (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id     UUID NOT NULL REFERENCES acquisition_proposals(id) ON DELETE RESTRICT,
  parcel_id       UUID REFERENCES land_parcels(id) ON DELETE SET NULL,
  family_id       UUID REFERENCES affected_families(id) ON DELETE SET NULL,
  visited_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  gps_lat         NUMERIC(10,7) CHECK (gps_lat IS NULL OR (gps_lat >= -90 AND gps_lat <= 90)),
  gps_lon         NUMERIC(10,7) CHECK (gps_lon IS NULL OR (gps_lon >= -180 AND gps_lon <= 180)),
  gps_accuracy_m  NUMERIC(8,2) CHECK (gps_accuracy_m IS NULL OR gps_accuracy_m >= 0),
  location_source VARCHAR(25) NOT NULL DEFAULT 'MANUAL_FALLBACK'
                    CHECK (location_source IN ('GPS', 'MANUAL_FALLBACK')),
  checklist       JSONB NOT NULL DEFAULT '{}'::jsonb,
  outcome         VARCHAR(30) NOT NULL
                    CHECK (outcome IN ('VERIFIED', 'DISCREPANCY_FOUND', 'REQUIRES_RESURVEY')),
  notes           TEXT,
  officer_id      UUID REFERENCES users(id) ON DELETE SET NULL,
  review_status   VARCHAR(30) NOT NULL DEFAULT 'PENDING_REVIEW'
                    CHECK (review_status IN ('PENDING_REVIEW', 'REVIEWED_ACCEPTED', 'REVIEWED_REJECTED')),
  reviewed_by     UUID REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at     TIMESTAMPTZ,
  review_notes    TEXT,
  is_demo         BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_fv_no_self_review CHECK (reviewed_by IS NULL OR officer_id IS NULL OR reviewed_by <> officer_id)
);

CREATE INDEX idx_fv_proposal ON field_verifications(proposal_id);
CREATE INDEX idx_fv_parcel ON field_verifications(parcel_id);

CREATE OR REPLACE FUNCTION nlams_protect_field_verification()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'field_verifications records are immutable and cannot be deleted' USING ERRCODE = '55000';
  END IF;
  IF NEW.proposal_id IS DISTINCT FROM OLD.proposal_id
     OR NEW.parcel_id IS DISTINCT FROM OLD.parcel_id
     OR NEW.family_id IS DISTINCT FROM OLD.family_id
     OR NEW.visited_at IS DISTINCT FROM OLD.visited_at
     OR NEW.gps_lat IS DISTINCT FROM OLD.gps_lat
     OR NEW.gps_lon IS DISTINCT FROM OLD.gps_lon
     OR NEW.location_source IS DISTINCT FROM OLD.location_source
     OR NEW.checklist IS DISTINCT FROM OLD.checklist
     OR NEW.outcome IS DISTINCT FROM OLD.outcome
     OR NEW.notes IS DISTINCT FROM OLD.notes
     OR NEW.officer_id IS DISTINCT FROM OLD.officer_id THEN
    RAISE EXCEPTION 'field_verifications visit payload is immutable; create a follow-up visit instead' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_fv_immutable
  BEFORE UPDATE OR DELETE ON field_verifications
  FOR EACH ROW EXECUTE FUNCTION nlams_protect_field_verification();

-- Now link documents optional FKs
ALTER TABLE documents
  ADD CONSTRAINT fk_documents_family FOREIGN KEY (family_id) REFERENCES affected_families(id) ON DELETE RESTRICT,
  ADD CONSTRAINT fk_documents_verification FOREIGN KEY (verification_id) REFERENCES field_verifications(id) ON DELETE RESTRICT;

-- -----------------------------------------------------------------------------
-- 9. Append-Only SHA-256 Hash-Chained Audit Trail
-- -----------------------------------------------------------------------------
CREATE TABLE audit_events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seq_no          BIGSERIAL NOT NULL UNIQUE,
  actor_id        UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_username  VARCHAR(60),
  actor_role      VARCHAR(40),
  action          VARCHAR(80) NOT NULL,
  entity_type     VARCHAR(60) NOT NULL,
  entity_id       VARCHAR(80),
  request_id      VARCHAR(80),
  outcome         VARCHAR(20) NOT NULL CHECK (outcome IN ('SUCCESS', 'DENIED', 'FAILED')),
  before_snapshot JSONB,
  after_snapshot  JSONB,
  prev_hash       CHAR(64) NOT NULL,
  event_hash      CHAR(64) NOT NULL UNIQUE,
  event_ts_iso    VARCHAR(30) NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_entity ON audit_events(entity_type, entity_id);
CREATE INDEX idx_audit_created_at ON audit_events(created_at DESC);

CREATE TRIGGER trg_audit_events_append_only
  BEFORE UPDATE OR DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION nlams_prevent_append_only_mutation();
