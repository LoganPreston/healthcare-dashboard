from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, status

from app.db import Db
from app.models import Patient, PatientDetails, PatientPage, PatientStatus, PatientSummary

router = APIRouter(prefix="/patients", tags=["patients"])

@router.get("")
def list_patients(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    search: str | None = None,
    status_filter: PatientStatus | None = Query(None, alias="status"),
    sort: str = "last_name",
) -> PatientPage:
    # TODO
    return None

@router.get("/{patient_id}")
def get_patient(patient_id: UUID) -> Patient:
    # TODO
    return None

@router.post("", status_code=status.HTTP_201_CREATED)
def post_patient(patient: PatientDetails) -> Patient:
    # TODO
    return None

# true put, replace whole record; idempotent.
@router.put("/{patient_id}")
def update_patient(patient_id: UUID, patient: PatientDetails) -> Patient:
    # TODO 
    return None

@router.delete("/{patient_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_patient(patient_id: UUID) -> None:
    # TODO
    return None

@router.get("/{patient_id}/summary")
def get_patient_summary(patient_id: UUID, db: Db) -> PatientSummary:
    # TODO: load the patient, allergies, and notes; 404 if the patient doesn't exist.
    return None
