"""Seed the database with realistic, repeatable fake patients and clinical notes.

Runs on API startup and does nothing if any patients exist. To start fresh:
    docker compose down -v && docker compose up -d db

Every value is fake. Phone numbers use the 800-555-0100 to 0199 range and emails use
example.com, example.org, and example.net, all reserved for fiction, so no generated
contact detail can belong to a real person.
"""

import random
from collections.abc import Callable
from datetime import UTC, date, datetime, time, timedelta

from faker import Faker

from app.db import DbConnection
from app.models import Patient, PatientDetails, PatientNoteDetails
from app.queries.notes import create_note
from app.queries.patients import post_patient

DEFAULT_PATIENT_COUNT = 150
RANDOM_SEED = 42
# Notes draw from their own generator, so adding or changing notes leaves the patients as they were.
NOTES_RANDOM_SEED = RANDOM_SEED + 1
# Arbitrary app-wide ID for the Postgres advisory lock that serializes seeding.
SEED_LOCK_ID = 7_215_001

# Approximate US frequencies. About 10% of patients have no recorded blood type.
BLOOD_TYPE_WEIGHTS = {
    "O+": 37, "A+": 36, "B+": 9, "O-": 7, "A-": 6, "AB+": 3, "B-": 2, "AB-": 1,
}
# Condition for patients who have been seen. Never-seen patients are "undetermined".
STATUS_WEIGHTS = {"good": 65, "fair": 20, "serious": 10, "critical": 5}
# How recently each condition was last seen, in days. Sicker patients were seen more recently.
LAST_VISIT_WITHIN_DAYS = {"critical": 30, "serious": 30, "fair": 90, "good": 540}

# Common chronic conditions, with the youngest age at which each is plausible.
CONDITIONS_MIN_AGE = {
    "Asthma": 0,
    "Eczema": 0,
    "ADHD": 5,
    "Obesity": 8,
    "Migraine": 12,
    "Generalized anxiety disorder": 12,
    "Major depressive disorder": 14,
    "GERD": 18,
    "Hypothyroidism": 20,
    "Hypertension": 30,
    "Hyperlipidemia": 30,
    "Type 2 diabetes": 30,
    "Osteoarthritis": 45,
    "COPD": 45,
    "Coronary artery disease": 45,
    "Atrial fibrillation": 50,
    "Chronic kidney disease": 50,
}

# Allergens and reactions seen with them, each with the severity it usually carries.
ALLERGEN_REACTIONS = {
    "Penicillin": [("Hives", "moderate"), ("Rash", "mild"), ("Anaphylaxis", "severe")],
    "Sulfa drugs": [("Rash", "mild"), ("Hives", "moderate")],
    "Aspirin": [("Wheezing", "moderate"), ("Hives", "moderate")],
    "Ibuprofen": [("Hives", "moderate"), ("Stomach pain", "mild")],
    "Codeine": [("Nausea", "mild"), ("Itching", "mild")],
    "Peanuts": [("Hives", "moderate"), ("Lip and tongue swelling", "severe"), ("Anaphylaxis", "severe")],
    "Tree nuts": [("Hives", "moderate"), ("Throat tightness", "severe")],
    "Shellfish": [("Hives", "moderate"), ("Vomiting", "moderate"), ("Anaphylaxis", "severe")],
    "Eggs": [("Hives", "mild"), ("Vomiting", "moderate")],
    "Latex": [("Contact dermatitis", "mild"), ("Itching", "mild")],
    "Bee stings": [("Swelling at sting site", "mild"), ("Anaphylaxis", "severe")],
    "Pollen": [("Sneezing", "mild"), ("Itchy eyes", "mild")],
}


def _weighted[T](rng: random.Random, weights: dict[T, int]) -> T:
    return rng.choices(list(weights), weights=list(weights.values()))[0]


