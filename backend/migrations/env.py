from alembic import context

from app import models  # noqa: F401  (registers tables on Base.metadata)
from app.db import Base, engine

target_metadata = Base.metadata


def run() -> None:
    conn = context.config.attributes.get("connection")
    if conn is not None:
        _configure(conn)
        return
    with engine.connect() as c:
        _configure(c)


def _configure(conn) -> None:
    # Batch mode lets ALTER TABLE work on SQLite.
    context.configure(connection=conn, target_metadata=target_metadata, render_as_batch=True, compare_type=True)
    with context.begin_transaction():
        context.run_migrations()


run()
