-- =============================================================================
-- Manual Reversibility Script for Migration 003 (NOT auto-run by migrate.js)
-- Removes ONLY the Phase 3 public_ref_* layer if an operator explicitly approves
-- rolling back migration 003. Never touches existing demo tables or audit_events.
-- =============================================================================

DROP TABLE IF EXISTS public_ref_rr_summaries;
DROP TABLE IF EXISTS public_ref_parcel_groups;
DROP TABLE IF EXISTS public_ref_events;
DROP TABLE IF EXISTS public_ref_projects;
DROP TABLE IF EXISTS public_ref_imports;
DELETE FROM schema_migrations WHERE filename = '003_public_reference_schema.sql';