def _date_between(rng: random.Random, start: date, end: date) -> date:
    """A random date in [start, end]. If the range is empty, returns end."""
    span = (end - start).days
    return end if span <= 0 else start + timedelta(days=rng.randint(0, span))


def _datetime_on(rng: random.Random, day: date) -> datetime:
    """A random time during office hours on the given day, in UTC."""
    return datetime.combine(day, time(rng.randint(14, 23), rng.randint(0, 59)), tzinfo=UTC)


def _age_on(dob: date, day: date) -> int:
    return day.year - dob.year - ((day.month, day.day) < (dob.month, dob.day))


def _fake_patient(fake: Faker, rng: random.Random, index: int, today: date) -> tuple[dict, datetime]:
    """Build one patient as API input, plus the date they registered with the practice."""
    use_female = rng.random() < 0.5
    first = fake.first_name_female() if use_female else fake.first_name_male()
    middle = (fake.first_name_female() if use_female else fake.first_name_male()) if rng.random() < 0.4 else None
    last = fake.last_name()

    # Skew toward adults, like a family practice: a few kids, most patients 18-80.
    age = rng.choice([rng.randint(0, 17), rng.randint(18, 64), rng.randint(18, 64), rng.randint(65, 95)])
    dob = _date_between(rng, today - timedelta(days=365 * (age + 1) - 1), today - timedelta(days=365 * age))

    # Registered sometime in the last eight years, but not before birth.
    registered = _date_between(rng, max(dob, today - timedelta(days=365 * 8)), today)

    if rng.random() < 0.05:
        # Registered, not yet seen, so not yet assessed.
        status = "undetermined"
        last_visit = None
    else:
        status = _weighted(rng, STATUS_WEIGHTS)
        window = timedelta(days=LAST_VISIT_WITHIN_DAYS[status])
        last_visit = _date_between(rng, max(registered, today - window), today)

    # Older patients tend to have more chronic conditions.
    eligible = [name for name, min_age in CONDITIONS_MIN_AGE.items() if age >= min_age]
    condition_count = min(len(eligible), rng.choices([0, 1, 2, 3], weights=[50, 30, 15, 5] if age < 40 else [20, 35, 30, 15])[0])
    conditions = rng.sample(eligible, condition_count)

    # About 85% have had allergies reviewed. Most reviewed patients have none.
    allergies: list[dict] = []
    reviewed_at = None
    if rng.random() < 0.85:
        reviewed_on = _date_between(rng, max(registered, today - timedelta(days=730)), today)
        reviewed_at = _datetime_on(rng, reviewed_on)
        allergy_count = rng.choices([0, 1, 2, 3], weights=[55, 30, 12, 3])[0]
        for allergen in rng.sample(list(ALLERGEN_REACTIONS), allergy_count):
            options = ALLERGEN_REACTIONS[allergen]
            reactions = [
                {"description": desc, "severity": sev}
                for desc, sev in rng.sample(options, rng.randint(1, min(2, len(options))))
            ]
            any_severe = any(r["severity"] == "severe" for r in reactions)
            allergies.append({
                "allergen": allergen,
                "criticality": "high" if any_severe else rng.choice(["low", "low", "unable_to_assess"]),
                "recorded_at": _datetime_on(rng, _date_between(rng, registered, reviewed_on)),
                "reactions": reactions,
            })

    email_name = "".join(ch for ch in f"{first}.{last}".lower() if ch.isalnum() or ch == ".")
    patient = {
        "first_name": first,
        "middle_name": middle,
        "last_name": last,
        "date_of_birth": dob,
        "email": f"{email_name}{rng.randint(1, 99)}@{rng.choice(['example.com', 'example.org', 'example.net'])}" if rng.random() < 0.85 else None,
        "phone": f"800-555-{100 + index % 100:04d}" if rng.random() < 0.9 else None,
        "address_line1": fake.street_address(),
        "address_line2": fake.secondary_address() if rng.random() < 0.2 else None,
        "city": fake.city(),
        "state": fake.state_abbr(include_territories=False, include_freely_associated_states=False),
        "postal_code": fake.zipcode(),
        "blood_type": _weighted(rng, BLOOD_TYPE_WEIGHTS) if rng.random() < 0.9 else None,
        "conditions": conditions,
        "status": status,
        "last_visit_date": last_visit,
        "allergies_reviewed_at": reviewed_at,
        "allergies": allergies,
    }
    return patient, _datetime_on(rng, registered)


