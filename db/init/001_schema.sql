-- Runs once, when the Postgres container starts with an empty data volume.
-- To re-run after changing it: docker compose down -v && docker compose up -d db

CREATE TABLE patients (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    first_name             TEXT NOT NULL,
    middle_name            TEXT,
    last_name              TEXT NOT NULL,
    date_of_birth          DATE NOT NULL,
    email                  TEXT,
    phone                  TEXT,  -- E.164, like +18005550100
    address_line1          TEXT,
    address_line2          TEXT,
    city                   TEXT,
    state                  TEXT,
    postal_code            TEXT,
    blood_type             TEXT CHECK (blood_type IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
    conditions             TEXT[] NOT NULL DEFAULT '{}',
    -- Condition, on the scale hospitals use for condition reports. Undetermined: not yet assessed.
    status                 TEXT NOT NULL DEFAULT 'undetermined'
                           CHECK (status IN ('critical', 'serious', 'fair', 'good', 'undetermined')),
    last_visit_date        DATE,
    -- NULL: never reviewed. Set with no allergy rows: no known allergies.
    allergies_reviewed_at  TIMESTAMPTZ,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Default list order, and the columns the list can filter or sort on.
CREATE INDEX patients_name_idx ON patients (last_name, first_name);
CREATE INDEX patients_status_idx ON patients (status);
CREATE INDEX patients_last_visit_idx ON patients (last_visit_date);

CREATE TABLE patient_allergies (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id   UUID NOT NULL REFERENCES patients (id) ON DELETE CASCADE,
    allergen     TEXT NOT NULL,
    criticality  TEXT CHECK (criticality IN ('low', 'high', 'unable_to_assess')),
    recorded_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One row per allergen per patient, ignoring case. Its leading patient_id
-- column also serves lookups of a patient's allergies.
CREATE UNIQUE INDEX patient_allergies_patient_allergen_idx
    ON patient_allergies (patient_id, lower(allergen));

CREATE TABLE allergy_reactions (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    allergy_id   UUID NOT NULL REFERENCES patient_allergies (id) ON DELETE CASCADE,
    description  TEXT NOT NULL,
    severity     TEXT CHECK (severity IN ('mild', 'moderate', 'severe'))
);

CREATE INDEX allergy_reactions_allergy_idx ON allergy_reactions (allergy_id);

-- Keep updated_at current on every UPDATE, so no query can forget to set it.
CREATE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER patients_set_updated_at
    BEFORE UPDATE ON patients
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
