from uuid import UUID

from fastapi import APIRouter, Query, status

from app.db import Db
from app.models import PatientNote, PatientNoteDetails, PatientNotePage

router = APIRouter(prefix="/patients/{patient_id}/notes", tags=["notes"])


@router.get("")
def list_notes(
    patient_id: UUID,
    db: Db,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
) -> PatientNotePage:
    # TODO: 404 if the patient doesn't exist, so a typo'd ID isn't mistaken for "no notes".
    # Order by recorded_at DESC, newest first.
    return None


@router.post("", status_code=status.HTTP_201_CREATED)
def create_note(patient_id: UUID, note: PatientNoteDetails, db: Db) -> PatientNote:
    # TODO: 404 if the patient doesn't exist. The foreign key would also reject it, but as a 500.
    return None


@router.delete("/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_note(patient_id: UUID, note_id: UUID, db: Db) -> None:
    # TODO: match on both IDs (WHERE id = note_id AND patient_id = patient_id), so a note
    # can't be deleted through another patient's URL. 404 if no row was deleted.
    return None
