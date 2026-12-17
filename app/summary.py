"""Build a patient summary from the profile and recent notes, using templates rather than a model.

Everything here is a pure function of its inputs, so the same patient and notes always give the
same text, and tests need no database.
"""

import re
from datetime import date, datetime

from app.models import AllergyDetails, Patient, PatientNote, PatientSummary

# How many recent notes the narrative quotes, and how long each excerpt can get.
SUMMARY_NOTE_LIMIT = 3
EXCERPT_MAX_CHARS = 240

# High criticality first, so the allergies that matter most lead the sentence.
_CRITICALITY_ORDER = {"high": 0, "unable_to_assess": 1, "low": 2, None: 3}


def _format_date(value: date | datetime) -> str:
    """Like January 19, 2017. Datetimes use their own time zone's calendar date (UTC from the database)."""
    return f"{value:%B} {value.day}, {value.year}"


def _join(items: list[str]) -> str:
    """Join with a serial comma: "a", "a and b", "a, b, and c"."""
    if len(items) <= 2:
        return " and ".join(items)
    return ", ".join(items[:-1]) + ", and " + items[-1]


def _excerpt(text: str) -> str:
    """Collapse whitespace and cut at a word boundary, so a long note stays one readable line."""
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) <= EXCERPT_MAX_CHARS:
        return text
    cut = text[:EXCERPT_MAX_CHARS].rsplit(" ", 1)[0]
    return cut.rstrip(".,;:") + "…"


def _full_name(patient: Patient) -> str:
    return " ".join(part for part in (patient.first_name, patient.middle_name, patient.last_name) if part)


def _identity_paragraph(patient: Patient, name: str) -> str:
    age = "under one year old" if patient.age == 0 else f"{patient.age} years old"
    blood = f"blood type {patient.blood_type}" if patient.blood_type else "no blood type on record"
    visit = (
        f"Last seen on {_format_date(patient.last_visit_date)}."
        if patient.last_visit_date
        else "No visits recorded yet."
    )
    condition = (
        "Condition not yet assessed."
        if patient.status == "undetermined"
        else f"Condition: {patient.status}."
    )
    return f"{name} is {age}, with {blood}. {condition} {visit}"


def _describe_allergy(allergy: AllergyDetails) -> str:
    details = []
    if allergy.criticality == "high":
        details.append("high criticality")
    elif allergy.criticality == "unable_to_assess":
        details.append("criticality not assessed")
    for reaction in allergy.reactions:
        # Reads as "severe anaphylaxis", keeping parentheses one level deep.
        description = reaction.description.lower()
        details.append(f"{reaction.severity} {description}" if reaction.severity else description)
    return f"{allergy.allergen} ({', '.join(details)})" if details else allergy.allergen


def _clinical_paragraph(patient: Patient) -> str:
    conditions = (
        f"Known conditions: {_join(patient.conditions)}."
        if patient.conditions
        else "No chronic conditions recorded."
    )

    # Never reviewed and reviewed-with-none read differently on purpose: one is unknown, one is safe.
    if patient.allergies_reviewed_at is None:
        allergies = "Allergies have never been reviewed, so allergy status is unknown."
    elif not patient.allergies:
        allergies = f"No known allergies as of {_format_date(patient.allergies_reviewed_at)}."
    else:
        ordered = sorted(
            patient.allergies, key=lambda a: (_CRITICALITY_ORDER[a.criticality], a.allergen.lower())
        )
        allergies = (
            f"Allergies, last reviewed {_format_date(patient.allergies_reviewed_at)}: "
            f"{_join([_describe_allergy(a) for a in ordered])}."
        )
    return f"{conditions} {allergies}"


def _notes_paragraph(recent_notes: list[PatientNote], note_count: int) -> str:
    if note_count == 0:
        return "No clinical notes on file."

    noun = "note" if note_count == 1 else "notes"
    parts = [f"{note_count} clinical {noun} on file."]
    # recent_notes arrive newest first.
    lead_ins = ["Most recently, on {date}", "Before that, on {date}", "Earlier, on {date}"]
    for lead_in, note in zip(lead_ins, recent_notes):
        parts.append(f'{lead_in.format(date=_format_date(note.recorded_at))}: "{_excerpt(note.text)}"')
    if note_count > len(recent_notes):
        older = note_count - len(recent_notes)
        parts.append(f"{older} older {'note is' if older == 1 else 'notes are'} not shown here.")
    return " ".join(parts)


def build_summary(
    patient: Patient, recent_notes: list[PatientNote], note_count: int, generated_at: datetime
) -> PatientSummary:
    """Assemble the summary. recent_notes must be newest first; note_count is the patient's total."""
    name = _full_name(patient)
    narrative = "\n\n".join([
        _identity_paragraph(patient, name),
        _clinical_paragraph(patient),
        _notes_paragraph(recent_notes[:SUMMARY_NOTE_LIMIT], note_count),
    ])
    return PatientSummary(
        patient_id=patient.id,
        name=name,
        age=patient.age,
        blood_type=patient.blood_type,
        conditions=patient.conditions,
        allergies=patient.allergies,
        allergies_reviewed_at=patient.allergies_reviewed_at,
        summary=narrative,
        note_count=note_count,
        generated_at=generated_at,
    )
