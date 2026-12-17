"""Patient endpoints: create, read, replace, delete, and list."""

import uuid

import pytest

from tests.conftest import patient_body

UNKNOWN_ID = str(uuid.uuid4())


# Create


def test_create_returns_the_stored_patient(client, create_patient):
    created = create_patient()

    assert created["first_name"] == "Alex"
    assert created["phone"] == "+18005550100"  # Normalized to E.164.
    assert created["allergies"][0]["reactions"] == [{"description": "Anaphylaxis", "severity": "severe"}]
    for server_field in ("id", "created_at", "updated_at", "age"):
        assert server_field in created
    # The POST response matches what GET returns afterward.
    assert client.get(f"/patients/{created['id']}").json() == created


def test_create_fills_in_allergy_recorded_at(create_patient):
    created = create_patient(allergies=[{"allergen": "Latex"}])
    assert created["allergies"][0]["recorded_at"] is not None


def test_create_ignores_server_owned_fields(create_patient):
    created = create_patient(id=UNKNOWN_ID, created_at="2000-01-01T00:00:00Z")
    assert created["id"] != UNKNOWN_ID
    assert not created["created_at"].startswith("2000")


@pytest.mark.parametrize(
    "overrides",
    [
        pytest.param({"first_name": "   "}, id="blank name"),
        pytest.param({"date_of_birth": "2999-01-01"}, id="future birth date"),
        pytest.param({"date_of_birth": "1850-01-01"}, id="implausible age"),
        pytest.param({"phone": "555-0100"}, id="short phone"),
        pytest.param({"email": "not-an-email"}, id="bad email"),
        pytest.param({"status": "deceased"}, id="unknown status"),
        pytest.param({"blood_type": "C+"}, id="unknown blood type"),
        pytest.param({"allergies": [{"allergen": "Latex"}, {"allergen": "latex"}]}, id="duplicate allergen"),
    ],
)
def test_create_rejects_invalid_input(client, overrides):
    response = client.post("/patients", json=patient_body(**overrides))
    assert response.status_code == 422


def test_create_requires_name_and_birth_date(client):
    response = client.post("/patients", json={"first_name": "Alex"})
    assert response.status_code == 422
    missing = {error["loc"][-1] for error in response.json()["detail"]}
    assert missing == {"last_name", "date_of_birth"}


# Read


def test_get_unknown_patient_returns_404(client):
    assert client.get(f"/patients/{UNKNOWN_ID}").status_code == 404


def test_get_with_malformed_id_returns_422(client):
    assert client.get("/patients/not-a-uuid").status_code == 422


# Replace


def test_put_replaces_fields_and_keeps_identity(client, create_patient):
    original = create_patient()
    replacement = patient_body(
        last_name="Cruz",
        conditions=[],
        allergies=[{"allergen": "Eggs"}, {"allergen": "Pollen"}],
    )

    response = client.put(f"/patients/{original['id']}", json=replacement)

    assert response.status_code == 200
    updated = response.json()
    assert updated["id"] == original["id"]
    assert updated["created_at"] == original["created_at"]
    assert updated["last_name"] == "Cruz"
    assert updated["conditions"] == []
    assert [a["allergen"] for a in updated["allergies"]] == ["Eggs", "Pollen"]


def test_put_omitted_optional_fields_are_cleared(client, create_patient):
    """PUT replaces the whole record, so leaving a field out clears it."""
    original = create_patient()
    body = patient_body()
    del body["email"], body["allergies"]

    updated = client.put(f"/patients/{original['id']}", json=body).json()

    assert updated["email"] is None
    assert updated["allergies"] == []


def test_put_unknown_patient_returns_404(client):
    assert client.put(f"/patients/{UNKNOWN_ID}", json=patient_body()).status_code == 404


def test_put_validates_like_post(client, create_patient):
    patient = create_patient()
    response = client.put(f"/patients/{patient['id']}", json=patient_body(first_name=""))
    assert response.status_code == 422


# Delete


def test_delete_removes_patient_and_their_records(client, db, create_patient, create_note):
    patient = create_patient()
    create_note(patient["id"])

    assert client.delete(f"/patients/{patient['id']}").status_code == 204
    assert client.get(f"/patients/{patient['id']}").status_code == 404
    for table in ("patient_allergies", "patient_notes"):
        row = db.execute(f"SELECT count(*) AS n FROM {table} WHERE patient_id = %s", (patient["id"],)).fetchone()
        assert row["n"] == 0, table
    assert db.execute("SELECT count(*) AS n FROM allergy_reactions").fetchone()["n"] == 0


def test_delete_unknown_patient_returns_404(client):
    assert client.delete(f"/patients/{UNKNOWN_ID}").status_code == 404


# List


def _names(response) -> list[str]:
    assert response.status_code == 200, response.text
    return [f"{p['first_name']} {p['last_name']}" for p in response.json()["items"]]


