"""Démarre l’API avec le port de l’hébergeur et initialise le catalogue local."""

import os
import sys
from pathlib import Path

from app.services.rag.catalogue_service import CHEMIN_CATALOGUE_DEFAUT


def main() -> None:
    template = Path(__file__).resolve().parents[1] / "app/config/catalogue_formations.example.yaml"
    CHEMIN_CATALOGUE_DEFAUT.parent.mkdir(parents=True, exist_ok=True)
    try:
        with CHEMIN_CATALOGUE_DEFAUT.open("xb") as catalogue:
            catalogue.write(template.read_bytes())
    except FileExistsError:
        pass

    port = os.environ.get("PORT") or "8000"
    os.execv(sys.executable, [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", port])


if __name__ == "__main__":
    main()
