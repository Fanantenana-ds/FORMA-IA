from contextlib import contextmanager
from datetime import UTC, date, datetime
from uuid import uuid4

from app.database import get_db
from app.main import app
from app.models.formation import Session
from app.models.public_registration import PublicAssessmentAttempt, PublicRegistrationLink
from app.models.rh import Candidat


def test_notifications_ne_listent_que_les_depots_et_reponses_de_l_organisation(client_role):
    client = client_role(role="DIRECTION")
    with contextmanager(app.dependency_overrides[get_db])() as db:
        owner_id = db.info["tenant_owner_id"]
        session = Session(titre="Gestion de projet", date_debut=date(2026, 12, 1), date_fin=date(2026, 12, 2))
        db.add(session)
        db.flush()
        initial = PublicRegistrationLink(kind="participant", session_id=session.id, token=uuid4().hex)
        final = PublicRegistrationLink(kind="post_formation", session_id=session.id, token=uuid4().hex)
        db.add_all([initial, final])
        db.flush()
        date_reponse = datetime.now(UTC)
        db.add_all([
            PublicAssessmentAttempt(link_id=initial.id, token=uuid4().hex, questions=[], submitted_at=date_reponse),
            PublicAssessmentAttempt(link_id=final.id, token=uuid4().hex, questions=[], submitted_at=date_reponse),
            PublicAssessmentAttempt(link_id=final.id, token=uuid4().hex, questions=[]),
            Candidat(nom="Candidat Test", poste_vise="Formation", cv_path="cv.pdf"),
            Candidat(nom="Sans CV", poste_vise="Formation"),
            Candidat(nom="Autre organisation", poste_vise="Formation", cv_path="cv.pdf", owner_id=uuid4()),
        ])
        db.flush()
        session_id = str(session.id)
        db.commit()
        assert session.owner_id == owner_id

    response = client.get("/api/v1/public/notifications")

    assert response.status_code == 200
    items = response.json()["items"]
    assert len(items) == 3
    assert {item["kind"] for item in items} == {"cv", "positionnement", "post_formation"}
    assert all(item["target_id"] == session_id for item in items if item["kind"] != "cv")
    assert next(item for item in items if item["kind"] == "cv")["label"] == "Candidat Test"
    assert all(set(item) == {"id", "kind", "target_id", "created_at", "label"} for item in items)


def test_notifications_exigent_une_session_direction(client, client_role):
    assert client.get("/api/v1/public/notifications").status_code == 401
    assistant = client_role(role="ASSISTANT")
    assert assistant.get("/api/v1/public/notifications").status_code == 403
