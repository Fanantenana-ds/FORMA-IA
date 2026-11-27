"""
Service utilitaire — Génère un résumé textuel du tableau de bord FORMA-IA
pour injection dans le contexte des agents IA (chat RAG et assistant vocal).

Utilisé par :
  - chat_orchestrator  → `consigne_additionnelle` quand la question porte sur le TDB
  - assistant_vocal_service → `contexte_action` injecté avant traitement
"""
from __future__ import annotations

import re
from datetime import datetime
from typing import Any


def _ar(v: float | None) -> str:
    """Format Ariary lisible."""
    if v is None:
        return "non disponible"
    if v >= 1_000_000:
        millions = v / 1_000_000
        valeur = f"{millions:.1f}".replace(".", ",").removesuffix(",0")
        return f"{valeur} million{'s' if millions != 1 else ''} d'ariary"
    if v >= 1_000:
        return f"{v / 1_000:.0f}k Ariary"
    return f"{int(v):,} Ariary"


def construire_contexte_dashboard(stats: dict[str, Any]) -> str:
    """
    Construit un bloc de contexte Markdown à injecter dans le prompt IA.

    ``stats`` est le dictionnaire retourné par DashboardService
    (ou tout dict compatible KPIStats du frontend).
    """
    now = datetime.now()
    date_str = now.strftime("%A %d %B %Y à %H:%M")

    # ── Formations ───────────────────────────────────────────────
    sessions       = stats.get("sessionsRealisees", stats.get("sessions_realisees", stats.get("session_realisees", 0)))
    participants   = stats.get("participantsFormes", stats.get("participants_formes", stats.get("participant", 0)))
    taux_presence  = stats.get("tauxPresenceMoyen", stats.get("taux_presence_moyen", stats.get("taux_presence", 0)))
    statut_presence = "✅ objectif atteint (≥ 85%)" if taux_presence >= 85 else "⚠️ sous l'objectif de 85%"

    # ── Opportunités ─────────────────────────────────────────────
    opp_total      = stats.get("opportunitesDetectees", stats.get("opportunites_detectees", stats.get("opportunite_total", 0)))
    opp_domaines   = stats.get("opportuniteParDomaine", stats.get("opportunite_par_domaine", {}))

    # ── Documents ────────────────────────────────────────────────
    tdr            = stats.get("tdrGeneres", stats.get("tdr_generes", 0))
    offres         = stats.get("offresGenerees", stats.get("offres_generees", 0))
    attestations   = stats.get("attestationsGenerees", stats.get("attestations_generees", 0))
    relances       = stats.get("relancesEnvoyees", stats.get("relances_envoyees", 0))

    # ── Facturation ──────────────────────────────────────────────
    ca_facture     = stats.get("chiffreAffairesFacture", stats.get("chiffre_affaires_facture", 0))
    ca_encaisse    = stats.get("chiffreAffairesEncaisse", stats.get("chiffre_affaires_encaisse", 0))
    montant_impaye = stats.get("montantImpaye", stats.get("montant_impaye", 0))
    factures_retard = stats.get("facturesEnRetard", stats.get("factures_en_retard", 0))
    sante_fin = "✅ bonne" if factures_retard == 0 else f"⚠️ {factures_retard} facture(s) en retard"

    # ── Domaines lisibles ─────────────────────────────────────────
    domaines_str = ""
    if isinstance(opp_domaines, dict) and opp_domaines:
        domaines_str = ", ".join(f"{d}: {n}" for d, n in opp_domaines.items())
    elif isinstance(opp_domaines, list):
        domaines_str = ", ".join(
            f"{item.get('domaine','?')}: {item.get('nombre',0)}"
            for item in opp_domaines[:5]
            if isinstance(item, dict)
        )

    contexte = f"""---
📊 CONTEXTE TEMPS RÉEL — Tableau de bord FORMA-IA
Date : {date_str}

## Formations
- Sessions réalisées : {sessions}
- Participants formés : {participants}
- Taux de présence moyen : {taux_presence}% — {statut_presence}

## Pipeline commercial (CRM)
- Marchés / appels d'offres détectés : {opp_total}
{f"- Répartition par domaine : {domaines_str}" if domaines_str else ""}

## Documents générés
- TDR produits : {tdr}
- Offres générées : {offres}
- Attestations émises : {attestations}
- Relances envoyées : {relances}

## Situation financière
- Chiffre d'affaires facturé HT : {_ar(ca_facture)}
- Montant encaissé : {_ar(ca_encaisse)}
- Montant impayé restant : {_ar(montant_impaye)}
- Santé de la facturation : {sante_fin}
---"""

    return contexte.strip()


