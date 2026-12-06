# app/models/__init__.py
from app.models.knowledge_base import KnowledgeBase

__all__ = [
    "KnowledgeBase",
]


def load_model_metadata():
    """Charge les modèles sans importer l'application FastAPI."""
    from app.database import Base
    from app.models import (  # noqa: F401
        document,
        facture,
        formation,
        historique_analyse,
        offre,
        opportunite,
        opportunity,
        projet,
        public_registration,
        revoked_token,
        rh,
        user,
        user_profile_photo,
    )

    return Base.metadata
