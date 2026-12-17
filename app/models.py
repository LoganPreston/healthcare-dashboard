from pydantic import BaseModel

class Patient(BaseModel):
    patient_id: int
