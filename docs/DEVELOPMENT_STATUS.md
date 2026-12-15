# Development status

_Recovery notes: read this first after a context reset._

**Phase:** 0 complete → starting Phase 1.

## Completed
- v1 platform live (see AUDIT.md for classification).
- Phase 0: audit, skills audit, reference index (4 provided images + 23 links, 1 visually reviewed via screenshot), design analysis, design system, component and motion guidelines.
- Postgres support in backend (6bc8248); waiting on Kavin to install Neon in Vercel.

## Decisions
- Palette from the brief; Newsreader kept for titles only; Geist/Geist Mono for UI and numbers.
- Migrations: Alembic with a JSON export backup before each upgrade.
- PDF: decide in Phase 8 between print route + server PDF (fpdf2) — no client-side canvas screenshots of data.
- Conceptual visuals (flow, unbuilt engines) always labeled "Conceptual".

## Phases
1 shell + tokens · 2 Overview + DB upgrades · 3 3D lab · 4 Workbench + Simulation · 5 Compare · 6 Mission Lab · 7 Research + graph · 8 Notebook + PDF · 9 search + QA.

## Known issues
- Live data resets until Postgres is connected.

## Tests
Done: backend 35 (SQLite + Postgres 16), frontend vitest 12, tsc, eslint, build.
Remaining: per-phase.

## Next exact task
Phase 1: replace tokens in frontend/src/app/globals.css with visual-direction.md values; add Mission Lab + Notebook routes to shell nav; build top bar (breadcrumbs, Cmd+K, notifications, quick actions).
