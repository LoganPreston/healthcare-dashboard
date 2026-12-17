from pydantic import BaseModel

class PatientBase(BaseModel):
    first_name: str
    last_name: str 

class Patient(PatientBase)
    patient_id: int

class PatientInput(PatientBase):
    pass
