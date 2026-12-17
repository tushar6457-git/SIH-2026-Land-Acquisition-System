-- =============================================================================
-- NLAMS Migration 003: Public Reference Data Layer (Additive, Read-Only Domain)
-- Strictly separate from DEMO_FICTITIOUS operational tables so public research
-- records can never trigger demo awards, payments, compensation, possession,
-- or statutory lapse calculations.
-- ZERO DROP / TRUNCATE. Existing demo tables are completely untouched.
-- =============================================================================

CREATE TABLE public_ref_imports (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  package_name         VARCHAR(120) NOT NULL,
  schema_version       VARCHAR(40) NOT NULL,
  source_sha256        CHAR(64) NOT NULL,
  projects_count       INTEGER NOT NULL CHECK (projects_count >= 0),
  events_count         INTEGER NOT NULL CHECK (events_count >= 0),
  parcel_groups_count  INTEGER NOT NULL CHECK (parcel_groups_count >= 0),
  rr_summaries_count   INTEGER NOT NULL CHECK (rr_summaries_count >= 0),
  retrieved_at         DATE,
  metadata_json        JSONB NOT NULL DEFAULT '{}'::jsonb,
  imported_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_checked_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_public_ref_import_manifest UNIQUE (package_name, source_sha256)
);

CREATE TABLE public_ref_projects (
  id                             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_ref_key               VARCHAR(60) NOT NULL UNIQUE,
  record_category                VARCHAR(30) NOT NULL DEFAULT 'REFERENCE_PUBLIC'
                                   CHECK (record_category = 'REFERENCE_PUBLIC'),
  is_demo                        BOOLEAN NOT NULL DEFAULT FALSE
                                   CHECK (is_demo = FALSE),
  official_project_name          VARCHAR(300) NOT NULL,
  alternate_official_names       JSONB NOT NULL DEFAULT '[]'::jsonb,
  sector                         VARCHAR(120),
  state                          VARCHAR(80) NOT NULL,
  district                       VARCHAR(120) NOT NULL,
  tehsil_circle_block            TEXT,
  rural_urban                    VARCHAR(80),
  requiring_body                 TEXT,
  acquiring_authority            TEXT,
  legislation_applicable         TEXT,
  current_verified_stage         VARCHAR(120),
  -- Extent preserves original value/unit alongside documented conversions (NULL = Not Published)
  land_extent_original_value     NUMERIC(16,5),
  land_extent_original_unit      VARCHAR(60),
  land_extent_acres              NUMERIC(16,5),
  land_extent_hectares           NUMERIC(16,4),
  extent_scope_flag              VARCHAR(60) NOT NULL DEFAULT 'UNSPECIFIED'
                                   CHECK (extent_scope_flag IN (
                                     'DETAILED_SIA_TOTAL',
                                     'FOREST_LAND_ONLY',
                                     'PARTIAL_THREE_STATION_SUBSET',
                                     'UNSPECIFIED'
                                   )),
  corridor_length_notes          TEXT,
  -- Plot owners kept semantically distinct from confirmed PAF/family counts
  total_plots_acquired           INTEGER CHECK (total_plots_acquired IS NULL OR total_plots_acquired >= 0),
  direct_plot_owner_count        INTEGER CHECK (direct_plot_owner_count IS NULL OR direct_plot_owner_count >= 0),
  confirmed_paf_count            INTEGER CHECK (confirmed_paf_count IS NULL OR confirmed_paf_count >= 0),
  paf_count_note                 TEXT,
  pdf_count_estimated            INTEGER CHECK (pdf_count_estimated IS NULL OR pdf_count_estimated >= 0),
  pdf_count_range_note           TEXT,
  -- Statutory/financial outcomes remain NULL when unpublished (NEVER zero)
  award_declared_flag            BOOLEAN,
  compensation_assessed_inr      NUMERIC(16,2),
  compensation_disbursed_inr     NUMERIC(16,2),
  possession_status              VARCHAR(40) NOT NULL DEFAULT 'NOT_PUBLISHED',
  -- Indicative secondary location only (never authoritative cadastral polygons)
  indicative_lat                 NUMERIC(10,7) CHECK (indicative_lat IS NULL OR (indicative_lat >= -90 AND indicative_lat <= 90)),
  indicative_lon                 NUMERIC(10,7) CHECK (indicative_lon IS NULL OR (indicative_lon >= -180 AND indicative_lon <= 180)),
  original_coordinates_text      VARCHAR(120),
  spatial_precision              VARCHAR(80) NOT NULL DEFAULT 'NOT_FOUND_IN_VERIFIED_SOURCES',
  coordinate_origin              VARCHAR(60)
                                   CHECK (coordinate_origin IS NULL OR coordinate_origin = 'SECONDARY_REFERENCE_WIKIPEDIA'),
  coordinate_source_url          TEXT,
  coordinate_verification_status VARCHAR(40)
                                   CHECK (coordinate_verification_status IS NULL OR coordinate_verification_status IN ('VERIFIED', 'PARTIALLY_VERIFIED', 'CONFLICTING', 'UNVERIFIED')),
  is_authoritative_cadastral     BOOLEAN NOT NULL DEFAULT FALSE
                                   CHECK (is_authoritative_cadastral = FALSE),
  -- Discrepancy flags & secondary context kept isolated
  discrepancy_flags              JSONB NOT NULL DEFAULT '[]'::jsonb,
  secondary_context_note         TEXT,
  rcd_engineering_ref_note       TEXT,
  -- Eight mandatory provenance fields
  data_origin                    VARCHAR(40) NOT NULL
                                   CHECK (data_origin IN ('PUBLIC_OFFICIAL_SOURCE', 'SECONDARY_PRESS_SOURCE', 'SECONDARY_REFERENCE_WIKIPEDIA')),
  source_url                     TEXT NOT NULL,
  issuing_authority              TEXT NOT NULL,
  source_document                TEXT NOT NULL,
  published_at                   VARCHAR(30),
  retrieved_at                   DATE NOT NULL,
  source_page_or_reference       TEXT NOT NULL,
  verification_status            VARCHAR(30) NOT NULL
                                   CHECK (verification_status IN ('VERIFIED', 'PARTIALLY_VERIFIED', 'CONFLICTING', 'UNVERIFIED')),
  created_at                     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_pub_ref_projects_state ON public_ref_projects(state);
CREATE INDEX idx_pub_ref_projects_origin ON public_ref_projects(data_origin);
CREATE INDEX idx_pub_ref_projects_ver ON public_ref_projects(verification_status);

CREATE TRIGGER trg_pub_ref_projects_updated_at
  BEFORE UPDATE ON public_ref_projects
  FOR EACH ROW EXECUTE FUNCTION nlams_touch_updated_at();

CREATE TABLE public_ref_events (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key                VARCHAR(60) NOT NULL UNIQUE,
  project_id               UUID NOT NULL REFERENCES public_ref_projects(id) ON DELETE RESTRICT,
  project_ref_key          VARCHAR(60) NOT NULL,
  record_category          VARCHAR(30) NOT NULL DEFAULT 'REFERENCE_PUBLIC'
                             CHECK (record_category = 'REFERENCE_PUBLIC'),
  stage_code               VARCHAR(100) NOT NULL,
  sub_scope                TEXT,
  letter_ref_no            TEXT,
  -- Four distinct date fields (never collapsed or converted into lapse timers)
  notification_date        DATE,
  published_at             VARCHAR(30),
  event_date               DATE,
  notice_end_date          DATE,
  summary                  TEXT,
  -- Eight mandatory provenance fields
  data_origin              VARCHAR(40) NOT NULL
                             CHECK (data_origin IN ('PUBLIC_OFFICIAL_SOURCE', 'SECONDARY_PRESS_SOURCE', 'SECONDARY_REFERENCE_WIKIPEDIA')),
  source_url               TEXT NOT NULL,
  issuing_authority        TEXT NOT NULL,
  source_document          TEXT NOT NULL,
  retrieved_at             DATE NOT NULL,
  source_page_or_reference TEXT NOT NULL,
  verification_status      VARCHAR(30) NOT NULL
                             CHECK (verification_status IN ('VERIFIED', 'PARTIALLY_VERIFIED', 'CONFLICTING', 'UNVERIFIED')),
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_pub_ref_events_project ON public_ref_events(project_id);
CREATE INDEX idx_pub_ref_events_origin ON public_ref_events(data_origin);

CREATE TRIGGER trg_pub_ref_events_updated_at
  BEFORE UPDATE ON public_ref_events
  FOR EACH ROW EXECUTE FUNCTION nlams_touch_updated_at();

CREATE TABLE public_ref_parcel_groups (
  id                           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parcel_group_key             VARCHAR(60) NOT NULL UNIQUE,
  project_id                   UUID NOT NULL REFERENCES public_ref_projects(id) ON DELETE RESTRICT,
  project_ref_key              VARCHAR(60) NOT NULL,
  record_category              VARCHAR(30) NOT NULL DEFAULT 'REFERENCE_PUBLIC'
                                 CHECK (record_category = 'REFERENCE_PUBLIC'),
  unit_type                    VARCHAR(60) NOT NULL,
  parent_body                  TEXT,
  unit_name                    TEXT NOT NULL,
  portal_unit_name             TEXT,
  -- Intentionally NOT UNIQUE (preserves Mauja No. 29 duplicate & Mahuadanga 82/119 ambiguity)
  revenue_identifier           TEXT,
  land_category                VARCHAR(120),
  plot_count                   INTEGER CHECK (plot_count IS NULL OR plot_count >= 0),
  extent_original_value        NUMERIC(16,5),
  extent_original_unit         VARCHAR(60),
  extent_acres                 NUMERIC(16,5),
  extent_hectares              NUMERIC(16,4),
  sec11_sec19_listed_on_portal BOOLEAN,
  is_partial_subset_member     BOOLEAN NOT NULL DEFAULT FALSE,
  notes                        TEXT,
  -- Eight mandatory provenance fields
  data_origin                  VARCHAR(40) NOT NULL
                                 CHECK (data_origin IN ('PUBLIC_OFFICIAL_SOURCE', 'SECONDARY_PRESS_SOURCE', 'SECONDARY_REFERENCE_WIKIPEDIA')),
  source_url                   TEXT NOT NULL,
  issuing_authority            TEXT NOT NULL,
  source_document              TEXT NOT NULL,
  published_at                 VARCHAR(30),
  retrieved_at                 DATE NOT NULL,
  source_page_or_reference     TEXT NOT NULL,
  verification_status          VARCHAR(30) NOT NULL
                                 CHECK (verification_status IN ('VERIFIED', 'PARTIALLY_VERIFIED', 'CONFLICTING', 'UNVERIFIED')),
  created_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_pub_ref_parcels_project ON public_ref_parcel_groups(project_id);
CREATE INDEX idx_pub_ref_parcels_origin ON public_ref_parcel_groups(data_origin);
-- Non-unique index only for lookup speed (never unique on revenue_identifier!)
CREATE INDEX idx_pub_ref_parcels_rev_id ON public_ref_parcel_groups(revenue_identifier);

CREATE TRIGGER trg_pub_ref_parcels_updated_at
  BEFORE UPDATE ON public_ref_parcel_groups
  FOR EACH ROW EXECUTE FUNCTION nlams_touch_updated_at();

CREATE TABLE public_ref_rr_summaries (
  id                                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rr_summary_key                     VARCHAR(60) NOT NULL UNIQUE,
  project_id                         UUID NOT NULL REFERENCES public_ref_projects(id) ON DELETE RESTRICT,
  project_ref_key                    VARCHAR(60) NOT NULL,
  record_category                    VARCHAR(30) NOT NULL DEFAULT 'REFERENCE_PUBLIC'
                                       CHECK (record_category = 'REFERENCE_PUBLIC'),
  -- Plot owners kept distinct from confirmed PAF/family count
  direct_plot_owner_count            INTEGER CHECK (direct_plot_owner_count IS NULL OR direct_plot_owner_count >= 0),
  confirmed_paf_count                INTEGER CHECK (confirmed_paf_count IS NULL OR confirmed_paf_count >= 0),
  indirect_affected_households_approx INTEGER CHECK (indirect_affected_households_approx IS NULL OR indirect_affected_households_approx >= 0),
  displaced_families_estimated       INTEGER CHECK (displaced_families_estimated IS NULL OR displaced_families_estimated >= 0),
  affected_houses_description        TEXT,
  key_mitigations                    JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Eight mandatory provenance fields
  data_origin                        VARCHAR(40) NOT NULL
                                       CHECK (data_origin IN ('PUBLIC_OFFICIAL_SOURCE', 'SECONDARY_PRESS_SOURCE', 'SECONDARY_REFERENCE_WIKIPEDIA')),
  source_url                         TEXT NOT NULL,
  issuing_authority                  TEXT NOT NULL,
  source_document                    TEXT NOT NULL,
  published_at                       VARCHAR(30),
  retrieved_at                       DATE NOT NULL,
  source_page_or_reference           TEXT NOT NULL,
  verification_status                VARCHAR(30) NOT NULL
                                       CHECK (verification_status IN ('VERIFIED', 'PARTIALLY_VERIFIED', 'CONFLICTING', 'UNVERIFIED')),
  created_at                         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_pub_ref_rr_project ON public_ref_rr_summaries(project_id);
CREATE INDEX idx_pub_ref_rr_origin ON public_ref_rr_summaries(data_origin);

CREATE TRIGGER trg_pub_ref_rr_updated_at
  BEFORE UPDATE ON public_ref_rr_summaries
  FOR EACH ROW EXECUTE FUNCTION nlams_touch_updated_at();
