from fastapi import APIRouter, HTTPException

from app.models import Patient, PatientCreate

router = APIRouter(prefix="/patients", tags=["patients"])

@router.get("")
def list_patients() -> list[Patient]:
    # TODO
    return None

@router.get("/{id}")
def get_patient(patient_id: int) -> Patient:
    # TODO
    return None

@router.post("", status_code=status.HTTP_201_CREATED)
def post_patient(patient: PatientInput) -> Patient:
    # TODO
    return None

# true put, replace whole record; idempotent.
@router.put("/{id}")
def update_patient(patient_id: int, patient: PatientInput) -> Patient:
    # TODO 
    return None

@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_patient(patient_id: int) -> None:
    # TODO
    return None