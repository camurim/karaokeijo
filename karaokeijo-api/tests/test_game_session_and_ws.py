import pytest
import asyncio
from datetime import datetime
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
import app.api.websocket as websocket_module
from app.core.websocket_manager import ConnectionManager
from app.main import app
from app.models.models import (
    ChampionshipSubmode,
    GameMode,
    GameSession,
    GameState,
    MediaType,
    Participant,
    QueueItem,
    QueueStatus,
    QuizAnswer,
    QuizDifficulty,
    QuizQuestion,
    Score,
    SelectionMode,
    Track,
)
from app.schemas.schemas import (
    GameSessionCreate,
    GameSessionRead,
    QuizAnswerCreate,
    QuizQuestionCreate,
    QuizQuestionPublic,
)


@pytest.fixture(scope="module")
def test_setup():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    orig_ws_session = websocket_module.SessionLocal
    websocket_module.SessionLocal = TestingSessionLocal

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)

    yield {
        "engine": engine,
        "SessionLocal": TestingSessionLocal,
        "client": client,
    }

    app.dependency_overrides.clear()
    websocket_module.SessionLocal = orig_ws_session


def test_participant_scores_and_tokens(test_setup):
    SessionLocal = test_setup["SessionLocal"]
    db = SessionLocal()

    p = Participant(
        name="Cantor Teste",
        session_id="sess_cantor_999",
        score_music=85.5,
        score_quiz=20.0,
    )
    p.recalculate_total_score()
    db.add(p)
    db.commit()
    db.refresh(p)

    assert p.id is not None
    assert p.token is not None
    assert len(p.token) > 10
    assert p.score_music == 85.5
    assert p.score_quiz == 20.0
    assert p.total_score == 105.5
    assert p.is_active is True
    db.close()


def test_game_session_model_and_states(test_setup):
    SessionLocal = test_setup["SessionLocal"]
    db = SessionLocal()

    session = GameSession(
        is_active=True,
        game_mode=GameMode.CHAMPIONSHIP.value,
        championship_submode=ChampionshipSubmode.MUSIC_QUIZ.value,
        total_songs_limit=15,
        songs_played_count=3,
        selection_mode=SelectionMode.VOTING.value,
        state=GameState.SONG_SELECTION.value,
    )
    db.add(session)
    db.commit()
    db.refresh(session)

    assert session.id is not None
    assert session.game_mode == "championship"
    assert session.championship_submode == "music_quiz"
    assert session.total_songs_limit == 15
    assert session.songs_played_count == 3
    assert session.state == "song_selection"
    assert session.is_active is True
    db.close()


def test_quiz_question_and_answer_models(test_setup):
    SessionLocal = test_setup["SessionLocal"]
    db = SessionLocal()

    question = QuizQuestion(
        question="Qual o nome do vocalista da banda Queen?",
        options=["Freddie Mercury", "Brian May", "John Deacon", "Roger Taylor"],
        correct_option_index=0,
        difficulty=QuizDifficulty.EASY.value,
        category="Rock Clássico",
        is_manual=True,
    )
    db.add(question)

    participant = Participant(
        name="Trivia Master",
        session_id="trivia_master_001",
    )
    db.add(participant)

    session = GameSession(
        game_mode=GameMode.CHAMPIONSHIP.value,
        championship_submode=ChampionshipSubmode.MUSIC_QUIZ.value,
    )
    db.add(session)
    db.commit()

    db.refresh(question)
    db.refresh(participant)
    db.refresh(session)

    # Participant answers correctly with microsecond timestamp
    answer = QuizAnswer(
        session_id=session.id,
        question_id=question.id,
        participant_id=participant.id,
        selected_option_index=0,
        is_correct=True,
        response_time_ms=1240.5,
        points_awarded=100.0,
    )
    db.add(answer)
    db.commit()
    db.refresh(answer)

    assert answer.id is not None
    assert answer.is_correct is True
    assert answer.selected_option_index == 0
    assert answer.response_time_ms == 1240.5
    assert answer.points_awarded == 100.0
    assert answer.session.id == session.id
    assert answer.question.question == "Qual o nome do vocalista da banda Queen?"
    assert answer.participant.name == "Trivia Master"
    db.close()


