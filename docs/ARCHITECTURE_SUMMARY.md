# Architecture summary

- **frontend/** Next.js 16 App Router, React 19, Tailwind 4, R3F/drei for 3D, Plotly (basic dist, lazy) for charts. `src/lib` holds API client, units, settings; `src/three` holds the procedural model kit and viewer; pages fetch from `/api`. No physics in components: formulas live in the backend (`/api/calc`), the frontend only converts units for display.
- **backend/** FastAPI + SQLAlchemy 2. `app/units.py` (SI conversions), `calc.py` (formulas), `confidence.py` (grades), `services.py` (queries/serialization), `main.py` (routes). DB: SQLite locally; Postgres when `DATABASE_URL`/`POSTGRES_URL` is set (psycopg 3, NullPool on Vercel).
- **Data model:** Source, System, Spec (value SI + original value/unit, condition, kind, bound, source), SavedComparison, Activity, SeedMeta. Seed is idempotent and never touches user-origin rows.
- **Deploy:** Vercel Services (`vercel.json`): `/api/*` → backend, rest → frontend. Push to main deploys.
- **Tests:** backend pytest (35; `TEST_DATABASE_URL` for Postgres), frontend vitest + tsc + eslint + next build.
