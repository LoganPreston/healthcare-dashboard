"""Note endpoints, nested under a patient."""

import uuid

import pytest

UNKNOWN_ID = str(uuid.uuid4())


def test_create_note_returns_the_stored_note(create_patient, create_note):
    patient = create_patient()

    note = create_note(patient["id"], text="  BP 128/80.  ")

    assert note["patient_id"] == patient["id"]
    assert note["text"] == "BP 128/80."  # Whitespace trimmed.
    assert note["recorded_at"].startswith("2026-11-02T16:00:00")
    assert {"id", "created_at"} <= note.keys()


def test_create_note_for_unknown_patient_returns_404(client):
    response = client.post(
        f"/patients/{UNKNOWN_ID}/notes",
        json={"recorded_at": "2026-11-02T16:00:00Z", "text": "Follow-up visit."},
    )
    assert response.status_code == 404
    assert response.json() == {"detail": "Patient not found"}


@pytest.mark.parametrize(
    "body",
    [
        pytest.param({"recorded_at": "2026-11-02T16:00:00Z", "text": "   "}, id="blank text"),
        pytest.param({"recorded_at": "2026-11-02T16:00:00Z", "text": "x" * 10_001}, id="text too long"),
        pytest.param({"recorded_at": "2999-01-01T00:00:00Z", "text": "Visit."}, id="future time"),
        pytest.param({"recorded_at": "2026-11-02T16:00:00", "text": "Visit."}, id="no time zone"),
        pytest.param({"text": "Visit."}, id="missing time"),
    ],
)
def test_create_note_rejects_invalid_input(client, create_patient, body):
    patient = create_patient()
    assert client.post(f"/patients/{patient['id']}/notes", json=body).status_code == 422


def test_list_notes_newest_first(client, create_patient, create_note):
    patient = create_patient()
    for day in ("05", "20", "12"):
        create_note(patient["id"], text=f"Visit on the {day}th.", recorded_at=f"2026-10-{day}T16:00:00Z")

    body = client.get(f"/patients/{patient['id']}/notes").json()

    assert body["total"] == 3
    assert [n["text"] for n in body["items"]] == ["Visit on the 20th.", "Visit on the 12th.", "Visit on the 05th."]


def test_list_notes_paginates(client, create_patient, create_note):
    patient = create_patient()
    for day in range(1, 6):
        create_note(patient["id"], recorded_at=f"2026-10-0{day}T16:00:00Z")

    body = client.get(f"/patients/{patient['id']}/notes", params={"page": 2, "page_size": 2}).json()

    assert body["total"] == 5
    assert [n["recorded_at"][:10] for n in body["items"]] == ["2026-10-03", "2026-10-02"]


def test_list_notes_only_returns_that_patients_notes(client, create_patient, create_note):
    alex = create_patient()
    dana = create_patient(first_name="Dana")
    create_note(alex["id"], text="Alex's note.")
    create_note(dana["id"], text="Dana's note.")

    body = client.get(f"/patients/{alex['id']}/notes").json()

    assert [n["text"] for n in body["items"]] == ["Alex's note."]


def test_list_notes_for_patient_with_none_is_empty(client, create_patient):
    patient = create_patient()
    body = client.get(f"/patients/{patient['id']}/notes").json()
    assert (body["items"], body["total"]) == ([], 0)


def test_list_notes_for_unknown_patient_returns_404(client):
    assert client.get(f"/patients/{UNKNOWN_ID}/notes").status_code == 404


def test_delete_note(client, create_patient, create_note):
    patient = create_patient()
    note = create_note(patient["id"])

    assert client.delete(f"/patients/{patient['id']}/notes/{note['id']}").status_code == 204
    assert client.get(f"/patients/{patient['id']}/notes").json()["total"] == 0


def test_delete_note_through_another_patients_url_returns_404(client, create_patient, create_note):
    owner = create_patient()
    other = create_patient(first_name="Dana")
    note = create_note(owner["id"])

    assert client.delete(f"/patients/{other['id']}/notes/{note['id']}").status_code == 404
    # The note is still there.
    assert client.get(f"/patients/{owner['id']}/notes").json()["total"] == 1


def test_delete_unknown_note_returns_404(client, create_patient):
    patient = create_patient()
    response = client.delete(f"/patients/{patient['id']}/notes/{UNKNOWN_ID}")
    assert response.status_code == 404
    assert response.json() == {"detail": "Note not found"}
