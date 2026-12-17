"""SQL for patient notes. Each function returns Pydantic models, ready to send."""

from uuid import UUID

from app.db import DbConnection
from app.models import PatientNote, PatientNoteDetails, PatientNotePage


def list_notes(db: DbConnection, patient_id: UUID, *, page: int, page_size: int) -> PatientNotePage:
    """One page of a patient's notes, newest first. The trailing id keeps equal times in a stable order."""
    count_row = db.execute(
        "SELECT count(*) AS total FROM patient_notes WHERE patient_id = %s", (patient_id,)
    ).fetchone()
    total = count_row["total"] if count_row else 0

    rows = db.execute(
        """
        SELECT * FROM patient_notes
        WHERE patient_id = %s
        ORDER BY recorded_at DESC, id
        LIMIT %s OFFSET %s
        """,
        (patient_id, page_size, (page - 1) * page_size),
    ).fetchall()

    return PatientNotePage(
        items=[PatientNote.model_validate(row) for row in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


def create_note(db: DbConnection, patient_id: UUID, note: PatientNoteDetails) -> PatientNote:
    """Insert a note. Raises ForeignKeyViolation if the patient doesn't exist."""
    row = db.execute(
        """
        INSERT INTO patient_notes (patient_id, recorded_at, text)
        VALUES (%s, %s, %s)
        RETURNING *
        """,
        (patient_id, note.recorded_at, note.text),
    ).fetchone()
    assert row is not None
    return PatientNote.model_validate(row)


def delete_note(db: DbConnection, patient_id: UUID, note_id: UUID) -> bool:
    """Delete a note, matching both IDs so another patient's URL can't reach it.

    Returns False if no such note belongs to that patient.
    """
    cur = db.execute(
        "DELETE FROM patient_notes WHERE id = %s AND patient_id = %s", (note_id, patient_id)
    )
    return cur.rowcount > 0
