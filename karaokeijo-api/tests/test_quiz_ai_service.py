import json
import pytest
from unittest.mock import AsyncMock, patch, MagicMock
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.database import Base, get_db
from app.main import app
from app.models.models import QuizQuestion
from app.schemas.schemas import (
    QuizQuestionInput,
    QuizQuestionOutput,
    QuizReviewBatchResponse,
)
from app.services.quiz_ai_service import (
    check_ai_api_key,
    review_quiz_questions,
    _parse_and_validate_ai_response,
)


@pytest.fixture
def quiz_ai_test_db():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)
    session = TestingSessionLocal()

    yield client, session

    app.dependency_overrides.clear()
    Base.metadata.drop_all(engine)


# ==========================================
# 1. Testes de Validação de Configuração (.env)
# ==========================================
def test_check_ai_api_key_missing_raises_http_400():
    """Verifica se lança HTTPException 400 clara quando a chave não está preenchida."""
    with patch.object(settings, "AI_API_KEY", None), patch.dict("os.environ", {}, clear=True):
        with pytest.raises(HTTPException) as exc_info:
            check_ai_api_key()
        assert exc_info.value.status_code == 400
        assert "AI_API_KEY" in exc_info.value.detail


def test_check_ai_api_key_success():
    """Verifica se retorna a chave quando configurada."""
    with patch.object(settings, "AI_API_KEY", "test-key-123"):
        key = check_ai_api_key()
        assert key == "test-key-123"


# ==========================================
# 2. Testes Unitários do Serviço de IA
# ==========================================
@pytest.mark.anyio
async def test_review_quiz_questions_empty_list():
    """Lista vazia de questões deve retornar lista vazia sem requisições."""
    result = await review_quiz_questions([])
    assert result == []


def test_parse_and_validate_preserves_bands_and_correct_index():
    """
    Testa se o parser preserva estritamente o índice da resposta correta
    e normaliza dados de cultura pop/música.
    """
    inputs = [
        QuizQuestionInput(
            id=10,
            question="Qual banda inglesa lançou a música 'Bohemian Rhapsody'?",
            options=["Rainha", "Os Besouros", "Pedras Rolantes", "Led Zeppelin"],
            correct_option_index=0,
            original_question="Which English band released the song 'Bohemian Rhapsody'?",
            original_options=["Queen", "The Beatles", "The Rolling Stones", "Led Zeppelin"],
            category="Música",
        )
    ]

    # Resposta simulada da LLM corrigindo os nomes próprios sem traduzir
    mock_ai_json = json.dumps(
        {
            "reviewed_questions": [
                {
                    "id": 10,
                    "question": "Qual banda britânica lançou a icônica música 'Bohemian Rhapsody'?",
                    "options": ["Queen", "The Beatles", "The Rolling Stones", "Led Zeppelin"],
                    "correct_option_index": 0,
                    "explanation": "Nomes próprios 'Queen', 'The Beatles' e 'The Rolling Stones' restaurados.",
                    "category": "Entretenimento: Música",
                }
            ]
        }
    )

    outputs = _parse_and_validate_ai_response(mock_ai_json, inputs)
    assert len(outputs) == 1
    out = outputs[0]
    assert out.id == 10
    assert out.correct_option_index == 0
    assert "Queen" in out.options[0]
    assert "The Beatles" in out.options[1]
    assert "The Rolling Stones" in out.options[2]
    assert "Led Zeppelin" in out.options[3]
    assert "Bohemian Rhapsody" in out.question


def test_parse_and_validate_forces_original_correct_index_if_ai_alters_it():
    """
    Diretriz 4: O gabarito não pode ser trocado. Se a LLM tentar alterar
    o índice correto, o serviço deve forçar a preservação do índice original.
    """
    inputs = [
        QuizQuestionInput(
            id=1,
            question="Quem gravou 'Smells Like Teen Spirit'?",
            options=["Nirvana", "Pérola Jam", "Jardim do Som", "Alice em Cadeias"],
            correct_option_index=0,
        )
    ]

    mock_ai_json = json.dumps(
        {
            "reviewed_questions": [
                {
                    "id": 1,
                    "question": "Qual banda gravou a música 'Smells Like Teen Spirit'?",
                    "options": ["Nirvana", "Pearl Jam", "Soundgarden", "Alice in Chains"],
                    "correct_option_index": 2,  # Erro intencional simulado da IA
                    "explanation": "Nomes próprios restaurados",
                }
            ]
        }
    )

    outputs = _parse_and_validate_ai_response(mock_ai_json, inputs)
    assert outputs[0].correct_option_index == 0  # Forçado para o original


