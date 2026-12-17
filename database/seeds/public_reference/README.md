# NLAMS Public Reference Data Pack

Extracted from **NLAMS Official Land Acquisition Research.docx**, Sections F.2 and F.3. The research report states a retrieval cut-off of **2026-12-16**. The JSON and CSV source values are preserved; this pack does not independently update or reinterpret the research.

## Files

- `nlams_public_reference_seed.json` — canonical nested import package (schema version 1.1.0)
- `projects_public_ref.csv` — 3 project records
- `village_station_extents_public_ref.csv` — 20 village/station aggregate rows
- `statutory_events_public_ref.csv` — 19 historical/public notice events
- `rr_aggregate_summaries_public_ref.csv` — 2 aggregate R&R summaries

## Extraction validation

- JSON parses successfully.
- CSV headers and row widths are consistent.
- Pakur's 13 detailed SIA rows sum to **47.280 acres** and **329 plots**.
- No unique constraint should be placed on `mauza_no` / `revenue_identifier`; use `parcel_group_key`.
- The JSON and CSV records are extracted from the same report. Treat JSON as the canonical nested representation and CSVs as normalized cross-check/import alternatives; do not import both sets as separate duplicate entities.

## Non-negotiable interpretation rules

1. Keep all reference records separate from the application's existing `DEMO_FICTITIOUS` demo/transaction records. Never truncate, reset, overwrite, or relabel the existing demo data.
2. All `null` awards, compensation amounts, disbursements, possession values, PAF/PDF counts, or coordinates mean **not published / not established in retrieved public sources**. Never convert them to zero.
3. **Pakur:** 47.280 acres / 329 plots across 13 Mauza aggregates is the detailed SIA table total. The report records a 47.17-acre GP prose summary (a -0.110-acre variance), duplicate Mauza No. 29 mappings, and two Mahuadanga rows with unresolved No. 82/119 mapping. Key rows by `parcel_group_key`, preserve the conflicts, and log them visibly. The SIA route length (7.23 km) and later RCD execution length (6.340 km) are distinct documented figures. RCD engineering figures 3685.06 / 3685.055 have no verified monetary unit and are not land-acquisition compensation.
4. **Pakur direct count semantics:** the report's JSON uses `paf_count_direct: 329`, but the narrative describes 329 as directly affected **plot owners** matching 329 acquired plots. Do not display this as 329 families/PAFs unless Antigravity verifies that interpretation in the cited primary report. Prefer a separate `direct_plot_owner_count` concept and leave family/PAF count unknown unless clearly supported.
5. **Gondalpura:** 219.80 hectares (543.1376 acres) refers to **forest land only** for Gondalpura PF and Hahe PF. Private raiyat land extent is not found. Never label 219.80 ha as private/acquired raiyat area. Adani Enterprises attribution, 783 displaced families, 176 MT reserve, and the Mahugai Kala Gram Sabha detail are secondary press context only (`SECONDARY_PRESS_SOURCE`, partially verified), never official project facts.
6. **Barkagaon coordinates:** 23.8553, 85.2150 are an indicative Barkagaon CD Block/HQ location sourced from Wikipedia, not a mine coordinate, project centroid, polygon, or cadastral boundary. Label as secondary and indicative only. Pakur and Patna coordinates remain null.
7. **Patna Metro:** 0.59579 acres / 0.2411 ha is a **partial verified subset across three quantified station sub-parcels**, not the full Metro acquisition footprint. Exclude the ambiguous/truncated 0.645-acre entry. Preserve the Rukanpura Sadikpur/Sakidpur spelling conflict.
8. Final statutory Awards, compensation assessment/disbursement, and physical possession are not found for all three projects. Keep public-reference compensation and payment fields null / not published. Do not treat Pakur's RCD engineering figures as compensation.
9. Preserve separate `notification_date`, `published_at`, `event_date`, and `notice_end_date`; don't infer statutory deadlines or legal lapse timers from public notice windows.
10. Keep source URL, issuing authority, document title, publication/retrieval dates, page/table reference, origin tier, and verification status visible and traceable. Do not invent direct PDF child links where the report only has an official directory URL.
11. This is a research-backed academic prototype dataset, not a live government integration, legal determination, cadastral dataset, or compensation ledger. The report notes that some district/NIC/S3WaaS PDFs do not carry explicit OGDL metadata; preserve attribution and do not claim blanket reuse rights or redistribute source PDFs unnecessarily.

## Install location

Unzip at the **repository root** so that files land under:

`database/seeds/public_reference/`

Then ask Antigravity to inspect the existing PostgreSQL schema and implement an additive, idempotent import. Do not run the importer until schema mapping and tests are complete. Do not run `DROP`, `TRUNCATE`, or a destructive reseed.
