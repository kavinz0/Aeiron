from __future__ import annotations

import os
from pathlib import Path

from sqlalchemy import create_engine, event
from sqlalchemy.pool import NullPool
from sqlalchemy.orm import DeclarativeBase, sessionmaker


class Base(DeclarativeBase):
    pass


def normalize(url: str) -> str:
    # Neon/Vercel hand out postgres:// or postgresql://; SQLAlchemy needs the psycopg (v3) driver named.
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


def default_url() -> str:
    url = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL")
    if url:
        return normalize(url)
    # Serverless filesystems are read-only except /tmp; data there is ephemeral.
    if os.environ.get("VERCEL"):
        return "sqlite:////tmp/aerion.db"
    return f"sqlite:///{Path(__file__).resolve().parent.parent / 'aerion.db'}"


def make_engine(url: str | None = None):
    url = url or default_url()
    if url.startswith("sqlite"):
        kw = {"connect_args": {"check_same_thread": False}}
    elif os.environ.get("VERCEL"):
        kw = {"poolclass": NullPool}  # serverless instances freeze between requests; let Neon's pooler hold connections
    else:
        kw = {"pool_pre_ping": True}
    eng = create_engine(url, **kw)
    if url.startswith("sqlite"):
        @event.listens_for(eng, "connect")
        def _fk(conn, _):  # enforce foreign keys in SQLite
            conn.execute("PRAGMA foreign_keys=ON")
    return eng


engine = make_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_session():
    s = SessionLocal()
    try:
        yield s
    finally:
        s.close()
