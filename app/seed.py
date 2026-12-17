"""Seed the database with realistic, repeatable fake patients.

Runs on API startup and does nothing if any patients exist. To start fresh:
    docker compose down -v && docker compose up -d db

Every value is fake. Phone numbers use the 800-555-0100 to 0199 range and emails use
example.com, example.org, and example.net, all reserved for fiction, so no generated
contact detail can belong to a real person.
"""

import random
from datetime import UTC, date, datetime, time, timedelta

from faker import Faker

from app.db import DbConnection
from app.models import PatientDetails

DEFAULT_PATIENT_COUNT = 150
RANDOM_SEED = 42
# Arbitrary app-wide ID for the Postgres advisory lock that serializes seeding.
SEED_LOCK_ID = 7_215_001

# Approximate US frequencies. About 10% of patients have no recorded blood type.
BLOOD_TYPE_WEIGHTS = {
    "O+": 37, "A+": 36, "B+": 9, "O-": 7, "A-": 6, "AB+": 3, "B-": 2, "AB-": 1,
}
STATUS_WEIGHTS = {"active": 75, "inactive": 15, "discharged": 10}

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

    status = _weighted(rng, STATUS_WEIGHTS)
    if rng.random() < 0.05:
        last_visit = None  # Registered, not yet seen.
    elif status == "active":
        last_visit = _date_between(rng, max(registered, today - timedelta(days=365)), today)
    else:
        # Not seen in six months, unless they registered more recently than that.
        last_visit = _date_between(rng, registered, max(registered, today - timedelta(days=180)))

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


def _insert_patient(conn: DbConnection, patient: PatientDetails, created_at: datetime) -> None:
    row = conn.execute(
        """
        INSERT INTO patients (
            first_name, middle_name, last_name, date_of_birth, email, phone,
            address_line1, address_line2, city, state, postal_code,
            blood_type, conditions, status, last_visit_date, allergies_reviewed_at,
            created_at, updated_at
        ) VALUES (
            %(first_name)s, %(middle_name)s, %(last_name)s, %(date_of_birth)s, %(email)s, %(phone)s,
            %(address_line1)s, %(address_line2)s, %(city)s, %(state)s, %(postal_code)s,
            %(blood_type)s, %(conditions)s, %(status)s, %(last_visit_date)s, %(allergies_reviewed_at)s,
            %(created_at)s, %(created_at)s
        )
        RETURNING id
        """,
        {**patient.model_dump(exclude={"allergies"}), "created_at": created_at},
    ).fetchone()
    assert row is not None
    patient_id = row["id"]

    for allergy in patient.allergies:
        allergy_row = conn.execute(
            """
            INSERT INTO patient_allergies (patient_id, allergen, criticality, recorded_at)
            VALUES (%s, %s, %s, %s)
            RETURNING id
            """,
            (patient_id, allergy.allergen, allergy.criticality, allergy.recorded_at),
        ).fetchone()
        assert allergy_row is not None
        with conn.cursor() as cur:
            cur.executemany(
                "INSERT INTO allergy_reactions (allergy_id, description, severity) VALUES (%s, %s, %s)",
                [(allergy_row["id"], r.description, r.severity) for r in allergy.reactions],
            )


def seed_if_empty(conn: DbConnection, count: int = DEFAULT_PATIENT_COUNT) -> int:
    """Insert `count` fake patients if the patients table is empty. Returns how many were added."""
    with conn.transaction():
        # Held until the transaction ends, so two API processes starting at once can't both seed.
        conn.execute("SELECT pg_advisory_xact_lock(%s)", (SEED_LOCK_ID,))
        row = conn.execute("SELECT EXISTS (SELECT 1 FROM patients) AS has_patients").fetchone()
        if row is not None and row["has_patients"]:
            return 0

        fake = Faker("en_US")
        fake.seed_instance(RANDOM_SEED)
        rng = random.Random(RANDOM_SEED)
        today = date.today()

        for index in range(count):
            data, created_at = _fake_patient(fake, rng, index, today)
            # Same validation as the API, so the seed can't hold data the API would reject.
            _insert_patient(conn, PatientDetails.model_validate(data), created_at)
    return count
