import pytest
from unittest.mock import patch, AsyncMock
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
import app.api.websocket as websocket_module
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


@pytest.fixture(scope="module")
def game_test_setup():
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


def test_admin_quiz_crud(game_test_setup):
    client = game_test_setup["client"]

    # 1. Create Question
    create_payload = {
        "question": "Qual é a banda de Freddie Mercury?",
        "options": ["Queen", "Kiss", "U2", "The Police"],
        "correct_option_index": 0,
        "difficulty": "easy",
        "category": "Rock",
    }
    resp = client.post("/api/admin/quiz", json=create_payload)
    assert resp.status_code == 201
    created = resp.json()
    assert created["id"] is not None
    assert created["question"] == create_payload["question"]
    assert created["is_manual"] is True
    question_id = created["id"]

    # 2. Get by ID
    resp = client.get(f"/api/admin/quiz/{question_id}")
    assert resp.status_code == 200
    assert resp.json()["question"] == create_payload["question"]

    # 3. Update Question
    update_payload = {
        "category": "Rock Clássico",
        "difficulty": "medium",
    }
    resp = client.put(f"/api/admin/quiz/{question_id}", json=update_payload)
    assert resp.status_code == 200
    updated = resp.json()
    assert updated["category"] == "Rock Clássico"
    assert updated["difficulty"] == "medium"

    # 4. List Questions
    resp = client.get("/api/admin/quiz?category=Rock")
    assert resp.status_code == 200
    items = resp.json()
    assert len(items) >= 1
    assert any(q["id"] == question_id for q in items)

    # 5. Delete Question
    del_resp = client.delete(f"/api/admin/quiz/{question_id}")
    assert del_resp.status_code == 200

    get_del = client.get(f"/api/admin/quiz/{question_id}")
    assert get_del.status_code == 404


def test_admin_fetch_external_quiz(game_test_setup):
    client = game_test_setup["client"]

    # Consume external/curated quiz API
    resp = client.post("/api/admin/quiz/fetch-external?amount=5")
    assert resp.status_code == 200
    data = resp.json()
    assert data["imported_count"] > 0
    assert data["source"] in ("open_trivia_db", "fallback_curated")
    assert len(data["questions"]) > 0

    first_q = data["questions"][0]
    assert len(first_q["options"]) == 4
    assert 0 <= first_q["correct_option_index"] <= 3
    assert first_q["is_manual"] is False


def test_championship_music_only_flow(game_test_setup):
    client = game_test_setup["client"]
    SessionLocal = game_test_setup["SessionLocal"]
    db = SessionLocal()

    # Create participants
    p1 = Participant(name="Cantor Um", session_id="sess_c1", token="tok_c1")
    p2 = Participant(name="Cantor Dois", session_id="sess_c2", token="tok_c2")
    t1 = Track(title="Música 1", artist="Artista 1", media_type=MediaType.LOCAL_AUDIO.value, media_path_or_url="t1.mp3")
    t2 = Track(title="Música 2", artist="Artista 2", media_type=MediaType.LOCAL_AUDIO.value, media_path_or_url="t2.mp3")
    db.add_all([p1, p2, t1, t2])
    db.commit()
    db.refresh(p1)
    db.refresh(p2)
    db.refresh(t1)
    db.refresh(t2)

    # Add songs to queues
    q1 = QueueItem(participant_id=p1.id, track_id=t1.id, status=QueueStatus.PLAYING.value)
    q2 = QueueItem(participant_id=p2.id, track_id=t2.id, status=QueueStatus.PENDING.value)
    db.add_all([q1, q2])
    db.commit()
    db.refresh(q1)

    # Configure Championship with 2 songs limit, submode 'music_only'
    setup_payload = {
        "game_mode": "championship",
        "championship_submode": "music_only",
        "total_songs_limit": 2,
        "selection_mode": "random",
    }
    resp = client.post("/api/player/session?reset_scores=true", json=setup_payload)
    assert resp.status_code == 200
    session_data = resp.json()
    assert session_data["game_mode"] == "championship"
    assert session_data["championship_submode"] == "music_only"
    assert session_data["total_songs_limit"] == 2
    assert session_data["songs_played_count"] == 0

    # Song 1 finishes -> Player calls track-finished
    fin_resp = client.post("/player/track-finished")
    assert fin_resp.status_code == 200
    assert fin_resp.json()["status"] == "scoring_song"

    # Evaluator p2 sends score 90 for p1
    score_resp = client.post(
        "/api/mobile/score",
        headers={"X-Participant-Token": "tok_c2"},
        json={"score_value": 90.0, "queue_item_id": q1.id},
    )
    assert score_resp.status_code == 200

    # Close scoring for Song 1
    close_resp = client.post("/api/player/close-scoring")
    assert close_resp.status_code == 200
    assert close_resp.json()["status"] == "song_selection"
    assert close_resp.json()["songs_played_count"] == 1
    assert close_resp.json()["round_music_score"] == 90.0

    # Start Song 2
    next_resp = client.post("/api/player/next-track")
    assert next_resp.status_code == 200

    # Song 2 finishes -> Player calls track-finished
    fin2_resp = client.post("/player/track-finished")
    assert fin2_resp.status_code == 200

    # Evaluator p1 sends score 95 for p2
    client.post(
        "/api/mobile/score",
        headers={"X-Participant-Token": "tok_c1"},
        json={"score_value": 95.0, "queue_item_id": q2.id},
    )

    # Close scoring for Song 2 -> songs_played_count reaches 2 -> GAME OVER!
    close2_resp = client.post("/api/player/close-scoring")
    assert close2_resp.status_code == 200
    game_over_data = close2_resp.json()
    assert game_over_data["status"] == "game_over"
    assert "Campeonato encerrado" in game_over_data["message"]
    assert game_over_data["champion"]["name"] == "Cantor Dois"  # 95 > 90
    assert game_over_data["songs_played_count"] == 2
    db.close()


