from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, computed_field, field_validator

BloodType = Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]
PatientStatus = Literal["active", "inactive", "discharged"]

# should handle the majority of people easily.
MAX_AGE_YEARS = 130


def years_between(start: date, end: date) -> int:
    """Whole years from start to end, counting a year only once the birthday has passed."""
    before_birthday = (end.month, end.day) < (start.month, start.day)
    return end.year - start.year - before_birthday


class PatientDetails(BaseModel):
    """Fields a client can set. Shared by input and output models."""

    # Trim stray whitespace, so "  " fails min_length instead of passing as a name.
    model_config = ConfigDict(str_strip_whitespace=True)

    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    date_of_birth: date

    email: EmailStr | None = None
    address_line1: str | None = Field(default=None, max_length=200)
    address_line2: str | None = Field(default=None, max_length=200)
    city: str | None = Field(default=None, max_length=100)
    state: str | None = Field(default=None, max_length=100)
    postal_code: str | None = Field(default=None, max_length=20)

    blood_type: BloodType | None = None
    allergies: list[str] = Field(default_factory=list)
    conditions: list[str] = Field(default_factory=list)
    status: PatientStatus = "active"
    last_visit_date: date | None = None

    @field_validator("date_of_birth")
    @classmethod
    def date_of_birth_is_plausible(cls, value: date) -> date:
        today = date.today()
        if value > today:
            raise ValueError("Date of birth can't be in the future")
        if years_between(value, today) > MAX_AGE_YEARS:
            raise ValueError(f"Date of birth can't be more than {MAX_AGE_YEARS} years ago")
        return value

    @field_validator("last_visit_date")
    @classmethod
    def last_visit_not_in_future(cls, value: date | None) -> date | None:
        if value is not None and value > date.today():
            raise ValueError("Last visit date can't be in the future")
        return value

    @field_validator("allergies", "conditions")
    @classmethod
    def clean_list(cls, values: list[str]) -> list[str]:
        """Trim entries, drop blanks, and remove case-insensitive duplicates, keeping order."""
        seen = set()
        cleaned = []
        for item in values:
            item = item.strip()
            if item and item.lower() not in seen:
                seen.add(item.lower())
                cleaned.append(item)
        return cleaned

class Patient(PatientDetails):
    """Response model: the client fields plus what the server owns."""

    # Lets FastAPI build this from an ORM object (patient.first_name) as well as a dict.
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    created_at: datetime
    updated_at: datetime

    @computed_field
    @property
    def age(self) -> int:
        return years_between(self.date_of_birth, date.today())


class PatientPage(BaseModel):
    """One page of results from GET /patients."""

    items: list[Patient]
    total: int
    page: int
    page_size: int
