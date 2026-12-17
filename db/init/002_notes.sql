-- Clinical notes. Runs after 001_schema.sql on an empty data volume.
-- To add it to a database that already exists:
--   docker compose exec -T db psql -U healthcare -d healthcare < db/init/002_notes.sql

CREATE TABLE patient_notes (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id   UUID NOT NULL REFERENCES patients (id) ON DELETE CASCADE,
    -- When the observation happened, which can be earlier than created_at.
    recorded_at  TIMESTAMPTZ NOT NULL,
    text         TEXT NOT NULL CHECK (char_length(text) BETWEEN 1 AND 10000),
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Serves "this patient's notes, newest first", for the notes list and the summary.
CREATE INDEX patient_notes_patient_recorded_idx ON patient_notes (patient_id, recorded_at DESC);