def test_championship_music_plus_quiz_flow(game_test_setup):
    client = game_test_setup["client"]
    SessionLocal = game_test_setup["SessionLocal"]
    db = SessionLocal()

    # Create participants
    p_singer = Participant(name="Cantor Quiz", session_id="sess_cq", token="tok_singer_quiz")
    p_guesser1 = Participant(name="Adivinho Rápido", session_id="sess_g1", token="tok_fast_guesser")
    p_guesser2 = Participant(name="Adivinho Lento", session_id="sess_g2", token="tok_slow_guesser")

    t_quiz = Track(title="Música Quiz", artist="Banda Quiz", media_type=MediaType.LOCAL_AUDIO.value, media_path_or_url="tq.mp3")
    db.add_all([p_singer, p_guesser1, p_guesser2, t_quiz])
    db.commit()
    db.refresh(p_singer)
    db.refresh(p_guesser1)
    db.refresh(p_guesser2)
    db.refresh(t_quiz)

    # Insert a guaranteed quiz question
    q_trivia = QuizQuestion(
        question="Qual o instrumento de cordas de Tom Jobim?",
        options=["Piano", "Bateria", "Saxofone", "Trompete"],
        correct_option_index=0,
        difficulty="easy",
        category="MPB",
        is_manual=True,
    )
    db.add(q_trivia)

    item = QueueItem(participant_id=p_singer.id, track_id=t_quiz.id, status=QueueStatus.PLAYING.value)
    db.add(item)
    db.commit()
    db.refresh(q_trivia)
    db.refresh(item)

    # Setup Championship with 'music_quiz' submode
    setup_payload = {
        "game_mode": "championship",
        "championship_submode": "music_quiz",
        "total_songs_limit": 5,
        "selection_mode": "random",
    }
    client.post("/api/player/session?reset_scores=true", json=setup_payload)

    # Track finishes
    client.post("/player/track-finished")

    # Score given
    client.post(
        "/api/mobile/score",
        headers={"X-Participant-Token": "tok_fast_guesser"},
        json={"score_value": 80.0, "queue_item_id": item.id},
    )

    # Close scoring -> Since submode is 'music_quiz', transitions to QUIZ state!
    close_resp = client.post("/api/player/close-scoring")
    assert close_resp.status_code == 200
    quiz_init_data = close_resp.json()
    assert quiz_init_data["status"] == "quiz"
    question_id = quiz_init_data["question_id"]
    assert question_id is not None

    # Mobile participant 1 queries public current-quiz (correct_option_index is hidden)
    pub_q_resp = client.get("/api/mobile/current-quiz", headers={"X-Participant-Token": "tok_fast_guesser"})
    assert pub_q_resp.status_code == 200
    pub_q = pub_q_resp.json()
    assert "options" in pub_q
    assert "correct_option_index" not in pub_q

    chosen_question = db.query(QuizQuestion).filter(QuizQuestion.id == question_id).first()
    correct_idx = chosen_question.correct_option_index

    # Participant 1 submits correct answer first -> WINS 25 POINTS!
    ans1_resp = client.post(
        "/quiz/answer",
        headers={"X-Participant-Token": "tok_fast_guesser"},
        json={"question_id": question_id, "selected_option_index": correct_idx, "response_time_ms": 850.0},
    )
    assert ans1_resp.status_code == 200
    res1 = ans1_resp.json()
    assert res1["status"] == "winner"
    assert res1["points_awarded"] == 25.0
    assert res1["is_correct"] is True

    # Participant 2 submits correct answer second -> LATE! 0 points awarded
    ans2_resp = client.post(
        "/quiz/answer",
        headers={"X-Participant-Token": "tok_slow_guesser"},
        json={"question_id": question_id, "selected_option_index": correct_idx, "response_time_ms": 1900.0},
    )
    assert ans2_resp.status_code == 200
    res2 = ans2_resp.json()
    assert res2["status"] == "late"
    assert res2["points_awarded"] == 0.0

    # Advance after quiz
    q_fin = client.post("/api/player/quiz-finished")
    assert q_fin.status_code == 200
    assert q_fin.json()["status"] == "song_selection"

    # Check updated scores in DB
    db.refresh(p_guesser1)
    assert p_guesser1.score_quiz == 25.0
    assert p_guesser1.bonus_consensus == 2.0  # +2 consensus bonus from earlier score of 80.0
    assert p_guesser1.total_score == 27.0  # 25 quiz + 2 consensus bonus

    db.refresh(p_guesser2)
    assert p_guesser2.score_quiz == 0.0

    db.close()


