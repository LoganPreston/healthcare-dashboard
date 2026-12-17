from fastapi import APIRouter, HTTPException

from app.models import Patient

router = APIRouter(prefix="/patients", tags=["patients"])

@router.get("")
def list_patients() -> list[Patient]:
    # TODO
    return None

@router.get("/{id}")
def get_patient(patient_id: int) -> Patient:
    # TODO
    return None

@router.post("")
def post_patient(patient: Patient) -> Patient:
    # TODO
    return None

@router.put("/{id}")
def update_patient(patient_id: int) -> Patient:
    # TODO 
    return None

@router.delete("/{id}")
def delete_patient(patient_id: int) -> None:
    # TODO
    return None