"""Migrations must produce exactly the ORM schema, upgrade legacy create_all databases, and back up first."""
import json
import os
import subprocess
import sys
import textwrap
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def run(code: str, db: Path, tmp: Path) -> str:
    env = {**os.environ, "DATABASE_URL": f"sqlite:///{db}", "BACKUP_DIR": str(tmp / "bk")}
    out = subprocess.run([sys.executable, "-c", textwrap.dedent(code)], cwd=ROOT, env=env, capture_output=True, text=True)
    assert out.returncode == 0, out.stderr
    return out.stdout


def test_fresh_database_matches_models(tmp_path):
    out = run("""
        from alembic.autogenerate import compare_metadata
        from alembic.runtime.migration import MigrationContext
        from app import migrate
        from app.db import Base, engine
        print(migrate.upgrade())
        with engine.connect() as c:
            print("DIFF", compare_metadata(MigrationContext.configure(c), Base.metadata))
    """, tmp_path / "fresh.db", tmp_path)
    assert "DIFF []" in out


def test_legacy_database_is_stamped_backed_up_and_upgraded(tmp_path):
    db = tmp_path / "legacy.db"
    # A v1 database: baseline tables only (no favorites), seeded.
    run("""
        from app.db import Base, engine, SessionLocal
        from app.seed import seed
        tables = [t for n, t in Base.metadata.tables.items() if n not in ("favorites", "papers", "paper_notes", "collections", "notebook_entries")]
        Base.metadata.create_all(engine, tables=tables)
        with SessionLocal() as s: seed(s)
    """, db, tmp_path)
    out = run("from app import migrate; print(migrate.upgrade()); print(migrate.upgrade())", db, tmp_path)
    assert "stamped legacy schema at 0001" in out and "upgraded 0001 ->" in out
    assert out.strip().endswith("[]")  # second run is a no-op
    backups = list((tmp_path / "bk").glob("aerion-0001-*.json"))
    assert len(backups) == 1 and len(json.loads(backups[0].read_text())["dataset"]["systems"]) > 0
