# Development status

_Recovery notes: read this first after a context reset._

**Phase:** 9 complete. All phases 0–9 delivered; remaining items are listed under Next task.

## Completed
- v1 platform live (see AUDIT.md for classification).
- Phase 0: audit, skills audit, reference index (4 provided images + 23 links, 1 visually reviewed via screenshot), design analysis, design system, component and motion guidelines.
- Postgres support in backend (6bc8248); waiting on Kavin to install Neon in Vercel.
- Phase 1: palette tokens swapped app-wide, sidebar with Mission Lab and Notebook (honest "not built yet" pages), top bar with breadcrumbs, Cmd+K palette (systems via API, pages, actions, recent searches, filters, keyboard nav), quick actions, notifications from /api/notifications, workspace menu. Timestamps now emitted with UTC offset.
- Phase 2: Alembic migrations (0001 baseline, 0002 favorites) with JSON backup before upgrades; favorites (API + list star + profile + filter); server pagination (page/page_size, unpaged still supported); JSON import alongside CSV; near-duplicate name and value-discrepancy warnings on import; source discrepancies on profiles (same parameter/condition/operating point/note, >1% apart: RD-180 mass, Vulcain 2 vacuum thrust); Overview rebuilt (hero, Explore/Mission/Search actions, completeness, dataset health, Isp strip by condition, technologies with gaps); primary buttons use accent; breadcrumb shows record names.
- Phase 3: procedural models for every category (new: afterburning turbojet, turboprop, ramjet, airframe-integrated scramjet, hybrid rocket; ramjet/hybrid labelled as having no linked records). Viewer adds conceptual flow particles (path, duct radius and speed per model; amber after the heat-addition point, cyan for electric; labelled "Not a simulation"), component visibility panel, fullscreen, performance readout (fps, draw calls, triangles), label collision avoidance (re-laid out after fonts load). Parts whose materials were created outside their Part (nacelle vanes, solid/hybrid grain, turbopump volutes) now highlight, fade and clip with it. LOD: particle count, lathe segments, blade counts and shadows scale with the quality setting; WebGL fallback unchanged.

- Phase 4: Simulation Studio on /analysis (#studio): all six calculator relations mirrored client-side in lib/sim.ts with the backend's refusals; ± input ranges give worst-case corner bounds (labelled not statistical); sensitivity sweep chart with band from other inputs; ±10% one-at-a-time sensitivity bars; fill inputs from a stored record at one condition (origin noted, dropped on edit); scenarios saved in this browser (moves to the Notebook in Phase 8) and shareable as ?s= links. Unit converter panel (force, mass, power, pressure, length, TSFC, BSFC).
- Phase 5: Comparison Studio on /compare: descriptive insights (largest spreads in shared rows, grade-D caution, era span; never a winner), profile radar (only parameters every system has at one condition, each axis scaled to its max, table of %), trade-off scatter (two rows, one condition per axis), history (value against first operation year), data-quality grid (grade mix, values, sources, missing expected parameters). Existing table, row chart, derived values, saved comparisons and reports kept.
- Phase 6: Mission Design Lab replaces the placeholder: 7 steps (mission, vehicle, propulsion, Δv budget, propellant, burn, review). Δv computed from two-body mechanics (Hohmann, escape, ascent = circular speed + user-entered losses, or custom); no Δv constants invented. Single stage with tank mass proportional to propellant, with the single-stage ceiling refused explicitly. Engine from a stored rocket/electric record or manual. Burn time, accelerations, T/W (lift-off warning), long-burn caveat. To-scale orbit sketch, assumptions, shareable ?m= link. lib/mission.ts tested against textbook LEO→GEO and escape figures.
- Phase 7: migration 0003 (papers, paper_notes, collections). 8 papers recorded from their NTRS catalogue pages on 2026-12-15 (NEXT LDT, X-43A Mach 10, paraffin/MWCNT hybrid fuel, SSME 30 years, RL10 Atlas→Shuttle/Centaur, SPT-100 at LeRC, F-1, NACA ramjet combustor); inserted by ensure_papers without overwriting. X-51A DTIC report left out: its page gives no authors or date. Library: papers with search/topic, notes, collections. Knowledge graph (/api/graph) from stored links only, deterministic FR layout, type toggles, neighbour list. Data Intelligence: family filter and publication-year chart (/api/trends). Backend 49 tests on SQLite and Postgres.
- Phase 8: migration 0004 (notebook_entries: title, Markdown body, tags, linked record slugs and paper ids validated on write, optional scenario/mission/comparison share token). /api/notebook CRUD. /notebook page: list with search and tag filter, Markdown editor with preview (safe subset rendered as React elements, no HTML), record and paper pickers, PDF and Markdown export, two-step delete. "Save to notebook" in Simulation Studio, Mission Lab review step and Compare. Server PDFs (fpdf2, core fonts, text only): /api/reports/system/{slug}.pdf, /api/reports/compare.pdf, /api/reports/notebook/{id}.pdf; every record's PDF is rendered in tests. Backend 52 tests on SQLite and Postgres; frontend 26.
- Shared component: AsteroidBeltPlanet (vendored three.js stipple illustration, components/ui) as a banner on Mission Lab; lint fixes only (refs synced in a layout effect, WebGL-failure setState annotated). CloudShader (daytime sky shader) not integrated: hardcoded sun glow and blue-sky look conflict with the palette and it carries no data meaning.
- Phase 9: Cmd+K search also finds papers (opens the Library filtered to it) and notebook entries. QA screenshots of all 11 routes at 1440, 1024, 768 and 390: fixed record-page action row overflow on phones, Mission Lab three-column squeeze at 1024 (aside now drops under the steps below xl), palette focus ring (global :focus-visible moved into @layer base so utilities can override it). Worst-case notebook data (unbroken 180-char title, 300-char word, long tag) wraps on phones and renders to PDF. ARCHITECTURE_SUMMARY rewritten.
## Decisions
- Palette from the brief; Newsreader kept for titles only; Geist/Geist Mono for UI and numbers.
- Migrations: Alembic with a JSON export backup before each upgrade.
- PDF: server-side fpdf2 with core fonts; symbols outside Latin-1 are transliterated (Δ → delta-, ṁ → mdot).
- Conceptual visuals (flow, unbuilt engines) always labeled "Conceptual".

## Phases
1 shell + tokens · 2 Overview + DB upgrades · 3 3D lab · 4 Workbench + Simulation · 5 Compare · 6 Mission Lab · 7 Research + graph · 8 Notebook + PDF · 9 search + QA.

## Known issues
- Live data resets until Postgres is connected.

## Tests
Done: backend 45 (SQLite + Postgres 16, incl. migration tests), frontend vitest 24, tsc, eslint, build, screenshots 1440/390 of Overview, Database, profile, Explorer (all 10 models, flow, section, explode + hidden part).
Remaining: per-phase.

## Next exact task
Hosted Postgres (Neon via Vercel Marketplace) is waiting on the owner to install it; until then user data on Vercel resets when the function's /tmp is recycled. After install: confirm DATABASE_URL/POSTGRES_URL is set, redeploy, and check that a notebook entry survives a redeploy.