def est_question_dashboard(texte: str) -> bool:
    """
    Détecte si un message utilisateur porte sur les indicateurs / tableau de bord.
    Utilisé par le chat_orchestrator pour décider d'injecter le contexte KPI.
    """
    mots_cles = (
        "tableau de bord", "dashboard", "indicateur", "kpi", "statistique",
        "chiffre", "bilan", "résultat", "performance", "taux de présence",
        "sessions", "participants", "factur", "encaiss", "impayé", "retard",
        "opportunité", "domaine", "ca ", "chiffre d'affaire", "attesta",
        "état de la plateforme", "santé", "activité", "rapport général",
        "ce qui se passe", "plateforme fait", "avancement",
    )
    t = texte.lower()
    return any(m in t for m in mots_cles) or bool(re.search(r"\bcomment va(?:\s|$)", t))


def resumer_tableau_de_bord(stats: dict[str, Any] | None) -> tuple[str, str]:
    """Produit une lecture factuelle des KPI transmis par l'interface React."""
    if not stats:
        message = "Je n'ai pas reçu les indicateurs du tableau de bord. Actualisez les données puis posez-moi à nouveau la question."
        return message, message

    def value(camel: str, snake: str, default: Any = None) -> Any:
        return stats.get(camel, stats.get(snake, default))

    lines = ["Lecture des indicateurs actuels"]
    oral_parts: list[str] = []
    opportunities = value("opportunitesDetectees", "opportunites_detectees")
    sessions = value("sessionsRealisees", "sessions_realisees")
    participants = value("participantsFormes", "participants_formes")
    attendance = value("tauxPresenceMoyen", "taux_presence_moyen")
    tdr = value("tdrGeneres", "tdr_generes")
    offers = value("offresGenerees", "offres_generees")
    billed = value("chiffreAffairesFacture", "chiffre_affaires_facture")
    received = value("chiffreAffairesEncaisse", "chiffre_affaires_encaisse")
    due = value("montantImpaye", "montant_impaye")
    late = value("facturesEnRetard", "factures_en_retard")

    if opportunities is not None:
        lines.append(f"M1 — Opportunités détectées : {opportunities}.")
        oral_parts.append(f"M1 a détecté {opportunities} opportunités")
    if tdr is not None or offers is not None:
        lines.append(f"M2/M3 — Documents commerciaux : {tdr if tdr is not None else 'non disponible'} TDR et {offers if offers is not None else 'non disponible'} offres.")
    if sessions is not None:
        lines.append(f"M5 — Sessions réalisées : {sessions}.")
        activity = f"Le tableau de bord indique {sessions} session(s) réalisée(s)"
        if participants is not None and not stats.get("presenceIndisponible"):
            activity += f" et {participants} participant(s) formé(s)"
        if attendance is not None and not stats.get("presenceIndisponible"):
            activity += f", avec une présence moyenne de {str(attendance).replace('.', ',')} %"
        oral_parts.insert(0, activity)
    if participants is not None:
        lines.append(f"Participants formés : {participants}.")
    if attendance is not None and not stats.get("presenceIndisponible", False):
        lines.append(f"Taux moyen de présence : {attendance} %.")
    if billed is not None or received is not None or due is not None:
        billing = (
            f"M7 — Facturation : { _ar(float(billed)) if billed is not None else 'montant facturé non disponible' } facturé, "
            f"{ _ar(float(received)) if received is not None else 'montant encaissé non disponible' } encaissé et "
            f"{ _ar(float(due)) if due is not None else 'reste dû non disponible' } restant dû."
        )
        lines.append(billing)
    if late is not None:
        lines.append(f"Factures en retard : {late}.")
        if due is not None:
            oral_parts.append(f"il reste {_ar(float(due))} à encaisser, avec {late} facture(s) en retard")

    if len(lines) == 1:
        message = "Les indicateurs détaillés ne sont pas disponibles dans les données reçues par l'assistant. Je peux néanmoins expliquer le rôle de chaque étape du pipeline."
        return message, message

    if billed is not None and received is not None and float(received) > float(billed):
        lines.append("Point de vigilance : le montant encaissé dépasse le montant facturé affiché. Vérifiez les périodes et les périmètres de calcul avant de tirer une conclusion financière.")
        oral_parts.insert(1, "Le montant encaissé affiché dépasse le facturé hors taxes. Vérifiez les périodes et les bases de calcul")
    if tdr and offers == 0:
        action = "Vérifiez dans les dossiers quels TDR validés peuvent passer à la préparation d’une offre."
        lines.append("Action proposée : " + action)
        oral_parts.insert(1, action.rstrip("."))
    lines.append("Ces valeurs sont des indicateurs agrégés. Elles ne confirment pas, à elles seules, l'avancement de chaque dossier dans le pipeline.")
    displayed = "\n".join(lines)
    spoken = ". ".join(oral_parts[:3]) + "." if oral_parts else "Les indicateurs disponibles sont détaillés à l’écran."
    return displayed, spoken