@pytest.mark.anyio
async def test_review_quiz_questions_with_gemini_mock():
    """Testa chamada de alto nível ao serviço com mock do Google Gemini."""
    inputs = [
        QuizQuestionInput(
            id=1,
            question="Qual banda gravou 'Iron Maiden'?",
            options=["Donzela de Ferro", "Metallica", "Megadeth", "Slayer"],
            correct_option_index=0,
        )
    ]

    ai_return_json = json.dumps(
        {
            "reviewed_questions": [
                {
                    "id": 1,
                    "question": "Qual banda britânica gravou a faixa 'Iron Maiden'?",
                    "options": ["Iron Maiden", "Metallica", "Megadeth", "Slayer"],
                    "correct_option_index": 0,
                    "explanation": "Nome da banda 'Iron Maiden' preservado em inglês.",
                }
            ]
        }
    )

    with patch.object(settings, "AI_API_KEY", "fake-gemini-key"), \
         patch.object(settings, "AI_PROVIDER", "gemini"), \
         patch("app.services.quiz_ai_service._call_gemini_api", new_callable=AsyncMock) as mock_gemini:

        mock_gemini.return_value = ai_return_json
        results = await review_quiz_questions(inputs)

        assert len(results) == 1
        assert results[0].options[0] == "Iron Maiden"
        mock_gemini.assert_called_once()


@pytest.mark.anyio
async def test_review_quiz_questions_with_openai_mock():
    """Testa chamada de alto nível ao serviço com mock do OpenAI."""
    inputs = [
        QuizQuestionInput(
            id=2,
            question="Qual vocalista liderou o Queen?",
            options=["Mercúrio Freddie", "David Bowie", "Elton John", "Mick Jagger"],
            correct_option_index=0,
        )
    ]

    ai_return_json = json.dumps(
        {
            "reviewed_questions": [
                {
                    "id": 2,
                    "question": "Qual lendário cantor foi o vocalista principal da banda Queen?",
                    "options": ["Freddie Mercury", "David Bowie", "Elton John", "Mick Jagger"],
                    "correct_option_index": 0,
                    "explanation": "Nome 'Freddie Mercury' e banda 'Queen' corrigidos.",
                }
            ]
        }
    )

    with patch.object(settings, "AI_API_KEY", "fake-openai-key"), \
         patch.object(settings, "AI_PROVIDER", "openai"), \
         patch("app.services.quiz_ai_service._call_openai_api", new_callable=AsyncMock) as mock_openai:

        mock_openai.return_value = ai_return_json
        results = await review_quiz_questions(inputs)

        assert len(results) == 1
        assert results[0].options[0] == "Freddie Mercury"
        mock_openai.assert_called_once()


# ==========================================
# 3. Testes dos Endpoints Administrativos (/api/admin/quiz)
# ==========================================
def test_ai_correct_endpoint_missing_api_key(quiz_ai_test_db):
    """Verifica se o endpoint retorna 400 amigável quando AI_API_KEY não está no .env."""
    client, _ = quiz_ai_test_db
    with patch.object(settings, "AI_API_KEY", None), patch.dict("os.environ", {}, clear=True):
        res = client.post(
            "/api/admin/quiz/ai-correct",
            json={
                "single_question": {
                    "question": "Qual banda lançou Smells Like Teen Spirit?",
                    "options": ["Nirvana", "Pearl Jam", "Soundgarden", "Alice in Chains"],
                    "correct_option_index": 0,
                }
            },
        )
        assert res.status_code == 400
        assert "AI_API_KEY" in res.json()["detail"]