# How many notes a patient gets. About a third get none, so the dashboard shows both cases.
NOTE_COUNT_WEIGHTS = {0: 35, 1: 20, 2: 15, 3: 12, 4: 8, 5: 6, 6: 4}

# Note templates. Each takes the random generator and returns the note text. The notes avoid
# naming drugs from ALLERGEN_REACTIONS, so no note prescribes something the patient is allergic to.
NoteTemplate = Callable[[random.Random], str]

CONDITION_NOTES: dict[str, list[NoteTemplate]] = {
    "Hypertension": [
        lambda r: f"BP {r.randint(128, 158)}/{r.randint(78, 96)}. Increased lisinopril to 20 mg daily. Recheck in 4 weeks.",
        lambda r: f"BP {r.randint(118, 134)}/{r.randint(72, 84)}, at goal. Continue current regimen.",
    ],
    "Type 2 diabetes": [
        lambda r: f"A1C {r.randint(64, 88) / 10}%. Reviewed diet and activity. Continue metformin.",
        lambda r: f"Diabetic foot exam normal. A1C {r.randint(60, 72) / 10}%, improved since last check.",
    ],
    "Hyperlipidemia": [
        lambda r: f"Lipid panel: LDL {r.randint(95, 170)} mg/dL. Continue atorvastatin; repeat in 6 months.",
    ],
    "Asthma": [
        lambda r: f"Asthma check. Using rescue inhaler {r.randint(1, 4)} times a week. Reviewed inhaler technique.",
        lambda r: "Asthma well controlled. No night symptoms. Continue controller inhaler.",
    ],
    "COPD": [
        lambda r: f"Mild dyspnea on exertion. O2 sat {r.randint(91, 96)}% on room air. Continue tiotropium.",
    ],
    "Hypothyroidism": [
        lambda r: f"TSH {r.randint(8, 52) / 10} mIU/L. Continue levothyroxine at current dose.",
    ],
    "Major depressive disorder": [
        lambda r: f"PHQ-9 score {r.randint(4, 16)}. Mood {r.choice(['improving', 'stable'])}. Continue sertraline; follow up in 6 weeks.",
    ],
    "Generalized anxiety disorder": [
        lambda r: f"GAD-7 score {r.randint(4, 14)}. Sleeping better. Continue therapy referral.",
    ],
    "Migraine": [
        lambda r: f"Reports {r.randint(2, 6)} migraines a month. Started sumatriptan for acute episodes. Keep a headache diary.",
    ],
    "GERD": [
        lambda r: "Heartburn improved on omeprazole. Advised avoiding late meals.",
    ],
    "Osteoarthritis": [
        lambda r: f"{r.choice(['Right', 'Left'])} knee pain, worse with stairs. Acetaminophen as needed; referred to physical therapy.",
    ],
    "Coronary artery disease": [
        lambda r: "No chest pain since last visit. Continue statin and metoprolol.",
    ],
    "Atrial fibrillation": [
        lambda r: f"Rate controlled, HR {r.randint(64, 88)}. Continue apixaban. No bleeding reported.",
    ],
    "Chronic kidney disease": [
        lambda r: f"eGFR {r.randint(38, 58)} mL/min, stable. Avoid NSAIDs. Recheck labs in 3 months.",
    ],
    "Obesity": [
        lambda r: f"Weight {r.randint(95, 140)} kg. Discussed nutrition goals; referred to dietitian.",
    ],
    "ADHD": [
        lambda r: "Focus improved on current medication. No appetite or sleep concerns.",
    ],
    "Eczema": [
        lambda r: f"Eczema flare on {r.choice(['forearms', 'hands', 'behind the knees'])}. Moisturize twice daily; topical steroid for flares.",
    ],
}

