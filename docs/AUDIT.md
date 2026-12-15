# Phase 0 audit (2026-12-15)

Sources: repo at 6bc8248, live https://aerion-nu.vercel.app.

## Classification
| Area | Status | Notes |
|---|---|---|
| Overview | partial | real stats from DB; lacks recent activity detail, dataset health panel, projects |
| Propulsion Explorer (3D) | partial | 9 procedural models, cutaway/exploded/section, markers, presets, quality, WebGL fallback. Missing: flow view, fullscreen, visibility panel, hybrid/ramjet/scramjet/turboprop own models (mapped with caveat) |
| Engine Database | partial | search, filters, sort, profiles with provenance, CSV import/export. Missing: favorites, pagination, JSON import, discrepancy view, duplicate detection UI |
| Compare | complete (v1) | stored values, dot plot, derived values, gaps, saved comparisons, md/JSON report. Missing: radar, trade-off, historical, data-quality views |
| Performance Analysis | partial | thrust vs Isp map, quality table, calculator with formulas. Missing: sensitivity, uncertainty, unit converter, simulation studio |
| Research Library | partial | sources list, method, import. Missing: papers model, annotations, collections |
| Data Intelligence | complete (v1) | distribution, provenance, completeness, timeline. Missing: filters, publication trends, knowledge graph |
| Settings | complete (v1) | units, charts, motion, 3D quality, contrast, start page |
| Mission Design Lab | missing | |
| Engineering Notebook | missing | |
| Simulation Studio | missing | |
| PDF reports | missing | markdown/JSON only |
| Global search | partial | sidebar search routes to database only |
| Notifications / quick actions | missing | |
| Migrations | missing | create_all only; Alembic to be added before schema changes, with a pre-migration export |
| Persistence on live site | broken by design | SQLite in /tmp resets; fix in progress via Neon Postgres (code ready, needs install) |

Broken: none found in the last QA pass (all pages, 375/768/1440).

## Plan
Phases 1–9 as in DEVELOPMENT_STATUS.md. Working features are kept; v1 pages are restyled, not rebuilt.