def test_ai_correct_endpoint_single_question_preview_mode(quiz_ai_test_db):
    """Testa revisão de questão avulsa em modo preview (auto_apply=False)."""
    client, session = quiz_ai_test_db

    mock_outputs = [
        QuizQuestionOutput(
            question="Qual banda de Seattle lançou o clássico 'Smells Like Teen Spirit'?",
            options=["Nirvana", "Pearl Jam", "Soundgarden", "Alice in Chains"],
            correct_option_index=0,
            explanation="Melhorada a naturalidade da pergunta e preservados os nomes das bandas.",
            category="Rock / Grunge",
        )
    ]

    with patch.object(settings, "AI_API_KEY", "fake-key"), \
         patch("app.api.v1.admin.review_quiz_questions", new_callable=AsyncMock) as mock_review:

        mock_review.return_value = mock_outputs

        payload = {
            "single_question": {
                "question": "Qual banda lançou Smells Like Teen Spirit?",
                "options": ["Nirvana", "Pérola Jam", "Jardim Som", "Alice Cadeias"],
                "correct_option_index": 0,
                "category": "Rock",
            },
            "auto_apply": False,
        }

        res = client.post("/api/admin/quiz/ai-correct", json=payload)
        assert res.status_code == 200
        data = res.json()

        assert data["success"] is True
        assert data["auto_applied"] is False
        assert data["total_processed"] == 1
        item = data["items"][0]
        assert item["applied"] is False
        assert "Smells Like Teen Spirit" in item["before"]["question"]
        assert "Seattle" in item["after"]["question"]
        assert item["after"]["options"][1] == "Pearl Jam"

        # Garante que NADA foi salvo no SQLite
        assert session.query(QuizQuestion).count() == 0


def test_ai_correct_endpoint_single_question_auto_apply_creates_record(quiz_ai_test_db):
    """Testa revisão de questão avulsa com auto_apply=True gravando novo registro no SQLite."""
    client, session = quiz_ai_test_db

    mock_outputs = [
        QuizQuestionOutput(
            question="Qual banda gravou 'Iron Maiden'?",
            options=["Iron Maiden", "Metallica", "Megadeth", "Slayer"],
            correct_option_index=0,
            explanation="Banda preservada.",
            category="Heavy Metal",
        )
    ]

    with patch.object(settings, "AI_API_KEY", "fake-key"), \
         patch("app.api.v1.admin.review_quiz_questions", new_callable=AsyncMock) as mock_review:

        mock_review.return_value = mock_outputs

        payload = {
            "single_question": {
                "question": "Qual banda gravou Donzela de Ferro?",
                "options": ["Donzela de Ferro", "Metallica", "Megadeth", "Slayer"],
                "correct_option_index": 0,
            },
            "auto_apply": True,
        }

        res = client.post("/api/admin/quiz/ai-correct", json=payload)
        assert res.status_code == 200
        data = res.json()

        assert data["auto_applied"] is True
        assert data["items"][0]["applied"] is True

        # Verifica se foi gravado no banco SQLite com ai_reviewed=True
        saved_q = session.query(QuizQuestion).first()
        assert saved_q is not None
        assert saved_q.ai_reviewed is True
        assert saved_q.options[0] == "Iron Maiden"


def test_ai_correct_endpoint_stored_question_ids_auto_apply(quiz_ai_test_db):
    """Testa atualização de questões existentes por IDs no SQLite com auto_apply=True."""
    client, session = quiz_ai_test_db

    # Cria questão no SQLite com tradução macarrônica
    q1 = QuizQuestion(
        question="Qual banda inglesa é liderada por Pedras Rolantes?",
        options=["The Rolling Stones", "Os Besouros", "Quem", "A Porta"],
        correct_option_index=0,
        category="Música",
        is_manual=False,
        ai_reviewed=False,
    )
    session.add(q1)
    session.commit()
    session.refresh(q1)

    mock_outputs = [
        QuizQuestionOutput(
            id=q1.id,
            question="Qual lendária banda de rock inglesa é liderada por Mick Jagger?",
            options=["The Rolling Stones", "The Beatles", "The Who", "The Doors"],
            correct_option_index=0,
            explanation="Nomes de bandas preservados.",
            category="Rock Clássico",
        )
    ]

    with patch.object(settings, "AI_API_KEY", "fake-key"), \
         patch("app.api.v1.admin.review_quiz_questions", new_callable=AsyncMock) as mock_review:

        mock_review.return_value = mock_outputs

        payload = {
            "question_ids": [q1.id],
            "auto_apply": True,
        }

        res = client.post("/api/admin/quiz/ai-correct", json=payload)
        assert res.status_code == 200
        data = res.json()

        assert data["auto_applied"] is True
        assert data["items"][0]["applied"] is True
        assert data["items"][0]["after"]["options"][1] == "The Beatles"

        # Valida no SQLite se o registro foi atualizado
        session.refresh(q1)
        assert q1.ai_reviewed is True
        assert "Mick Jagger" in q1.question
        assert q1.options == ["The Rolling Stones", "The Beatles", "The Who", "The Doors"]