def test_quiz_question_pydantic_validation():
    # Valid question
    valid_data = QuizQuestionCreate(
        question="Quem compôs a canção Águas de Março?",
        options=["Tom Jobim", "Vinicius de Moraes", "Chico Buarque", "Caetano Veloso"],
        correct_option_index=0,
        difficulty="medium",
        category="MPB",
    )
    assert len(valid_data.options) == 4
    assert valid_data.correct_option_index == 0

    # Public schema hides correct_option_index
    public = QuizQuestionPublic(
        id=1,
        question=valid_data.question,
        options=valid_data.options,
        difficulty=valid_data.difficulty,
        category=valid_data.category,
        time_limit_seconds=15,
    )
    assert not hasattr(public, "correct_option_index")
    assert public.question == valid_data.question

    # Invalid: less than 4 options raises ValueError
    with pytest.raises(Exception):
        QuizQuestionCreate(
            question="Pergunta Inválida",
            options=["A", "B"],
            correct_option_index=0,
        )

    # Invalid: index out of range
    with pytest.raises(Exception):
        QuizQuestionCreate(
            question="Pergunta Inválida",
            options=["A", "B", "C", "D"],
            correct_option_index=4,
        )


def test_game_session_pydantic_validation():
    # Championship defaults championship_submode to music_only if None
    session_data = GameSessionCreate(
        game_mode=GameMode.CHAMPIONSHIP,
        total_songs_limit=12,
    )
    assert session_data.championship_submode == ChampionshipSubmode.MUSIC_ONLY

    # Infinite mode forces championship_submode to None
    inf_session = GameSessionCreate(
        game_mode=GameMode.INFINITE,
        championship_submode=ChampionshipSubmode.MUSIC_QUIZ,
    )
    assert inf_session.championship_submode is None


def test_connection_manager_broadcast_events():
    async def _run():
        manager = ConnectionManager()

        # Mock WebSockets
        class MockWS:
            def __init__(self):
                self.messages = []
                self.closed = False

            async def accept(self):
                pass

            async def send_text(self, text: str):
                self.messages.append(text)

            async def close(self, code=1000, reason=None):
                self.closed = True

        player_ws = MockWS()
        mobile_ws = MockWS()

        # Connect player and mobile
        await manager.connect(player_ws, client_type="player")
        await manager.connect(
            mobile_ws,
            client_type="mobile",
            participant_id=42,
            participant_name="Mobile User",
            token="tok_user_42",
        )

        stats = manager.get_stats()
        assert stats["players_connected"] == 1
        assert stats["authenticated_mobiles"] == 1
        assert stats["total_connections"] == 2

        # 1. Test notify_state_change
        await manager.notify_state_change(
            current_state="song_selection",
            session_id=1,
            game_mode="championship",
            songs_played_count=2,
            total_songs_limit=10,
        )
        assert any("STATE_CHANGE" in msg for msg in player_ws.messages)
        assert any("STATE_CHANGE" in msg for msg in mobile_ws.messages)

        # 2. Test notify_track_started
        await manager.notify_track_started(
            track_data={"id": 5, "title": "Evidências", "artist": "Chitãozinho & Xororó"},
            singer={"id": 42, "name": "Mobile User"},
            queue_item_id=10,
        )
        assert any("TRACK_STARTED" in msg for msg in player_ws.messages)
        assert any("TRACK_STARTED" in msg for msg in mobile_ws.messages)

        # 3. Test notify_open_scoring
        await manager.notify_open_scoring(
            queue_item_id=10,
            track_title="Evidências",
            artist="Chitãozinho & Xororó",
            singer_id=42,
            singer_name="Mobile User",
            duration_seconds=30,
        )
        assert any("OPEN_SCORING" in msg for msg in mobile_ws.messages)

        # 4. Test notify_quiz_question
        await manager.notify_quiz_question(
            question_id=7,
            question="Qual o melhor queijo de Minas?",
            options=["Canastra", "Serro", "Minas Padrão", "Prato"],
            difficulty="easy",
            category="Cultura",
            time_limit_seconds=15,
        )
        assert any("QUIZ_QUESTION" in msg for msg in mobile_ws.messages)
        # Check that correct_option_index is NOT leaked
        last_mobile_msg = mobile_ws.messages[-1]
        assert "correct_option_index" not in last_mobile_msg

        # 5. Test notify_quiz_result
        await manager.notify_quiz_result(
            question_id=7,
            correct_option_index=0,
            correct_option_text="Canastra",
            fastest_participant={"id": 42, "name": "Mobile User", "time_ms": 1100},
            scores_update=[{"participant_id": 42, "score_quiz": 100.0, "total_score": 185.5}],
        )
        assert any("QUIZ_RESULT" in msg for msg in mobile_ws.messages)

        # 6. Test notify_game_over
        await manager.notify_game_over(
            session_id=1,
            champion={"id": 42, "name": "Mobile User", "score": 185.5},
            podium=[{"rank": 1, "name": "Mobile User", "score": 185.5}],
            total_songs_played=10,
        )
        assert any("GAME_OVER" in msg for msg in player_ws.messages)
        assert any("GAME_OVER" in msg for msg in mobile_ws.messages)

        # Disconnect
        manager.disconnect(player_ws)
        manager.disconnect(mobile_ws)
        assert manager.get_stats()["total_connections"] == 0

    asyncio.run(_run())


