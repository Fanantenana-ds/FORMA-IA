import uuid
from contextlib import contextmanager
from datetime import date
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

from app.database import get_db
from app.main import app
from app.models.facture import StatutFacture
from app.services.dossier_service import DossierService
from app.services.hitl import hitl_helper
from app.services.rag import registry_service


def test_facturation_ignore_les_annulations_et_calcule_le_solde_par_facture():
    factures = [
        SimpleNamespace(id=1, statut=StatutFacture.PAYEE, montant_ttc=1200.0),
        SimpleNamespace(id=2, statut=StatutFacture.EMISE, montant_ttc=240.0),
        SimpleNamespace(id=3, statut=StatutFacture.ANNULEE, montant_ttc=800.0),
    ]
    db = MagicMock()
    paiements = db.query.return_value.filter.return_value.group_by.return_value.all
    paiements.return_value = [(1, 1440.0)]
    service = DossierService(db)

    etape = service._facturation(factures)
    assert etape["etat"] == "pending"
    assert "240 Ar à encaisser" in etape["detail"]

    paiements.return_value = [(1, 1440.0), (2, 240.0)]
    assert service._facturation(factures)["etat"] == "done"


@pytest.mark.parametrize(("statut", "nb_chunks", "attendu"), [
    ("indexe", 3, "done"),
    ("deja_indexe", 3, "done"),
    ("indexe", 0, "pending"),
    ("archive", 3, "pending"),
])
def test_etape_rag_un_support_indexe_suffit(monkeypatch, statut, nb_chunks, attendu):
    session_id = uuid.uuid4()
    session = SimpleNamespace(
        id=session_id, formateur_id=None, titre="Formation IA",
        date_debut=date(2026, 12, 1), date_fin=date(2026, 12, 2),
    )
    entries = [
        SimpleNamespace(collection="support", statut=statut, nb_chunks=nb_chunks),
        SimpleNamespace(collection="support", statut="erreur", nb_chunks=0),
        SimpleNamespace(collection="aide_plateforme", statut="indexe", nb_chunks=5),
    ]

    def lire_registre(identifiant):
        assert identifiant == str(session_id)
        return entries

    monkeypatch.setattr(registry_service, "entrees_pour_session", lire_registre)
    db = MagicMock()
    db.query.return_value.filter.return_value.scalar.return_value = 0
    db.query.return_value.filter.return_value.all.return_value = []
    steps = DossierService(db)._session_etapes(session)
    assert next(step for step in steps if step["cle"] == "supports")["etat"] == attendu


def _creer_opportunite(client):
    response = client.post("/api/v1/opportunites", json={"source": "TEXTE", "contenu": "Formation IA pour une administration"})
    assert response.status_code == 201
    return response.json()["id"]


def test_attestations_hitl_exigent_un_lot_approuve_de_la_session(monkeypatch):
    agent = "agent_5_attestations"
    summaries = [{"review_id": "autre"}, {"review_id": "brouillon"}, {"review_id": "lot"}]
    reviews = {
        "autre": {"status": "approved", "agent_id": agent, "data": {
            "session_id": "autre-session", "attestations": [{"pdf_generated": True}] * 3,
        }},
        "brouillon": {"status": "pending_review", "agent_id": agent, "data": {
            "session_id": "session", "attestations": [{"pdf_generated": True}],
        }},
        "lot": {"status": "approved", "agent_id": agent, "data": {
            "session_id": "session", "attestations": [{"pdf_generated": True}, {"pdf_generated": False}],
        }},
    }
    monkeypatch.setattr(hitl_helper, "list_reviews", lambda **_: summaries)
    monkeypatch.setattr(hitl_helper, "get_review", reviews.get)

    assert DossierService._attestations_hitl("session") == 1
    assert DossierService._attestations_hitl("sans-lot") == 0


def test_etat_dossier_sans_auth(client):
    response = client.get(f"/api/v1/dossiers/{uuid.uuid4()}/etat")
    assert response.status_code == 401


