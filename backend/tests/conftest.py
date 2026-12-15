import os
import tempfile

import pytest

_tmp = tempfile.mkdtemp()
os.environ.setdefault("BACKUP_DIR", f"{_tmp}/backups")
# TEST_DATABASE_URL runs the suite against Postgres; default is a throwaway SQLite file.
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", f"sqlite:///{_tmp}/test.db")

from fastapi.testclient import TestClient  # noqa: E402

from app import migrate  # noqa: E402
from app.db import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Base  # noqa: E402
from app.papers import ensure_papers  # noqa: E402
from app.seed import seed  # noqa: E402


@pytest.fixture()
def session():
    Base.metadata.drop_all(engine)
    with engine.begin() as c:
        c.exec_driver_sql("DROP TABLE IF EXISTS alembic_version")
    migrate.upgrade()  # tests run on the migrated schema, not create_all
    with SessionLocal() as s:
        seed(s)
        ensure_papers(s)
        yield s


@pytest.fixture()
def client(session):
    with TestClient(app) as c:
        yield c
