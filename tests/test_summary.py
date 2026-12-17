"""GET /patients/{patient_id}/summary."""

import uuid


def _summary(client, patient_id: str) -> dict:
    response = client.get(f"/patients/{patient_id}/summary")
    assert response.status_code == 200, response.text
    return response.json()


def test_summary_carries_identifiers_and_clinical_fields(client, create_patient):
    patient = create_patient(middle_name="Ira")

    summary = _summary(client, patient["id"])

    assert summary["patient_id"] == patient["id"]
    assert summary["name"] == "Alex Ira Kim"
    assert summary["age"] == patient["age"]
    assert summary["blood_type"] == "O+"
    assert summary["conditions"] == ["Hypertension"]
    assert summary["allergies"] == patient["allergies"]
    assert summary["note_count"] == 0
    assert "generated_at" in summary


def test_summary_narrative_covers_profile_and_allergies(client, create_patient):
    patient = create_patient()

    narrative = _summary(client, patient["id"])["summary"]

    assert "Alex Kim is" in narrative
    assert "blood type O+" in narrative
    assert "Last seen on November 2, 2026" in narrative
    assert "Known conditions: Hypertension." in narrative
    assert "Penicillin (high criticality, severe anaphylaxis)" in narrative
    assert "No clinical notes on file." in narrative


def test_summary_tells_unreviewed_allergies_from_none(client, create_patient):
    never_reviewed = create_patient(allergies=[], allergies_reviewed_at=None)
    none_known = create_patient(allergies=[], allergies_reviewed_at="2026-10-01T15:00:00Z")

    assert "never been reviewed" in _summary(client, never_reviewed["id"])["summary"]
    assert "No known allergies as of October 1, 2026." in _summary(client, none_known["id"])["summary"]


def test_summary_quotes_the_newest_notes(client, create_patient, create_note):
    patient = create_patient()
    for day, text in [("01", "Oldest."), ("02", "Second."), ("03", "Third."), ("04", "Newest.")]:
        create_note(patient["id"], text=text, recorded_at=f"2026-10-{day}T16:00:00Z")

    summary = _summary(client, patient["id"])
    narrative = summary["summary"]

    assert summary["note_count"] == 4
    assert 'Most recently, on October 4, 2026: "Newest."' in narrative
    assert '"Third."' in narrative and '"Second."' in narrative
    assert "Oldest." not in narrative
    assert "1 older note is not shown here." in narrative


def test_summary_for_unknown_patient_returns_404(client):
    assert client.get(f"/patients/{uuid.uuid4()}/summary").status_code == 404