def test_list_paginates_with_a_total(client, create_patient):
    for last_name in ["Adams", "Baker", "Chen", "Diaz", "Evans"]:
        create_patient(last_name=last_name)

    body = client.get("/patients", params={"page": 2, "page_size": 2}).json()

    assert body["total"] == 5
    assert (body["page"], body["page_size"]) == (2, 2)
    assert [p["last_name"] for p in body["items"]] == ["Chen", "Diaz"]


def test_list_past_the_last_page_is_empty(client, create_patient):
    create_patient()
    body = client.get("/patients", params={"page": 5}).json()
    assert body["items"] == []
    assert body["total"] == 1


@pytest.mark.parametrize(
    "params",
    [{"page": 0}, {"page_size": 0}, {"page_size": 101}, {"sort": "email"}, {"status": "deceased"}],
)
def test_list_rejects_invalid_parameters(client, params):
    assert client.get("/patients", params=params).status_code == 422


@pytest.mark.parametrize(
    "search",
    ["kim", "ALEX", "alex kim", "kim, alex", "alex.kim@example"],
)
def test_list_search_matches_name_and_email(client, create_patient, search):
    create_patient()
    create_patient(first_name="Dana", last_name="Lee", email="dana@example.org")

    assert _names(client.get("/patients", params={"search": search})) == ["Alex Kim"]


def test_list_search_treats_wildcards_literally(client, create_patient):
    create_patient()
    assert _names(client.get("/patients", params={"search": "%"})) == []
    assert _names(client.get("/patients", params={"search": "_"})) == []


def test_list_blank_search_returns_everyone(client, create_patient):
    create_patient()
    assert client.get("/patients", params={"search": "  "}).json()["total"] == 1


def test_list_filters_by_status(client, create_patient):
    create_patient(first_name="Ari", status="good")
    create_patient(first_name="Bo", status="critical")

    response = client.get("/patients", params={"status": "critical"})

    assert _names(response) == ["Bo Kim"]
    assert response.json()["total"] == 1


def test_list_combines_search_and_status(client, create_patient):
    create_patient(first_name="Ari", status="good")
    create_patient(first_name="Bo", status="critical")
    # A different email too, since the default one contains "kim".
    create_patient(first_name="Cy", last_name="Lee", email="cy.lee@example.org", status="critical")

    response = client.get("/patients", params={"search": "kim", "status": "critical"})

    assert _names(response) == ["Bo Kim"]


@pytest.mark.parametrize(
    ("sort", "expected"),
    [
        ("name", ["Ari Adams", "Bo Baker", "Cy Chen"]),
        ("-name", ["Cy Chen", "Bo Baker", "Ari Adams"]),
        # Age ascending is youngest first.
        ("age", ["Bo Baker", "Cy Chen", "Ari Adams"]),
        ("-age", ["Ari Adams", "Cy Chen", "Bo Baker"]),
        # Status sorts by severity, most serious first, not alphabetically.
        ("status", ["Bo Baker", "Cy Chen", "Ari Adams"]),
        ("-status", ["Ari Adams", "Cy Chen", "Bo Baker"]),
    ],
)
def test_list_sorts(client, create_patient, sort, expected):
    create_patient(first_name="Ari", last_name="Adams", date_of_birth="1950-01-01", status="good")
    create_patient(first_name="Bo", last_name="Baker", date_of_birth="2010-01-01", status="critical")
    create_patient(first_name="Cy", last_name="Chen", date_of_birth="1990-01-01", status="fair")

    assert _names(client.get("/patients", params={"sort": sort})) == expected


def test_list_status_sort_puts_undetermined_last(client, create_patient):
    """Sorting by status goes from critical to good, with not-yet-assessed patients last."""
    for name, status in [("Ari", "undetermined"), ("Bo", "good"), ("Cy", "serious"), ("Di", "critical"), ("Ed", "fair")]:
        create_patient(first_name=name, last_name="Kim", status=status)

    assert _names(client.get("/patients", params={"sort": "status"})) == [
        "Di Kim", "Cy Kim", "Ed Kim", "Bo Kim", "Ari Kim"
    ]


@pytest.mark.parametrize(
    ("sort", "expected"),
    [
        ("last_visit", ["Ari Adams", "Bo Baker", "Cy Chen"]),
        ("-last_visit", ["Bo Baker", "Ari Adams", "Cy Chen"]),
    ],
)
def test_list_sorts_never_seen_patients_last(client, create_patient, sort, expected):
    create_patient(first_name="Ari", last_name="Adams", last_visit_date="2025-01-01")
    create_patient(first_name="Bo", last_name="Baker", last_visit_date="2026-01-01")
    create_patient(first_name="Cy", last_name="Chen", last_visit_date=None)

    assert _names(client.get("/patients", params={"sort": sort})) == expected


def test_list_order_is_stable_across_pages_for_ties(client, create_patient):
    """Patients with the same name come back in the same order on every page."""
    ids = {create_patient()["id"] for _ in range(5)}

    seen = []
    for page in (1, 2, 3):
        body = client.get("/patients", params={"page": page, "page_size": 2}).json()
        seen += [p["id"] for p in body["items"]]

    assert len(seen) == 5
    assert set(seen) == ids