def test_calculate_median_unit_logic():
    """Valida o cálculo estatístico da mediana e neutralização de distorções."""
    from app.services.game_service import calculate_median

    # Vazio
    assert calculate_median([]) == 0.0

    # Quantidade ímpar: valor central
    assert calculate_median([85.0]) == 85.0
    # Má-fé (0) e favoritismo (100) neutralizados com 3 votos:
    assert calculate_median([0.0, 85.0, 100.0]) == 85.0
    assert calculate_median([100.0, 0.0, 92.5]) == 92.5
    assert calculate_median([50.0, 80.0, 90.0, 10.0, 95.0]) == 80.0

    # Quantidade par: média simples dos dois valores centrais
    assert calculate_median([70.0, 80.0]) == 75.0
    # Quatro votos com outliers (0 proposital e 100 inflado):
    assert calculate_median([0.0, 70.0, 80.0, 100.0]) == 75.0
    assert calculate_median([60.0, 80.0, 90.0, 100.0]) == 85.0


def test_median_scoring_and_consensus_bonus_with_ties(game_test_setup):
    """
    Testa o fluxo completo da Estratégia de Pontuação Justa:
    1. Quatro jurados: A dá 0 (má-fé), B dá 70, C dá 80, D dá 100 (favoritismo).
    2. Quantidade par (4) -> Mediana é (70 + 80) / 2 = 75.0.
    3. Cantor recebe 75.0 em score_music.
    4. Bônus de consenso (+2):
       - Diferenças: A=|0-75|=75, B=|70-75|=5, C=|80-75|=5, D=|100-75|=25.
       - Menor diferença é 5.0 -> Empate entre B e C!
       - Ambos B e C recebem +2.0 no total_score e bonus_consensus.
       - A e D recebem 0 de bônus.
    """
    client = game_test_setup["client"]
    SessionLocal = game_test_setup["SessionLocal"]
    db = SessionLocal()

    singer = Participant(name="Cantor Justo", session_id="sess_cj", token="tok_singer_fair")
    juror_a = Participant(name="Jurado Troll (0)", session_id="sess_ja", token="tok_ja")
    juror_b = Participant(name="Jurado Sensato (70)", session_id="sess_jb", token="tok_jb")
    juror_c = Participant(name="Jurado Sensato (80)", session_id="sess_jc", token="tok_jc")
    juror_d = Participant(name="Jurado Amigo (100)", session_id="sess_jd", token="tok_jd")

    track = Track(title="Música Justa", artist="Artista Fair", media_type=MediaType.LOCAL_AUDIO.value, media_path_or_url="fair.mp3")
    db.add_all([singer, juror_a, juror_b, juror_c, juror_d, track])
    db.commit()

    for p in [singer, juror_a, juror_b, juror_c, juror_d]:
        db.refresh(p)
    db.refresh(track)

    item = QueueItem(participant_id=singer.id, track_id=track.id, status=QueueStatus.PLAYING.value)
    db.add(item)
    db.commit()
    db.refresh(item)

    # Configura sessão modo infinito com seleção aleatória
    client.post("/api/player/session?reset_scores=true", json={"game_mode": "infinite", "selection_mode": "random"})

    # Player finaliza música via rota de atalho POST /player/track-finished
    tf_resp = client.post("/player/track-finished")
    assert tf_resp.status_code == 200
    assert tf_resp.json()["status"] == "scoring_song"

    # Jurados submetem notas via rota POST /mobile/score
    resp_a = client.post("/mobile/score", headers={"X-Participant-Token": "tok_ja"}, json={"score_value": 0.0, "queue_item_id": item.id})
    assert resp_a.status_code == 200

    resp_b = client.post("/mobile/score", headers={"X-Participant-Token": "tok_jb"}, json={"score_value": 70.0, "queue_item_id": item.id})
    assert resp_b.status_code == 200

    resp_c = client.post("/mobile/score", headers={"X-Participant-Token": "tok_jc"}, json={"score_value": 80.0, "queue_item_id": item.id})
    assert resp_c.status_code == 200

    resp_d = client.post("/mobile/score", headers={"X-Participant-Token": "tok_jd"}, json={"score_value": 100.0, "queue_item_id": item.id})
    assert resp_d.status_code == 200

    # Fecha pontuação
    close_resp = client.post("/api/player/close-scoring")
    assert close_resp.status_code == 200
    close_data = close_resp.json()

    # Validação da Mediana calculada
    assert close_data["median_score"] == 75.0
    assert close_data["round_music_score"] == 75.0
    assert close_data["total_evaluations"] == 4

    # Validação dos Vencedores do Bônus de Consenso
    bonus_winners = close_data["consensus_bonus_winners"]
    assert len(bonus_winners) == 2
    winner_ids = {w["participant_id"] for w in bonus_winners}
    assert juror_b.id in winner_ids
    assert juror_c.id in winner_ids

    # Validação nos registros do banco de dados
    db.refresh(singer)
    assert singer.score_music == 75.0
    assert singer.total_score == 75.0

    db.refresh(juror_a)
    assert juror_a.bonus_consensus == 0.0
    assert juror_a.total_score == 0.0

    db.refresh(juror_b)
    assert juror_b.bonus_consensus == 2.0
    assert juror_b.total_score == 2.0

    db.refresh(juror_c)
    assert juror_c.bonus_consensus == 2.0
    assert juror_c.total_score == 2.0

    db.refresh(juror_d)
    assert juror_d.bonus_consensus == 0.0
    assert juror_d.total_score == 0.0

    db.close()