def test_batch_ai_clean_missing_api_key(quiz_ai_test_db):
    """Endpoint batch-ai-clean deve falhar com 400 se AI_API_KEY não estiver no .env."""
    client, _ = quiz_ai_test_db
    with patch.object(settings, "AI_API_KEY", None), patch.dict("os.environ", {}, clear=True):
        res = client.post("/api/admin/quiz/batch-ai-clean")
        assert res.status_code == 400
        assert "AI_API_KEY" in res.json()["detail"]


def test_batch_ai_clean_no_unreviewed_questions(quiz_ai_test_db):
    """Endpoint batch-ai-clean quando não há questões pendentes."""
    client, _ = quiz_ai_test_db
    with patch.object(settings, "AI_API_KEY", "fake-key"):
        res = client.post("/api/admin/quiz/batch-ai-clean")
        assert res.status_code == 200
        data = res.json()
        assert data["total_found"] == 0
        assert data["total_cleaned"] == 0
        assert data["remaining_unreviewed"] == 0


def test_batch_ai_clean_processes_only_unreviewed_external_questions(quiz_ai_test_db):
    """
    Testa se batch-ai-clean processa exclusivamente questões com is_manual=False
    e ai_reviewed=False, atualizando o banco e marcando ai_reviewed=True.
    """
    client, session = quiz_ai_test_db

    # 1. Questão manual (deve ser IGNORADA)
    manual_q = QuizQuestion(
        question="Questão Manual Já Criada",
        options=["A", "B", "C", "D"],
        correct_option_index=0,
        is_manual=True,
        ai_reviewed=False,
    )
    # 2. Questão externa já revisada (deve ser IGNORADA)
    already_reviewed_q = QuizQuestion(
        question="Questão Externa Já Revisada",
        options=["A", "B", "C", "D"],
        correct_option_index=1,
        is_manual=False,
        ai_reviewed=True,
    )
    # 3. Questão externa NÃO revisada (DEVE SER PROCESSADA)
    external_q1 = QuizQuestion(
        question="Qual o nome do álbum de estreia de Donzela de Ferro?",
        options=["Donzela de Ferro", "Matadores", "O Número da Besta", "Pedaço de Mente"],
        correct_option_index=0,
        is_manual=False,
        ai_reviewed=False,
    )
    # 4. Outra questão externa NÃO revisada (DEVE SER PROCESSADA)
    external_q2 = QuizQuestion(
        question="Qual banda toca 'Hotel Califórnia'?",
        options=["Águias", "Fleetwood Mac", "América", "Chicago"],
        correct_option_index=0,
        is_manual=False,
        ai_reviewed=False,
    )

    session.add_all([manual_q, already_reviewed_q, external_q1, external_q2])
    session.commit()
    session.refresh(external_q1)
    session.refresh(external_q2)

    mock_outputs = [
        QuizQuestionOutput(
            id=external_q1.id,
            question="Qual o título do álbum de estreia da banda Iron Maiden?",
            options=["Iron Maiden", "Killers", "The Number of the Beast", "Piece of Mind"],
            correct_option_index=0,
            explanation="Álbuns e banda preservados.",
        ),
        QuizQuestionOutput(
            id=external_q2.id,
            question="Qual banda clássica lançou a icônica música 'Hotel California'?",
            options=["Eagles", "Fleetwood Mac", "America", "Chicago"],
            correct_option_index=0,
            explanation="Banda Eagles preservada.",
        ),
    ]

    with patch.object(settings, "AI_API_KEY", "fake-key"), \
         patch("app.api.v1.admin.review_quiz_questions", new_callable=AsyncMock) as mock_review:

        mock_review.return_value = mock_outputs

        payload = {
            "batch_size": 5,
            "delay_between_batches": 0.0,
        }

        res = client.post("/api/admin/quiz/batch-ai-clean", json=payload)
        assert res.status_code == 200
        data = res.json()

        assert data["total_found"] == 2
        assert data["total_cleaned"] == 2
        assert data["remaining_unreviewed"] == 0

        # Verifica persistência no SQLite
        session.refresh(external_q1)
        session.refresh(external_q2)
        session.refresh(manual_q)
        session.refresh(already_reviewed_q)

        assert external_q1.ai_reviewed is True
        assert external_q1.options[0] == "Iron Maiden"
        assert external_q1.options[1] == "Killers"

        assert external_q2.ai_reviewed is True
        assert external_q2.options[0] == "Eagles"

        # As outras duas continuam intactas
        assert manual_q.ai_reviewed is False
        assert already_reviewed_q.ai_reviewed is True
