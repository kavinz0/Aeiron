"""Versioned schema migrations (Alembic), run at startup.

Databases created before migrations existed (create_all, revision 0001) are stamped
at the baseline first. Before any upgrade of a database that already holds data, a
JSON export of the full dataset is written to BACKUP_DIR so nothing is lost if a
migration misbehaves.
"""
from __future__ import annotations

import json
import os
from datetime import datetime, timezone
from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import inspect

from .db import SessionLocal, engine

ROOT = Path(__file__).resolve().parent.parent
BASELINE = "0001"


def _config() -> Config:
    cfg = Config(str(ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(ROOT / "migrations"))
    return cfg


def backup_dir() -> Path:
    default = "/tmp/aerion-backups" if os.environ.get("VERCEL") else str(ROOT / "backups")
    return Path(os.environ.get("BACKUP_DIR", default))


def _backup(current: str | None) -> Path:
    from . import services  # local import: services imports models

    d = backup_dir()
    d.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    path = d / f"aerion-{current or 'none'}-{stamp}.json"
    with SessionLocal() as s:
        path.write_text(json.dumps({"dataset": services.export_json(s), "comparisons": services.list_comparisons(s)}, default=str))
    return path


def upgrade() -> list[str]:
    """Bring the database to head. Returns log lines (also useful in tests)."""
    cfg = _config()
    head = ScriptDirectory.from_config(cfg).get_current_head()
    log: list[str] = []
    with engine.begin() as conn:
        tables = set(inspect(conn).get_table_names())
        current = MigrationContext.configure(conn).get_current_revision()
        if current is None and "systems" in tables:
            cfg.attributes["connection"] = conn
            command.stamp(cfg, BASELINE)
            current = BASELINE
            log.append(f"stamped legacy schema at {BASELINE}")
    if current == head:
        return log
    if current is not None:
        log.append(f"backup written to {_backup(current)}")
    try:
        with engine.begin() as conn:
            cfg.attributes["connection"] = conn
            command.upgrade(cfg, "head")
    except Exception:
        # Another instance may have migrated concurrently; only re-raise if we're still behind.
        with engine.connect() as conn:
            if MigrationContext.configure(conn).get_current_revision() != head:
                raise
    log.append(f"upgraded {current or 'empty'} -> {head}")
    return log