GENERAL_NOTES: list[NoteTemplate] = [
    lambda r: f"Upper respiratory symptoms for {r.randint(2, 6)} days. Lungs clear. Supportive care; return if fever develops.",
    lambda r: "Follow-up visit. Feeling well. No medication changes.",
    lambda r: "Flu vaccine given. No immediate reaction.",
    lambda r: f"Low back pain after {r.choice(['lifting boxes', 'gardening', 'a long drive'])}. No red flags. Stretching and heat advised.",
]


def _checkup_note(rng: random.Random, patient: Patient) -> str:
    if patient.age < 18:
        return "Well-child visit. Growth and development on track. Vaccines up to date."
    return f"Annual physical. BP {rng.randint(110, 138)}/{rng.randint(70, 88)}. No new complaints. Routine labs ordered."


def _fake_notes(rng: random.Random, patient: Patient, registered: date, now: datetime) -> list[dict]:
    """Build notes for one patient, dated on visits between registration and their last visit."""
    if patient.last_visit_date is None:
        return []  # Never seen, so nothing to write up.
    count = _weighted(rng, NOTE_COUNT_WEIGHTS)
    span = (patient.last_visit_date - registered).days
    if count == 0 or span < 0:
        return []

    # Distinct visit days, always including the last visit, so the newest note matches it.
    earlier = rng.sample(range(span), min(count - 1, span))
    days = sorted(registered + timedelta(days=d) for d in earlier) + [patient.last_visit_date]

    notes = []
    for day in days:
        roll = rng.random()
        if patient.conditions and roll < 0.6:
            text = rng.choice(CONDITION_NOTES[rng.choice(patient.conditions)])(rng)
        elif roll < 0.8:
            text = _checkup_note(rng, patient)
        else:
            text = rng.choice(GENERAL_NOTES)(rng)
        # A visit today can get an office-hours time later than now; notes can't be in the future.
        recorded_at = min(_datetime_on(rng, day), now - timedelta(minutes=1))
        notes.append({"recorded_at": recorded_at, "text": text})
    return notes


def seed_if_empty(conn: DbConnection, count: int = DEFAULT_PATIENT_COUNT) -> int:
    """Insert `count` fake patients, with notes for some, if the patients table is empty.

    Returns how many patients were added.
    """
    with conn.transaction():
        # Held until the transaction ends, so two API processes starting at once can't both seed.
        conn.execute("SELECT pg_advisory_xact_lock(%s)", (SEED_LOCK_ID,))
        row = conn.execute("SELECT EXISTS (SELECT 1 FROM patients) AS has_patients").fetchone()
        if row is not None and row["has_patients"]:
            return 0

        fake = Faker("en_US")
        fake.seed_instance(RANDOM_SEED)
        rng = random.Random(RANDOM_SEED)
        notes_rng = random.Random(NOTES_RANDOM_SEED)
        now = datetime.now(UTC)
        # Generate dates up to yesterday in UTC. _datetime_on stamps times as late as 23:59 UTC,
        # so a timestamp on today's date can land after now and fail validation.
        today = now.date() - timedelta(days=1)

        for index in range(count):
            data, created_at = _fake_patient(fake, rng, index, today)
            # Same validation as the API, so the seed can't hold data the API would reject.
            patient = post_patient(conn, PatientDetails.model_validate(data), created_at=created_at)
            for note in _fake_notes(notes_rng, patient, created_at.date(), now):
                create_note(conn, patient.id, PatientNoteDetails.model_validate(note))
    return count
