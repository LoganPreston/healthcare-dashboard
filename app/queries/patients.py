"""SQL for reading and writing patients. Each function returns Pydantic models, ready to send."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from psycopg import sql

from app.db import DbConnection
from app.models import Patient, PatientDetails, PatientPage, PatientStatus

# A leading "-" means descending. Each key maps to a fixed ORDER BY clause, so user input
# never reaches the SQL. The trailing id makes the order stable, so rows with equal values
# can't swap between pages.
PatientSort = Literal[
    "name", "-name", "age", "-age", "last_visit", "-last_visit", "status", "-status"
]
# Rank conditions from most to least serious, so sorting by status works as a triage order.
_SEVERITY = sql.SQL(
    "CASE p.status WHEN 'critical' THEN 0 WHEN 'serious' THEN 1 WHEN 'fair' THEN 2"
    " WHEN 'good' THEN 3 ELSE 4 END"
)
_ORDER_BY: dict[str, sql.Composable] = {
    "name": sql.SQL("p.last_name, p.first_name, p.id"),
    "-name": sql.SQL("p.last_name DESC, p.first_name DESC, p.id"),
    # Age ascending means youngest first, so the most recent birth date first.
    "age": sql.SQL("p.date_of_birth DESC, p.id"),
    "-age": sql.SQL("p.date_of_birth, p.id"),
    # Patients who were never seen go last in both directions.
    "last_visit": sql.SQL("p.last_visit_date NULLS LAST, p.id"),
    "-last_visit": sql.SQL("p.last_visit_date DESC NULLS LAST, p.id"),
    # Condition by severity, not alphabetically: "status" puts critical first.
    "status": sql.SQL("{severity}, p.last_name, p.first_name, p.id").format(severity=_SEVERITY),
    "-status": sql.SQL("{severity} DESC, p.last_name, p.first_name, p.id").format(severity=_SEVERITY),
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


def patient_exists(db: DbConnection, patient_id: UUID) -> bool:
    """Check for a patient by primary key, without loading the record."""
    row = db.execute(
        "SELECT EXISTS (SELECT 1 FROM patients WHERE id = %s) AS found", (patient_id,)
    ).fetchone()
    return bool(row and row["found"])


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


def _insert_allergies(db: DbConnection, patient_id: UUID, patient: PatientDetails) -> None:
    """Insert a patient's allergies and each allergy's reactions."""
    for allergy in patient.allergies:
        # recorded_at is NOT NULL, so an explicit NULL would skip the column default. COALESCE fills it in.
        allergy_row = db.execute(
            """
            INSERT INTO patient_allergies (patient_id, allergen, criticality, recorded_at)
            VALUES (%s, %s, %s, COALESCE(%s, now()))
            RETURNING id
            """,
            (patient_id, allergy.allergen, allergy.criticality, allergy.recorded_at),
        ).fetchone()
        assert allergy_row is not None
        with db.cursor() as cur:
            cur.executemany(
                "INSERT INTO allergy_reactions (allergy_id, description, severity) VALUES (%s, %s, %s)",
                [(allergy_row["id"], r.description, r.severity) for r in allergy.reactions],
            )


def post_patient(
    db: DbConnection, patient: PatientDetails, *, created_at: datetime | None = None
) -> Patient:
    """Insert a patient and their allergies, then return the stored record.

    created_at defaults to now(). The seed passes a past date so patients look registered over time.
    The route's connection is one transaction, so a failed allergy insert rolls back the patient too.
    """
    row = db.execute(
        """
        INSERT INTO patients (
            first_name, middle_name, last_name, date_of_birth, email, phone,
            address_line1, address_line2, city, state, postal_code,
            blood_type, conditions, status, last_visit_date, allergies_reviewed_at,
            created_at, updated_at
        ) VALUES (
            %(first_name)s, %(middle_name)s, %(last_name)s, %(date_of_birth)s, %(email)s, %(phone)s,
            %(address_line1)s, %(address_line2)s, %(city)s, %(state)s, %(postal_code)s,
            %(blood_type)s, %(conditions)s, %(status)s, %(last_visit_date)s, %(allergies_reviewed_at)s,
            COALESCE(%(created_at)s, now()), COALESCE(%(created_at)s, now())
        )
        RETURNING id
        """,
        {**patient.model_dump(exclude={"allergies"}), "created_at": created_at},
    ).fetchone()
    assert row is not None
    patient_id = row["id"]
    _insert_allergies(db, patient_id, patient)

    # Read it back through the shared SELECT, so the response matches GET exactly.
    created = get_patient(db, patient_id)
    assert created is not None
    return created


def update_patient(db: DbConnection, patient_id: UUID, patient: PatientDetails) -> Patient | None:
    """Replace every client field of a patient, including the full allergy set.

    Keeps the id and created_at; the trigger sets updated_at. Returns None if no patient has that id.
    """
    row = db.execute(
        """
        UPDATE patients SET
            first_name = %(first_name)s, middle_name = %(middle_name)s, last_name = %(last_name)s,
            date_of_birth = %(date_of_birth)s, email = %(email)s, phone = %(phone)s,
            address_line1 = %(address_line1)s, address_line2 = %(address_line2)s, city = %(city)s,
            state = %(state)s, postal_code = %(postal_code)s, blood_type = %(blood_type)s,
            conditions = %(conditions)s, status = %(status)s, last_visit_date = %(last_visit_date)s,
            allergies_reviewed_at = %(allergies_reviewed_at)s
        WHERE id = %(id)s
        RETURNING id
        """,
        {**patient.model_dump(exclude={"allergies"}), "id": patient_id},
    ).fetchone()
    if row is None:
        return None

    # PUT replaces the allergy set. Reactions go with their allergies through ON DELETE CASCADE.
    db.execute("DELETE FROM patient_allergies WHERE patient_id = %s", (patient_id,))
    _insert_allergies(db, patient_id, patient)

    updated = get_patient(db, patient_id)
    assert updated is not None
    return updated


def delete_patient(db: DbConnection, patient_id: UUID) -> bool:
    """Delete a patient. Allergies and reactions go with it through ON DELETE CASCADE.

    Returns False if no patient has that id, so the route can respond with 404.
    """
    cur = db.execute("DELETE FROM patients WHERE id = %s", (patient_id,))
    return cur.rowcount > 0
