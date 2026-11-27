import asyncio

from docx import Document

from app.services.vocal import document_vocal_service as service


def test_analyse_docx_repond_avec_reference_de_source(monkeypatch, tmp_path):
    path = tmp_path / "support.docx"
    doc = Document()
    doc.add_paragraph("La gestion de projet comprend le cadrage, la planification et le suivi.")
    doc.save(path)
    contenu = path.read_bytes()

    class FauxProvider:
        async def generate(self, **kwargs):
            assert "cadrage" in kwargs["user_prompt"]
            assert "Question : Quels sont les éléments ?" in kwargs["user_prompt"]
            return {"content": '{"texte_affiche":"Le document cite le cadrage et la planification [Page/section 1].","texte_a_lire":"Il cite le cadrage et la planification."}'}

    monkeypatch.setattr(service, "get_llm_provider", lambda: FauxProvider())
    result = asyncio.run(service.analyser_document(contenu, "support.docx", "Quels sont les éléments ?"))

    assert result["etat"] == "reponse_document_sourcee"
    assert result["sources"] == [{"fichier": "support.docx", "page": 1}]


def test_analyse_document_refuse_extension_non_supportee():
    try:
        asyncio.run(service.analyser_document(b"document", "archive.zip", "Résume ce fichier"))
    except ValueError as error:
        assert "Formats acceptés" in str(error)
    else:
        raise AssertionError("Une archive ZIP ne doit pas être acceptée")
