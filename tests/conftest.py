"""Shared fixtures: a throwaway test database, and a client whose requests never commit.

The tests need the Postgres from docker-compose.yml running. They create a separate database,
healthcare_test, from the SQL in db/init, so your dev data and the seed are never touched.
Set TEST_DATABASE_URL to use a different database, for example in CI.
"""

import os
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import psycopg
import pytest
from fastapi.testclient import TestClient
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict, make_conninfo
from psycopg.rows import dict_row

from app.config import Settings
from app.db import DbConnection, get_db
from app.main import app

SCHEMA_DIR = Path(__file__).resolve().parent.parent / "db" / "init"


def _test_database_url() -> str:
    return os.environ.get("TEST_DATABASE_URL") or make_conninfo(
        Settings().database_url, dbname="healthcare_test"
    )


@pytest.fixture(scope="session")
def database_url() -> str:
    """Recreate the test database once per run, with the same schema files Docker uses."""
    url = _test_database_url()
    name = conninfo_to_dict(url)["dbname"]
    # CREATE DATABASE can't run in a transaction, and needs a connection to some other database.
    with psycopg.connect(make_conninfo(url, dbname="postgres"), autocommit=True) as admin:
        admin.execute(sql.SQL("DROP DATABASE IF EXISTS {} WITH (FORCE)").format(sql.Identifier(name)))
        admin.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
    with psycopg.connect(url, autocommit=True) as conn:
        for schema_file in sorted(SCHEMA_DIR.glob("*.sql")):
            conn.execute(schema_file.read_text())
    return url


@pytest.fixture
def db(database_url: str) -> Iterator[DbConnection]:
    """One connection per test. Nothing commits, and the rollback at the end undoes every write."""
    with psycopg.connect(database_url, row_factory=dict_row) as conn:
        yield conn
        conn.rollback()


@pytest.fixture
def client(db: DbConnection) -> Iterator[TestClient]:
    """A client whose routes all use the test's connection, so the test can see their writes.

    Not used as a context manager, so the app's lifespan, which opens the real pool and seeds,
    doesn't run.
    """
    app.dependency_overrides[get_db] = lambda: db
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


def patient_body(**overrides: Any) -> dict[str, Any]:
    """A valid POST /patients body. Pass fields to change any of them."""
    return {
        "first_name": "Alex",
        "last_name": "Kim",
        "date_of_birth": "1980-06-15",
        "email": "alex.kim@example.com",
        "phone": "(800) 555-0100",
        "blood_type": "O+",
        "conditions": ["Hypertension"],
        "status": "active",
        "last_visit_date": "2026-11-02",
        "allergies_reviewed_at": "2026-10-01T15:00:00Z",
        "allergies": [
            {
                "allergen": "Penicillin",
                "criticality": "high",
                "recorded_at": "2026-10-01T15:00:00Z",
                "reactions": [{"description": "Anaphylaxis", "severity": "severe"}],
            }
        ],
        **overrides,
    }


@pytest.fixture
def create_patient(client: TestClient):
    """Create a patient through the API and return the response body."""

    def create(**overrides: Any) -> dict[str, Any]:
        response = client.post("/patients", json=patient_body(**overrides))
        assert response.status_code == 201, response.text
        return response.json()

    return create


@pytest.fixture
def create_note(client: TestClient):
    """Create a note through the API and return the response body."""

    def create(patient_id: str, text: str = "Follow-up visit.", recorded_at: str = "2026-11-02T16:00:00Z") -> dict[str, Any]:
        response = client.post(
            f"/patients/{patient_id}/notes", json={"recorded_at": recorded_at, "text": text}
        )
        assert response.status_code == 201, response.text
        return response.json()

    return create
