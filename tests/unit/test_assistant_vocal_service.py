"""Tests sans réseau de l'orchestration vocal → RAG / actions métier."""

import asyncio

import app.services.vocal.assistant_vocal_service as module


def run(coro):
    return asyncio.run(coro)


def test_synthese_vocale_nettoie_markdown_et_reste_courte():
    resultat = module._voix_courte(
        "Pour exploiter **FORMA-IA**, commencez par la [Veille](https://example.test). "
        "Ensuite, préparez un *TDR* et une offre. Enfin, ce détail reste affiché à l'écran."
    )

    assert "*" not in resultat
    assert "https://" not in resultat
    assert "Enfin" not in resultat
    assert len(resultat) <= 260


class FauxRag:
    async def traiter_message(self, question, conversation_id=None):
        return {
            "conversation_id": conversation_id or "conv-test",
            "reponse": "La recherche vectorielle retrouve les passages les plus proches.",
            "sources": [{"fichier": "support-rag.pdf", "page": 4, "score": 0.91}],
            "suggestions": ["Donne un exemple"],
        }


def test_question_rag_reutilise_c3_et_restitue_les_sources(monkeypatch):
    async def routeur(*args, **kwargs):
        return {
            "intention": "question_rag", "confiance": 0.95, "parametres": {},
            "parametres_manquants": [], "reponse_vocale": "Je recherche dans les supports.",
            "action_frontend": "ouvrir_chat_rag", "prefill": {},
        }

    monkeypatch.setattr(module, "router_commande", routeur)
    monkeypatch.setattr(module, "get_chat_orchestrator", lambda: FauxRag())

    resultat = run(module.AssistantVocalService().traiter("Explique la recherche vectorielle", conversation_id="conv-1"))

    assert resultat["etat"] == "reponse_sourcee"
    assert resultat["conversation_id"] == "conv-1"
    assert resultat["sources"][0]["page"] == 4
    assert resultat["action_frontend"] == "ouvrir_chat_rag"
    assert "sources sont affichées" in resultat["texte_a_lire"]


def test_question_dashboard_restitue_les_kpi_reels_transmis_par_interface():
    resultat = run(module.AssistantVocalService().traiter(
        "Interprète les chiffres du tableau de bord",
        dashboard_stats={
            "sessionsRealisees": 4, "participantsFormes": 28,
            "tauxPresenceMoyen": 91, "opportunitesDetectees": 7,
            "tdrGeneres": 3, "offresGenerees": 2,
            "chiffreAffairesFacture": 12_000_000,
            "chiffreAffairesEncaisse": 8_000_000,
            "montantImpaye": 4_000_000, "facturesEnRetard": 1,
        },
    ))

    assert resultat["etat"] == "synthese_tableau_bord"
    assert "M1 — Opportunités détectées : 7." in resultat["texte_affiche"]
    assert "91 %" in resultat["texte_affiche"]
    assert "4 millions d'ariary" in resultat["texte_affiche"]
    assert resultat["niveau_preuve"] == "indicateurs_interface"


def test_explication_pipeline_est_claire_et_ne_fabrique_pas_un_etat_de_dossier():
    resultat = run(module.AssistantVocalService().traiter(
        "Explique clairement les étapes du pipeline actuel",
    ))

    assert resultat["etat"] == "explication_pipeline"
    assert "M1 — Veille marché" in resultat["texte_affiche"]
    assert "M7 — Facturation" in resultat["texte_affiche"]
    assert "confirmer l'état d'un dossier précis" in resultat["texte_affiche"]


def test_action_complete_transmet_commande_sans_fausse_confirmation(monkeypatch):
    async def routeur(*args, **kwargs):
        return {
            "intention": "creer_seance", "confiance": 0.93,
            "parametres": {"nom_formation": "Python avancé", "date": "2026-10-29", "theme": "Introduction"},
            "parametres_manquants": [], "reponse_vocale": "Je prépare le formulaire.",
            "action_frontend": "ouvrir_formulaire_seance",
            "prefill": {"intitule": "Python", "dates": "2026-10-29"},
        }

    monkeypatch.setattr(module, "router_commande", routeur)
    resultat = run(module.AssistantVocalService().traiter(
        "Crée une séance Python avancé jeudi",
        sessions_disponibles=[{"id": "session-1", "titre": "Python avancé", "date_debut": "2026-10-20"}],
    ))

    assert resultat["etat"] == "action_a_executer"
    assert resultat["action_frontend"] == "ouvrir_formulaire_seance"
    assert resultat["execution_demandee"] is True
    assert "créée" not in resultat["texte_a_lire"]
    assert resultat["prefill"]["session_id"] == "session-1"


def test_session_homonyme_demande_une_precision_sans_ouvrir_un_ecran(monkeypatch):
    async def routeur(*args, **kwargs):
        return {
            "intention": "creer_seance", "confiance": 0.95,
            "parametres": {"nom_formation": "Python", "date": "2026-11-05", "theme": "Boucles"},
            "parametres_manquants": [], "reponse_vocale": "Je prépare la séance.",
            "action_frontend": "ouvrir_formulaire_seance", "prefill": {},
        }

    monkeypatch.setattr(module, "router_commande", routeur)
    result = run(module.AssistantVocalService().traiter(
        "Crée une séance Python jeudi",
        sessions_disponibles=[
            {"id": "s1", "titre": "Python", "date_debut": "2026-10-01"},
            {"id": "s2", "titre": "Python", "date_debut": "2026-11-01"},
        ],
    ))

    assert result["etat"] == "a_preciser"
    assert result["action_frontend"] is None
    assert "Plusieurs sessions correspondent" in result["texte_affiche"]