def test_etat_dossier_role_non_autorise(client_role):
    client = client_role(role="FORMATEUR")
    response = client.get(f"/api/v1/dossiers/{uuid.uuid4()}/etat")
    assert response.status_code == 403


def test_etat_dossier_introuvable(client_role):
    client = client_role(role="DIRECTION")
    response = client.get(f"/api/v1/dossiers/{uuid.uuid4()}/etat")
    assert response.status_code == 404


def test_etat_dossier_nouvelle_opportunite(client_role):
    client = client_role(role="DIRECTION")
    opportunite_id = _creer_opportunite(client)

    response = client.get(f"/api/v1/dossiers/{opportunite_id}/etat")
    assert response.status_code == 200
    data = response.json()

    cles = [e["cle"] for e in data["etapes"]]
    assert cles[:5] == ["opportunite", "tdr", "offre_technique", "offre_financiere", "preparation"]
    assert data["etapes"][0]["etat"] == "done"
    assert data["session_id"] is None
    assert data["prochaine_action"]["cle"] == "tdr"
    assert data["progression"] == {"faites": 1, "total": len(data["etapes"])}


def test_etat_dossier_lit_le_registre_rag_de_l_organisation(client_role, monkeypatch, tmp_path):
    client = client_role(role="DIRECTION")
    opportunite_id = _creer_opportunite(client)
    response = client.post("/api/v1/sessions", json={
        "titre": "Formation IA", "date_debut": "2026-12-01", "date_fin": "2026-12-02",
        "opportunite_id": opportunite_id,
    })
    assert response.status_code == 201
    session_id = response.json()["id"]
    registre_global = tmp_path / "index_registry.json"
    monkeypatch.setattr(registry_service, "CHEMIN_REGISTRE_DEFAUT", registre_global)
    with contextmanager(app.dependency_overrides[get_db])() as db:
        owner_id = str(db.info["tenant_owner_id"])
    registry_service.enregistrer_entree(
        registry_service.EntreeRegistre(
            hash="a" * 64, fichier="support.pdf", session_id=session_id, statut="indexe", nb_chunks=3,
        ),
        tmp_path / "tenants" / owner_id / registre_global.name,
    )

    response = client.get(f"/api/v1/dossiers/{opportunite_id}/etat")

    assert response.status_code == 200
    etapes = {etape["cle"]: etape for etape in response.json()["etapes"]}
    assert etapes["supports"]["etat"] == "done"


def test_etat_dossier_avance_apres_validation_du_tdr(client_role):
    client = client_role(role="DIRECTION")
    opportunite_id = _creer_opportunite(client)
    dossier_url = f"/api/v1/dossiers/{opportunite_id}/etat"

    document = client.post(
        "/api/v1/documents/tdr",
        json={
            "opportunite_id": opportunite_id,
            "client": "Administration de test",
            "objectifs": "Former les agents à PostgreSQL",
            "contenu": "TDR rédigé pour le dossier de test.",
        },
    )
    assert document.status_code == 201
    assert document.json()["statut_validation"] == "EN_ATTENTE"

    avant_validation = client.get(dossier_url)
    assert avant_validation.status_code == 200
    etat = avant_validation.json()
    assert etat["etapes"][1]["etat"] == "pending"
    assert etat["prochaine_action"]["cle"] == "tdr"
    assert etat["progression"]["faites"] == 1

    validation = client.post(
        f"/api/v1/documents/{document.json()['id']}/valider",
        json={"approuve": True},
    )
    assert validation.status_code == 200
    assert validation.json()["statut_validation"] == "VALIDE"

    apres_validation = client.get(dossier_url)
    assert apres_validation.status_code == 200
    etat = apres_validation.json()
    assert etat["opportunite_id"] == opportunite_id
    assert etat["etapes"][1]["etat"] == "done"
    assert etat["prochaine_action"]["cle"] == "offre_technique"
    assert etat["progression"]["faites"] == 2
