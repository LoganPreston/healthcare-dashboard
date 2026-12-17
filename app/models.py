import re
from datetime import UTC, date, datetime, timedelta
from typing import Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, EmailStr, Field, computed_field, field_validator
from pydantic_core import PydanticCustomError

BloodType = Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]
# The patient's condition, on the scale hospitals use for condition reports, most serious first.
# Undetermined means not yet assessed, and is the default for a new patient.
PatientStatus = Literal["critical", "serious", "fair", "good", "undetermined"]
# Criticality: how dangerous future exposure might be. Severity: how bad one reaction was.
AllergyCriticality = Literal["low", "high", "unable_to_assess"]
ReactionSeverity = Literal["mild", "moderate", "severe"]

# US numbers only for now (North American Numbering Plan): area code and exchange
# can't start with 0 or 1. Accepts an optional +1 or 1 prefix.
US_PHONE_DIGITS = re.compile(r"^(?:1)?([2-9]\d{2})([2-9]\d{2})(\d{4})$")

# should handle the majority of people easily.
MAX_AGE_YEARS = 130


def years_between(start: date, end: date) -> int:
    """Whole years from start to end, counting a year only once the birthday has passed."""
    before_birthday = (end.month, end.day) < (start.month, start.day)
    return end.year - start.year - before_birthday


class AllergyReactionDetails(BaseModel):
    """One observed reaction to an allergen, like hives or anaphylaxis."""

    model_config = ConfigDict(str_strip_whitespace=True)

    description: str = Field(min_length=1, max_length=200)
    severity: ReactionSeverity | None = None


class AllergyDetails(BaseModel):
    """An allergy and its reactions. Nested in the patient; PUT replaces the full set."""

    model_config = ConfigDict(str_strip_whitespace=True, from_attributes=True)

    allergen: str = Field(min_length=1, max_length=200)
    criticality: AllergyCriticality | None = None
    # Client-settable so it survives PUT replacing the set. The server fills in now() when omitted.
    recorded_at: datetime | None = None
    reactions: list[AllergyReactionDetails] = Field(default_factory=list)


class PatientDetails(BaseModel):
    """Fields a client can set. The request body for POST and PUT."""

    # Trim stray whitespace, so "  " fails min_length instead of passing as a name.
    model_config = ConfigDict(str_strip_whitespace=True)

    first_name: str = Field(min_length=1, max_length=100)
    middle_name: str | None = Field(default=None, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    date_of_birth: date

    email: EmailStr | None = None
    # Stored in E.164 format (+15555550100), which also fits international numbers later.
    phone: str | None = None
    address_line1: str | None = Field(default=None, max_length=200)
    address_line2: str | None = Field(default=None, max_length=200)
    city: str | None = Field(default=None, max_length=100)
    state: str | None = Field(default=None, max_length=100)
    postal_code: str | None = Field(default=None, max_length=20)

    blood_type: BloodType | None = None
    allergies: list[AllergyDetails] = Field(default_factory=list)
    # None means allergies were never reviewed; a date with an empty list means "no known allergies".
    allergies_reviewed_at: datetime | None = None
    conditions: list[str] = Field(default_factory=list)
    status: PatientStatus = "undetermined"
    last_visit_date: date | None = None

    @field_validator(
        "middle_name", "email", "phone", "address_line1", "address_line2", "city", "state", "postal_code",
        mode="before",
    )
    @classmethod
    def blank_to_none(cls, value: object) -> object:
        """Forms send "" for empty inputs. Treat that as not provided, so "" doesn't fail email checks."""
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("phone")
    @classmethod
    def normalize_us_phone(cls, value: str | None) -> str | None:
        """Accept common US formats, like (555) 555-0100 or 555.555.0100, and store +15555550100."""
        if value is None:
            return None
        if re.search(r"[^\d\s().+-]", value):
            raise PydanticCustomError(
                "phone_invalid_characters",
                "Phone number can only contain digits, spaces, and ( ) . - +",
            )
        match = US_PHONE_DIGITS.match(re.sub(r"\D", "", value))
        if not match:
            raise PydanticCustomError(
                "phone_invalid", "Enter a 10-digit US phone number, like (555) 555-0100"
            )
        return "+1" + "".join(match.groups())

    @field_validator("date_of_birth")
    @classmethod
    def date_of_birth_is_plausible(cls, value: date) -> date:
        today = date.today()
        if value > today:
            raise PydanticCustomError("date_in_future", "Date of birth can't be in the future")
        if years_between(value, today) > MAX_AGE_YEARS:
            raise PydanticCustomError(
                "date_too_old",
                "Date of birth can't be more than {max_years} years ago",
                {"max_years": MAX_AGE_YEARS},
            )
        return value

    @field_validator("last_visit_date")
    @classmethod
    def last_visit_not_in_future(cls, value: date | None) -> date | None:
        if value is not None and value > date.today():
            raise PydanticCustomError("date_in_future", "Last visit date can't be in the future")
        return value

    @field_validator("conditions")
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

    @field_validator("allergies")
    @classmethod
    def unique_allergens(cls, allergies: list[AllergyDetails]) -> list[AllergyDetails]:
        """Reject duplicates instead of dropping them, since each one can carry its own reactions."""
        seen: set[str] = set()
        for allergy in allergies:
            key = allergy.allergen.lower()
            if key in seen:
                raise PydanticCustomError(
                    "duplicate_allergen",
                    "{allergen} is listed more than once",
                    {"allergen": allergy.allergen},
                )
            seen.add(key)
        return allergies

    @field_validator("allergies_reviewed_at")
    @classmethod
    def reviewed_not_in_future(cls, value: datetime | None) -> datetime | None:
        if value is not None and value > datetime.now(value.tzinfo):
            raise PydanticCustomError("date_in_future", "Allergy review date can't be in the future")
        return value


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


# Allows for clock differences between the client and server when checking "not in the future".
CLOCK_SKEW = timedelta(minutes=5)
MAX_NOTE_LENGTH = 10_000


class PatientNoteDetails(BaseModel):
    """Request body for POST /patients/{patient_id}/notes."""

    model_config = ConfigDict(str_strip_whitespace=True)

    # When the observation happened, which can be earlier than when it was typed in.
    # AwareDatetime requires a timezone, like 2026-12-16T14:30:00Z, so times are never ambiguous.
    recorded_at: AwareDatetime
    text: str = Field(min_length=1, max_length=MAX_NOTE_LENGTH)

    @field_validator("recorded_at")
    @classmethod
    def recorded_not_in_future(cls, value: datetime) -> datetime:
        if value > datetime.now(UTC) + CLOCK_SKEW:
            raise PydanticCustomError("date_in_future", "Note time can't be in the future")
        return value


class PatientNote(PatientNoteDetails):
    """Response model: one note, plus what the server owns."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    patient_id: UUID
    created_at: datetime


class PatientNotePage(BaseModel):
    """One page of results from GET /patients/{patient_id}/notes, newest first."""

    items: list[PatientNote]
    total: int
    page: int
    page_size: int


class PatientSummary(BaseModel):
    """Response model for GET /patients/{patient_id}/summary."""

    patient_id: UUID
    name: str
    age: int
    blood_type: BloodType | None
    conditions: list[str]
    allergies: list[AllergyDetails]
    # None means allergies were never reviewed, which the summary calls out.
    allergies_reviewed_at: datetime | None
    # Readable narrative built from the profile and notes.
    summary: str
    note_count: int
    generated_at: datetime
