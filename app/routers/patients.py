from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, status

from app.db import Db
from app.queries import notes as note_queries
from app.queries import patients as patient_queries
from app.queries.patients import PatientSort
from app.models import Patient, PatientDetails, PatientPage, PatientStatus, PatientSummary
from app.summary import SUMMARY_NOTE_LIMIT, build_summary

router = APIRouter(prefix="/patients", tags=["patients"])

@router.get("")
def list_patients(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    search: str | None = None,
    status_filter: PatientStatus | None = Query(None, alias="status"),
    sort: PatientSort = "name",
    *,
    db: Db,
) -> PatientPage:
    return patient_queries.list_patients(
        db, page=page, page_size=page_size, search=search, status=status_filter, sort=sort
    )

@router.get("/{patient_id}")
def get_patient(patient_id: UUID, db: Db) -> Patient:
    patient = patient_queries.get_patient(db, patient_id)
    if patient is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Patient not found")
    return patient

@router.post("", status_code=status.HTTP_201_CREATED)
def post_patient(patient: PatientDetails, db: Db) -> Patient:
    return patient_queries.post_patient(db, patient)

# true put, replace whole record; idempotent.
@router.put("/{patient_id}")
def update_patient(patient_id: UUID, patient: PatientDetails, db: Db) -> Patient:
    updated = patient_queries.update_patient(db, patient_id, patient)
    if updated is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Patient not found")
    return updated

@router.delete("/{patient_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_patient(patient_id: UUID, db: Db) -> None:
    if not patient_queries.delete_patient(db, patient_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Patient not found")

@router.get("/{patient_id}/summary")
def get_patient_summary(patient_id: UUID, db: Db) -> PatientSummary:
    patient = patient_queries.get_patient(db, patient_id)
    if patient is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Patient not found")
    # Only the newest notes appear in the narrative; the page's total gives the full count.
    notes = note_queries.list_notes(db, patient_id, page=1, page_size=SUMMARY_NOTE_LIMIT)
    return build_summary(patient, notes.items, notes.total, datetime.now(UTC))