def test_ws_session_endpoint_authentication(test_setup):
    client = test_setup["client"]
    SessionLocal = test_setup["SessionLocal"]
    db = SessionLocal()

    p = Participant(
        name="Roberta Pop",
        session_id="sess_roberta_ws",
        token="tok_roberta_secret",
        is_active=True,
    )
    db.add(p)
    db.commit()
    db.refresh(p)
    db.close()

    # 1. Connect central Player
    with client.websocket_connect("/ws/session?token=PLAYER") as ws_player:
        data = ws_player.receive_json()
        assert data["event"] == "INITIAL_STATE"
        assert data["data"]["client_type"] == "player"

        # Ping-Pong
        ws_player.send_json({"type": "PING"})
        pong = ws_player.receive_json()
        assert pong.get("type") == "PONG"

    # 2. Connect authenticated Mobile participant
    with client.websocket_connect("/ws/session?token=tok_roberta_secret") as ws_mobile:
        data = ws_mobile.receive_json()
        assert data["event"] == "INITIAL_STATE"
        assert data["data"]["client_type"] == "mobile"
        assert data["data"]["participant"]["name"] == "Roberta Pop"
        assert data["data"]["participant"]["id"] == p.id

    # 3. Connect with invalid token is rejected with WS 1008
    with pytest.raises(Exception):
        with client.websocket_connect("/ws/session?token=INVALID_TOKEN_123"):
            pass


def test_admin_game_session_and_quiz_crud(test_setup):
    """Verifica os endpoints administrativos de controle de sessão e CRUD de Quiz."""
    client = test_setup["client"]

    # 1. Configurar Sessão para Campeonato via POST /api/admin/game-session
    conf_payload = {
        "game_mode": "championship",
        "championship_submode": "music_quiz",
        "total_songs_limit": 8,
        "selection_mode": "voting",
    }
    resp = client.post("/api/admin/game-session?reset_scores=true", json=conf_payload)
    assert resp.status_code == 200
    sess_data = resp.json()
    assert sess_data["game_mode"] == "championship"
    assert sess_data["championship_submode"] == "music_quiz"
    assert sess_data["total_songs_limit"] == 8
    assert sess_data["selection_mode"] == "voting"

    # Consultar sessão via GET /api/admin/game-session
    get_sess = client.get("/api/admin/game-session")
    assert get_sess.status_code == 200
    assert get_sess.json()["id"] == sess_data["id"]

    # 2. Criar Pergunta Manual via POST /api/admin/quiz
    quiz_payload = {
        "question": "Qual instrumento icônico Jimi Hendrix costumava incendiar no palco?",
        "options": ["Guitarra Fender Stratocaster", "Baixo Rickenbacker", "Bateria Ludwig", "Teclado Moog"],
        "correct_option_index": 0,
        "difficulty": "medium",
        "category": "Rock Internacional",
    }
    create_resp = client.post("/api/admin/quiz", json=quiz_payload)
    assert create_resp.status_code == 201
    created_q = create_resp.json()
    assert created_q["id"] is not None
    assert created_q["is_manual"] is True
    assert created_q["options"][0] == "Guitarra Fender Stratocaster"

    q_id = created_q["id"]

    # 3. Listar Perguntas com Filtros via GET /api/admin/quiz
    list_resp = client.get(f"/api/admin/quiz?q=Hendrix&category=Rock")
    assert list_resp.status_code == 200
    found_items = list_resp.json()
    assert len(found_items) >= 1
    assert any(item["id"] == q_id for item in found_items)

    # 4. Atualizar Pergunta via PUT /api/admin/quiz/{id}
    update_payload = {
        "question": "Qual instrumento de cordas Jimi Hendrix incendiava?",
        "difficulty": "hard",
    }
    put_resp = client.put(f"/api/admin/quiz/{q_id}", json=update_payload)
    assert put_resp.status_code == 200
    updated_q = put_resp.json()
    assert updated_q["question"] == "Qual instrumento de cordas Jimi Hendrix incendiava?"
    assert updated_q["difficulty"] == "hard"

    # 5. Carga em Lote (Importar da API com fallback local) via POST /api/admin/quiz/fetch-external
    fetch_resp = client.post("/api/admin/quiz/fetch-external", json={"amount": 5})
    assert fetch_resp.status_code == 200
    batch_data = fetch_resp.json()
    assert "imported_count" in batch_data
    assert "source" in batch_data

    # 6. Deletar Pergunta via DELETE /api/admin/quiz/{id}
    del_resp = client.delete(f"/api/admin/quiz/{q_id}")
    assert del_resp.status_code == 200

    # Confirma que foi excluída
    get_deleted = client.get(f"/api/admin/quiz/{q_id}")
    assert get_deleted.status_code == 404

