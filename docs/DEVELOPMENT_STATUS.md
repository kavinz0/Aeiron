# Development status

_Recovery notes: read this first after a context reset._

**Phase:** 1 complete → starting Phase 2.

## Completed
- v1 platform live (see AUDIT.md for classification).
- Phase 0: audit, skills audit, reference index (4 provided images + 23 links, 1 visually reviewed via screenshot), design analysis, design system, component and motion guidelines.
- Postgres support in backend (6bc8248); waiting on Kavin to install Neon in Vercel.
- Phase 1: palette tokens swapped app-wide, sidebar with Mission Lab and Notebook (honest "not built yet" pages), top bar with breadcrumbs, Cmd+K palette (systems via API, pages, actions, recent searches, filters, keyboard nav), quick actions, notifications from /api/notifications, workspace menu. Timestamps now emitted with UTC offset.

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
Done: backend 35 (SQLite + Postgres 16), frontend vitest 12, tsc, eslint, build.
Remaining: per-phase.

## Next exact task
Phase 2: Overview rebuild (hero, real stats incl. dataset health, activity, featured technologies) and DB upgrades (favorites, pagination, JSON import, duplicate detection, discrepancies), Alembic migrations with backup.
