# Development status

_Recovery notes: read this first after a context reset._

**Phase:** 2 complete → starting Phase 3.

## Completed
- v1 platform live (see AUDIT.md for classification).
- Phase 0: audit, skills audit, reference index (4 provided images + 23 links, 1 visually reviewed via screenshot), design analysis, design system, component and motion guidelines.
- Postgres support in backend (6bc8248); waiting on Kavin to install Neon in Vercel.
- Phase 1: palette tokens swapped app-wide, sidebar with Mission Lab and Notebook (honest "not built yet" pages), top bar with breadcrumbs, Cmd+K palette (systems via API, pages, actions, recent searches, filters, keyboard nav), quick actions, notifications from /api/notifications, workspace menu. Timestamps now emitted with UTC offset.
- Phase 2: Alembic migrations (0001 baseline, 0002 favorites) with JSON backup before upgrades; favorites (API + list star + profile + filter); server pagination (page/page_size, unpaged still supported); JSON import alongside CSV; near-duplicate name and value-discrepancy warnings on import; source discrepancies on profiles (same parameter/condition/operating point/note, >1% apart: RD-180 mass, Vulcain 2 vacuum thrust); Overview rebuilt (hero, Explore/Mission/Search actions, completeness, dataset health, Isp strip by condition, technologies with gaps); primary buttons use accent; breadcrumb shows record names.

## Decisions
- Palette from the brief; Newsreader kept for titles only; Geist/Geist Mono for UI and numbers.
- Migrations: Alembic with a JSON export backup before each upgrade.
- PDF: decide in Phase 8 between print route + server PDF (fpdf2) — no client-side canvas screenshots of data.
- Conceptual visuals (flow, unbuilt engines) always labeled "Conceptual".

## Phases
1 shell + tokens · 2 Overview + DB upgrades · 3 3D lab · 4 Workbench + Simulation · 5 Compare · 6 Mission Lab · 7 Research + graph · 8 Notebook + PDF · 9 search + QA.

## Known issues
- Live data resets until Postgres is connected.
- Explorer: marker labels overlap at some camera angles (fix in Phase 3).

## Tests
Done: backend 45 (SQLite + Postgres 16, incl. migration tests), frontend vitest 12, tsc, eslint, build, screenshots 1440/390 of Overview, Database, profile.
Remaining: per-phase.

## Next exact task
Phase 3: 3D lab: fix label collisions, add conceptual flow view (labelled), fullscreen, component visibility panel, view presets, perf monitor; models for hybrid, ramjet, turboprop, scramjet; electric plume refinement.
