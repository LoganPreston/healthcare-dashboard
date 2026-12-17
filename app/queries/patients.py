"""SQL for reading patients. Each function returns Pydantic models, ready to send."""

from typing import Literal
from uuid import UUID

from psycopg import sql

from app.db import DbConnection
from app.models import Patient, PatientPage, PatientStatus

# A leading "-" means descending. Each key maps to a fixed ORDER BY clause, so user input
# never reaches the SQL. The trailing id makes the order stable, so rows with equal values
# can't swap between pages.
PatientSort = Literal[
    "name", "-name", "age", "-age", "last_visit", "-last_visit", "status", "-status"
]
_ORDER_BY: dict[str, sql.Composable] = {
    "name": sql.SQL("p.last_name, p.first_name, p.id"),
    "-name": sql.SQL("p.last_name DESC, p.first_name DESC, p.id"),
    # Age ascending means youngest first, so the most recent birth date first.
    "age": sql.SQL("p.date_of_birth DESC, p.id"),
    "-age": sql.SQL("p.date_of_birth, p.id"),
    # Patients who were never seen go last in both directions.
    "last_visit": sql.SQL("p.last_visit_date NULLS LAST, p.id"),
    "-last_visit": sql.SQL("p.last_visit_date DESC NULLS LAST, p.id"),
    "status": sql.SQL("p.status, p.last_name, p.first_name, p.id"),
    "-status": sql.SQL("p.status DESC, p.last_name, p.first_name, p.id"),
}

# Every patient column, plus allergies built into nested JSON by Postgres. psycopg turns
# that JSON into Python lists and dicts, which match AllergyDetails field for field. The
# result is one row per patient, so one query loads everything, with no extra query per allergy.
_PATIENT_SELECT = sql.SQL("""
    SELECT p.*, COALESCE(a.allergies, '[]'::json) AS allergies
    FROM patients p
    LEFT JOIN LATERAL (
        SELECT json_agg(
            json_build_object(
                'allergen', pa.allergen,
                'criticality', pa.criticality,
                'recorded_at', pa.recorded_at,
                'reactions', COALESCE(r.reactions, '[]'::json)
            )
            ORDER BY pa.allergen
        ) AS allergies
        FROM patient_allergies pa
        LEFT JOIN LATERAL (
            SELECT json_agg(
                json_build_object('description', ar.description, 'severity', ar.severity)
                ORDER BY ar.description
            ) AS reactions
            FROM allergy_reactions ar
            WHERE ar.allergy_id = pa.id
        ) r ON true
        WHERE pa.patient_id = p.id
    ) a ON true
""")


def get_patient(db: DbConnection, patient_id: UUID) -> Patient | None:
    row = db.execute(
        sql.SQL("{select} WHERE p.id = %s").format(select=_PATIENT_SELECT), (patient_id,)
    ).fetchone()
    # The row is a dict of column name to value; Pydantic validates and converts it.
    return Patient.model_validate(row) if row else None


def _escape_like(term: str) -> str:
    """Make % and _ in user input match literally, instead of acting as LIKE wildcards."""
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def list_patients(
    db: DbConnection,
    *,
    page: int,
    page_size: int,
    search: str | None,
    status: PatientStatus | None,
    sort: PatientSort,
) -> PatientPage:
    # Build the WHERE clause from whichever filters were given. Values always go in as
    # parameters (%s), never pasted into the SQL text.
    conditions: list[sql.Composable] = []
    params: list[object] = []
    if search and search.strip():
        pattern = f"%{_escape_like(search.strip())}%"
        # Matches "kim", "alex", or "alex kim" in any case.
        conditions.append(sql.SQL(
            "(p.first_name || ' ' || p.last_name ILIKE %s"
            " OR p.last_name || ', ' || p.first_name ILIKE %s"
            " OR p.email ILIKE %s)"
        ))
        params += [pattern, pattern, pattern]
    if status:
        conditions.append(sql.SQL("p.status = %s"))
        params.append(status)

    where = sql.SQL("WHERE ") + sql.SQL(" AND ").join(conditions) if conditions else sql.SQL("")

    count_row = db.execute(
        sql.SQL("SELECT count(*) AS total FROM patients p {where}").format(where=where), params
    ).fetchone()
    total = count_row["total"] if count_row else 0

    rows = db.execute(
        sql.SQL("{select} {where} ORDER BY {order} LIMIT %s OFFSET %s").format(
            select=_PATIENT_SELECT, where=where, order=_ORDER_BY[sort]
        ),
        [*params, page_size, (page - 1) * page_size],
    ).fetchall()

    return PatientPage(
        items=[Patient.model_validate(row) for row in rows],
        total=total,
        page=page,
        page_size=page_size,
    )