def est_demande_explication_pipeline(texte: str) -> bool:
    t = texte.lower()
    concerne_pipeline = any(word in t for word in ("pipeline", "étapes", "etapes", "parcours", "processus"))
    demande_detail = any(word in t for word in ("explique", "détaille", "detaille", "résume", "resume", "comment fonctionne", "interprète", "interprete"))
    return concerne_pipeline and demande_detail


def expliquer_pipeline(stats: dict[str, Any] | None = None) -> tuple[str, str]:
    displayed = (
        "Parcours métier FORMA-IA\n"
        "1. M1 — Veille marché : repérer et qualifier des opportunités. Une détection n'est pas encore un contrat gagné.\n"
        "2. M2 — TDR : préparer les termes de référence du besoin retenu, avec validation humaine.\n"
        "3. M3 — Offre : élaborer les propositions technique et financière.\n"
        "4. Préparation : construire le budget et l'emploi du temps après accord du client.\n"
        "5. C3/RAG et M5 : indexer les supports puis gérer la session, les participants, les évaluations et les présences.\n"
        "6. M6 — Attestations : préparer les attestations des participants qui remplissent les critères de présence, puis les soumettre au contrôle prévu.\n"
        "7. M7 — Facturation : suivre les factures, règlements et relances.\n\n"
        "Le tableau de bord présente des indicateurs agrégés. Pour confirmer l'état d'un dossier précis, il faut consulter son écran métier et son historique de validation."
    )
    spoken = "Le parcours commence par la veille M1, puis les TDR M2 et l'offre M3. Après accord, on prépare budget et planning, on organise la session avec les supports et évaluations, on émet les attestations admissibles, puis M7 suit la facturation. Les validations humaines restent nécessaires aux étapes prévues."
    if stats:
        indicators, indicators_spoken = resumer_tableau_de_bord(stats)
        if "Lecture des indicateurs actuels" in indicators:
            displayed += "\n\n" + indicators
            spoken += " " + indicators_spoken
    return displayed, spoken
