from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, status
from psycopg.errors import ForeignKeyViolation

from app.db import Db
from app.queries import notes as notes_queries
from app.queries import patients as patient_queries
from app.models import PatientNote, PatientNoteDetails, PatientNotePage

router = APIRouter(prefix="/patients/{patient_id}/notes", tags=["notes"])


@router.get("")
def list_notes(
    patient_id: UUID,
    db: Db,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
) -> PatientNotePage:
    # Without this, an unknown patient looks the same as a patient with no notes.
    if not patient_queries.patient_exists(db, patient_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Patient not found")
    return notes_queries.list_notes(
        db, patient_id=patient_id, page=page, page_size=page_size
    )


@router.post("", status_code=status.HTTP_201_CREATED)
def create_note(patient_id: UUID, note: PatientNoteDetails, db: Db) -> PatientNote:
    try:
        return notes_queries.create_note(db, patient_id, note)
    except ForeignKeyViolation:
        # The only foreign key on a note is its patient, so this means the patient doesn't exist.
        # Raising rolls back the request's transaction, which the failed insert already aborted.
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Patient not found") from None


@router.delete("/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_note(patient_id: UUID, note_id: UUID, db: Db) -> None:
    if not notes_queries.delete_note(db, patient_id, note_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Note not found")
