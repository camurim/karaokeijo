import pytest
from unittest.mock import AsyncMock, patch
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.main import app
from app.models.models import QuizQuestion


@pytest.fixture
def quiz_test_db():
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


def test_get_quiz_categories_endpoint(quiz_test_db):
    """Testa o endpoint GET /api/admin/quiz/categories retornando categorias OpenTDB."""
    client, _ = quiz_test_db
    res = client.get("/api/admin/quiz/categories")
    assert res.status_code == 200
    categories = res.json()
    assert isinstance(categories, list)
    assert len(categories) >= 20

    # Verifica categorias chave
    ids = [c["id"] for c in categories]
    assert "any" in ids
    assert "9" in ids  # General Knowledge
    assert "12" in ids  # Music
    assert "15" in ids  # Video Games

    music_cat = next(c for c in categories if c["id"] == "12")
    assert "Music" in music_cat["name_en"]
    assert "Música" in music_cat["name_pt"]


def test_translate_existing_quiz_questions_endpoint(quiz_test_db):
    """Testa o endpoint POST /api/admin/quiz/translate para traduzir questões existentes no SQLite."""
    client, session = quiz_test_db

    # Cria duas questões em inglês no banco
    q1 = QuizQuestion(
        question="Which rock band sang 'Bohemian Rhapsody'?",
        options=["Queen", "The Beatles", "Led Zeppelin", "The Who"],
        correct_option_index=0,
        difficulty="medium",
        category="Entertainment: Music",
        is_manual=False,
    )
    q2 = QuizQuestion(
        question="What was the debut single of Britney Spears in 1998?",
        options=["...Baby One More Time", "Toxic", "Oops!... I Did It Again", "Crazy"],
        correct_option_index=0,
        difficulty="easy",
        category="Entertainment: Music",
        is_manual=False,
    )
    session.add_all([q1, q2])
    session.commit()
    session.refresh(q1)
    session.refresh(q2)

    # Dispara tradução para Português (pt)
    res = client.post(
        "/api/admin/quiz/translate",
        json={
            "target_lang": "pt",
            "source_lang": "en",
            "batch_size": 2,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["translated_count"] == 2
    assert data["target_lang"] == "pt"

    # Verifica que o conteúdo foi traduzido e preservou as alternativas
    session.expire_all()
    updated_q1 = session.query(QuizQuestion).filter(QuizQuestion.id == q1.id).first()
    assert updated_q1 is not None
    # Verifica que o índice correto continuou apontando para a mesma opção (0)
    assert updated_q1.correct_option_index == 0
    assert len(updated_q1.options) == 4
    assert updated_q1.category == "Entretenimento: Música (Padrão)"


def test_fetch_external_questions_with_translation(quiz_test_db):
    """Testa o endpoint POST /api/admin/quiz/fetch-external com tradução e categoria temática."""
    client, session = quiz_test_db

    mock_opentdb_response = {
        "response_code": 0,
        "results": [
            {
                "category": "Entertainment: Video Games",
                "type": "multiple",
                "difficulty": "easy",
                "question": "What is the name of Mario&#039;s brother?",
                "correct_answer": "Luigi",
                "incorrect_answers": ["Wario", "Bowser", "Yoshi"],
            }
        ],
    }

    mock_response = AsyncMock()
    mock_response.status_code = 200
    mock_response.json = lambda: mock_opentdb_response

    with patch("httpx.AsyncClient.get", return_value=mock_response):
        res = client.post(
            "/api/admin/quiz/fetch-external",
            json={
                "amount": 1,
                "category": "15",  # Video Games
                "difficulty": "easy",
                "translate": True,
                "target_lang": "pt",
            },
        )
        assert res.status_code == 200
        data = res.json()
        assert data["imported_count"] == 1
        assert len(data["questions"]) == 1
        created = data["questions"][0]
        assert "Luigi" in created["options"]
        assert created["category"] == "Entretenimento: Videogames & Jogos"


def test_get_stored_quiz_categories_endpoint(quiz_test_db):
    """Testa o endpoint GET /api/admin/quiz/stored-categories com contagem agrupada."""
    client, session = quiz_test_db

    q1 = QuizQuestion(
        question="Pergunta de História 1",
        options=["A", "B", "C", "D"],
        correct_option_index=0,
        difficulty="easy",
        category="História",
        is_manual=True,
    )
    q2 = QuizQuestion(
        question="Pergunta de História 2",
        options=["A", "B", "C", "D"],
        correct_option_index=0,
        difficulty="medium",
        category="História",
        is_manual=True,
    )
    q3 = QuizQuestion(
        question="Pergunta de Cinema",
        options=["A", "B", "C", "D"],
        correct_option_index=0,
        difficulty="hard",
        category="Entretenimento: Filmes & Cinema",
        is_manual=False,
    )
    session.add_all([q1, q2, q3])
    session.commit()

    res = client.get("/api/admin/quiz/stored-categories")
    assert res.status_code == 200
    stored = res.json()
    assert isinstance(stored, list)
    assert len(stored) == 2

    hist_item = next((item for item in stored if item["category"] == "História"), None)
    assert hist_item is not None
    assert hist_item["count"] == 2

    film_item = next((item for item in stored if item["category"] == "Entretenimento: Filmes & Cinema"), None)
    assert film_item is not None
    assert film_item["count"] == 1


def test_list_quiz_questions_category_filter(quiz_test_db):
    """Testa filtro por categoria em português e mapeamento com categorias da OpenTDB."""
    client, session = quiz_test_db

    q1 = QuizQuestion(
        question="Qual é o maior planeta do sistema solar?",
        options=["Júpiter", "Saturno", "Marte", "Terra"],
        correct_option_index=0,
        difficulty="easy",
        category="Ciência & Natureza",
        is_manual=False,
    )
    q2 = QuizQuestion(
        question="Who was the first president of the United States?",
        options=["George Washington", "Thomas Jefferson", "John Adams", "Benjamin Franklin"],
        correct_option_index=0,
        difficulty="medium",
        category="History",
        is_manual=False,
    )
    session.add_all([q1, q2])
    session.commit()

    # Busca pela categoria exata em português
    res_pt = client.get("/api/admin/quiz?category=Ciência & Natureza")
    assert res_pt.status_code == 200
    assert len(res_pt.json()) == 1
    assert res_pt.json()[0]["category"] == "Ciência & Natureza"

    # Busca por 'História' deve encontrar 'History' graças ao mapeamento OpenTDB
    res_en = client.get("/api/admin/quiz?category=História")
    assert res_en.status_code == 200
    assert len(res_en.json()) == 1
    assert res_en.json()[0]["category"] == "History"