def test_anti_concurrency_quiz_answers(game_test_setup):
    """
    Testa a trava anti-concorrência (_quiz_lock) do quiz:
    Simula duas chamadas quase simultâneas para responder corretamente.
    Apenas uma pode receber 'winner' e 25 pontos, a outra deve receber 'late' e 0 pontos.
    """
    import asyncio
    from app.services.game_service import submit_quiz_answer

    SessionLocal = game_test_setup["SessionLocal"]
    db = SessionLocal()

    p1 = Participant(name="Rival 1", session_id="sess_r1", token="tok_r1")
    p2 = Participant(name="Rival 2", session_id="sess_r2", token="tok_r2")
    q = QuizQuestion(
        question="Qual o instrumento símbolo do Jazz?",
        options=["Saxofone", "Flauta", "Triângulo", "Berimbau"],
        correct_option_index=0,
        difficulty="easy",
        category="Jazz",
        is_manual=True,
    )
    db.add_all([p1, p2, q])
    db.commit()
    db.refresh(p1)
    db.refresh(p2)
    db.refresh(q)

    session = GameSession(id=1, game_mode="championship", championship_submode="music_quiz", state="quiz", current_question_id=q.id)
    db.merge(session)
    db.commit()

    async def _run_concurrent_answers():
        db1 = SessionLocal()
        db2 = SessionLocal()
        try:
            task1 = submit_quiz_answer(
                db=db1,
                participant_id=p1.id,
                question_id=q.id,
                selected_option_index=0,
                response_time_ms=500.0,
            )
            task2 = submit_quiz_answer(
                db=db2,
                participant_id=p2.id,
                question_id=q.id,
                selected_option_index=0,
                response_time_ms=510.0,
            )
            results = await asyncio.gather(task1, task2)
            return results
        finally:
            db1.close()
            db2.close()

    results = asyncio.run(_run_concurrent_answers())

    statuses = [r["status"] for r in results]
    assert "winner" in statuses
    assert "late" in statuses

    winner_result = next(r for r in results if r["status"] == "winner")
    late_result = next(r for r in results if r["status"] == "late")

    assert winner_result["points_awarded"] == 25.0
    assert late_result["points_awarded"] == 0.0

    db.close()