def test_creation_session_incomplete_demande_les_champs_requis(monkeypatch):
    async def routeur(*args, **kwargs):
        return {
            "intention": "creer_session", "confiance": 0.95, "parametres": {},
            "parametres_manquants": [], "reponse_vocale": "Je prépare la session.",
            "action_frontend": "ouvrir_formulaire_session", "prefill": {},
        }

    monkeypatch.setattr(module, "router_commande", routeur)
    result = run(module.AssistantVocalService().traiter("Crée une session"))

    assert result["etat"] == "a_preciser"
    assert result["action_frontend"] is None
    assert "intitulé de la formation" in result["texte_affiche"]
    assert "date de début" in result["texte_affiche"]


def test_faible_confiance_demande_reformulation(monkeypatch):
    async def routeur(*args, **kwargs):
        return {
            "intention": "creer_seance", "confiance": 0.32, "parametres": {},
            "parametres_manquants": [], "reponse_vocale": "", "action_frontend": "ouvrir_formulaire_seance",
            "prefill": {},
        }

    monkeypatch.setattr(module, "router_commande", routeur)
    resultat = run(module.AssistantVocalService().traiter("crée une..."))

    assert resultat["etat"] == "a_preciser"
    assert resultat["action_frontend"] is None


def test_aide_plateforme_est_distinguee_d_une_reponse_rag_non_sourcee(monkeypatch):
    async def routeur(*args, **kwargs):
        return {
            "intention": "question_rag", "confiance": 0.96, "parametres": {},
            "parametres_manquants": [], "reponse_vocale": "", "action_frontend": "ouvrir_chat_rag", "prefill": {},
        }

    class FauxGuide:
        async def traiter_message(self, question, conversation_id=None):
            return {
                "conversation_id": "conv-guide", "type_reponse": "aide_plateforme",
                "reponse": "Commencez par la veille, puis préparez le TDR.", "sources": [], "suggestions": [],
            }

    monkeypatch.setattr(module, "router_commande", routeur)
    monkeypatch.setattr(module, "get_chat_orchestrator", lambda: FauxGuide())
    resultat = run(module.AssistantVocalService().traiter("Comment utiliser cette plateforme ?"))

    assert resultat["etat"] == "reponse_plateforme"
    assert resultat["niveau_preuve"] == "connaissance_plateforme"
    assert "Commencez par la veille" in resultat["texte_affiche"]


def test_voix_ignore_code_et_tableaux():
    assert module._voix_courte("Voici le résultat.\n| Colonne | Valeur |\n```python\nsecret = 1\n```") == "Voici le résultat."


def test_precision_reprend_demande_en_cours(monkeypatch):
    seen=[]
    async def router(command, formations):
        seen.append(command)
        return {"intention":"creer_session","confiance":0.95,"parametres":{"nom_formation":"Python","date":"2026-11-05"},"parametres_manquants":[],"prefill":{},"reponse_vocale":"Vérification"}
    monkeypatch.setattr(module,"router_commande",router)
    result=run(module.AssistantVocalService().traiter("Le 5 novembre",contexte_action=["Crée une session Python"]))
    assert "Crée une session Python" in seen[0]
    assert "Le 5 novembre" in seen[0]
    assert result["prefill"]["date"]=="2026-11-05"
    assert result["action_frontend"]=="ouvrir_formulaire_session"


def test_veille_prepare_execution_et_pas_un_resultat_invente(monkeypatch):
    async def router(*args):
        return {"intention":"veille_marche","confiance":1,"parametres":{},"parametres_manquants":[],"prefill":{},"action_frontend":"lancer_veille","reponse_vocale":"Recherche"}
    monkeypatch.setattr(module,"router_commande",router)
    result=run(module.AssistantVocalService().traiter("Lance la veille"))
    assert result["execution_demandee"] is True
    assert result["action_frontend"]=="lancer_veille"
    assert "terminée" not in result["texte_affiche"]


def test_procedure_precise_non_sourcee_ne_devient_pas_guide_generique(monkeypatch):
    async def router(*args):
        return {"intention":"question_rag","confiance":1,"parametres":{},"parametres_manquants":[],"prefill":{},"reponse_vocale":""}
    class Chat:
        async def traiter_message(self,*args,**kwargs):
            return {"reponse":"Réponse inventée à ne pas diffuser","type_reponse":"aide_plateforme","sources":[]}
    monkeypatch.setattr(module,"router_commande",router)
    monkeypatch.setattr(module,"get_chat_orchestrator",lambda:Chat())
    result=run(module.AssistantVocalService().traiter("Comment valider les TDR ?"))
    assert result["etat"]=="reponse_sans_source"
    assert "inventée" not in result["texte_affiche"]
