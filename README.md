# Aerion

A research environment for aerospace propulsion data. Every value in Aerion carries its source, the condition it was measured at, what kind of value it is (published, measured, reported, calculated, estimated, simulated) and a confidence grade derived from those facts.

This is a software-only research tool. It does not cover propellant formulation, fabrication or engine testing.

## What it does

| Section | What you can do |
| --- | --- |
| Overview | Interactive turbofan cutaway, live dataset readout, recent activity, saved comparisons |
| Propulsion Explorer | Five procedural 3D architectures (turbofan, liquid rocket, solid motor, Hall thruster, gridded ion) with numbered components in flow order, inspection panel, exploded view, section cut, camera presets |
| Engine Database | Search, filter (family, category, country, status, thrust/Isp/power ranges with condition), sort, select up to six to compare, CSV/JSON export. Each system has a profile with specs, derived values, a context chart, numbered references and its limitations |
| Compare Systems | Side-by-side values grouped by parameter and condition, notes on what cannot be compared, a per-row chart, calculated values, gaps, saved comparisons, Markdown and JSON reports |
| Performance Analysis | Thrust against Isp at matching conditions, data-quality table, calculator (Isp, mass flow, exhaust velocity, T/W, electric efficiency, jet power) with units and assumptions |
| Research Library | All sources with provenance, the grading method, CSV import with preview, validation and duplicate detection |
| Data Intelligence | Category distribution, completeness matrix, category statistics (only same-condition values, only with three or more systems), timeline, provenance mix, manufacturers, research gaps |
| Settings | Units (N/kN/MN/lbf, kg/t/lb, W/kW/hp, MPa/bar/psi), shown-as-published column, chart scale, motion, 3D quality, contrast, start page |

## Run it on a Mac

Requirements: Python 3.12+, Node 22+, pnpm (`corepack enable`).

```bash
# 1. API (http://127.0.0.1:8000, docs at /docs)
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload

# 2. Web app (http://localhost:3000), in a second terminal
cd frontend
pnpm install
pnpm dev
```

The API creates `backend/aerion.db` (SQLite) and loads the curated dataset on first start. Re-running the seed is safe: `python -m app.seed` updates curated records and never touches records you imported.

To use PostgreSQL instead, `pip install "psycopg[binary]"` and set `DATABASE_URL=postgresql+psycopg://user:pass@host/db`.

## Tests and checks

```bash
cd backend && pytest                      # 34 tests: units, calculations, seed data, API, import/export
cd frontend && pnpm test                  # 12 tests: unit parity with the API, condition pairing, components
cd frontend && pnpm typecheck && pnpm lint && pnpm build
```

## Deployment

`vercel.json` deploys both parts as one Vercel project using Vercel Services (beta): `/api/*` goes to the FastAPI service, everything else to Next.js. Pushing to `main` deploys production.

On Vercel the API uses SQLite in `/tmp`, which is ephemeral: each new function instance starts from the curated seed, so imports and saved comparisons do not persist there. Set `DATABASE_URL` to a hosted Postgres (for example Neon from the Vercel Marketplace) for persistent data.

## Project layout

```
backend/app/
  units.py        exact unit definitions and conversion (all storage in SI)
  calc.py         Isp, mass flow, exhaust velocity, T/W, electric efficiency, jet power
  params.py       parameters, conditions, kinds, categories
  seed_data.py    curated systems and sources, each value with source, condition and kind
  confidence.py   grading rules
  services.py     search, comparison, derived values, intelligence, import/export
  main.py         FastAPI routes
frontend/src/
  app/            one folder per section
  components/     shell, charts, provenance marks, values with unit conversion
  three/          procedural models, viewer, component catalog
  lib/            API client, settings, units, plotting helpers
docs/DATA.md      data method, confidence grades, known limitations
```

## Data

See [docs/DATA.md](docs/DATA.md). In short: 24 systems and 32 sources, verified against primary pages where they exist (NASA, ESA, L3Harris, SpaceX, Blue Origin, Safran, MTU, GE, USAF) and Wikipedia otherwise, which is marked as secondary and graded C. Nothing is estimated to fill a gap; missing values are shown as missing.
