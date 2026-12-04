import asyncio
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

from app.api.v1.endpoints import formation_ia as routes


@pytest.mark.parametrize(("response", "status"), [
    ({"content": '{"conclusion":"Une synthèse corrigée."}'}, None),
    ({"content": '{"statistiques_participants":{"total_inscrits":99}}'}, 502),
    ({"content": '{"conclusion":', "finish_reason": "length"}, 502),
])
def test_correction_du_rapport_enregistre_uniquement_une_version_valide(monkeypatch, response, status):
    report = {
        "conclusion": "Conclusion initiale",
        "statistiques_participants": {"total_inscrits": 8},
        "metadata": {"session_id": "session"},
    }
    review = {
        "agent_id": "agent_6_report", "status": "pending_review",
        "data": report, "updated_at": "version-1",
    }
    monkeypatch.setattr(routes, "_get", lambda _: review)
    save = MagicMock()
    monkeypatch.setattr(routes, "replace_pending_review_data", save)
    monkeypatch.setattr(routes, "get_llm_provider", lambda: MagicMock(generate=AsyncMock(return_value=response)))

    if status:
        with pytest.raises(HTTPException) as error:
            asyncio.run(routes._correct_pending_review("rapport-1", "Préciser la conclusion."))
        assert error.value.status_code == status
        save.assert_not_called()
    else:
        result = asyncio.run(routes._correct_pending_review("rapport-1", "Préciser la conclusion."))
        assert result.review_id == "rapport-1"
        saved = save.call_args.args[1]
        assert saved["conclusion"] == "Une synthèse corrigée."
        assert saved["statistiques_participants"] == report["statistiques_participants"]
        assert saved["metadata"] == report["metadata"]
        assert save.call_args.kwargs == {"manual": False}
    assert report["conclusion"] == "Conclusion initiale"
