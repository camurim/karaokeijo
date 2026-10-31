import asyncio
import html
import logging
import random
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import httpx
from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.core.websocket_manager import ws_manager
from app.models.models import (
    ChampionshipSubmode,
    GameMode,
    GameSession,
    GameState,
    Participant,
    QueueItem,
    QueueStatus,
    QuizAnswer,
    QuizDifficulty,
    QuizQuestion,
    Score,
    SelectionMode,
)
from app.services.player_service import (
    calculate_leaderboard,
    finish_current_playing_track,
    format_queue_item_payload,
)
from app.services.translation_service import (
    OPENTDB_CATEGORIES,
    get_category_friendly_name,
    translate_quiz_item,
    translate_stored_questions,
)

logger = logging.getLogger("karaokeijo.game_service")

# Trava de sincronização para garantir que apenas 1 participante seja premiado como primeiro a acertar o quiz
_quiz_lock = asyncio.Lock()


# =============================================================================
# Curated Fallback Music Trivia Dataset (Para garantir funcionamento offline/imediato)
# =============================================================================
CURATED_MUSIC_QUIZ_DATA = [
    {
        "question": "Qual cantora brasileira lançou o aclamado álbum 'Elis & Tom' em 1974?",
        "options": ["Elis Regina", "Gal Costa", "Maria Bethânia", "Rita Lee"],
        "correct_option_index": 0,
        "difficulty": "medium",
        "category": "MPB",
    },
    {
        "question": "Qual dupla sertaneja imortalizou o hino 'Evidências'?",
        "options": ["Chitãozinho & Xororó", "Leandro & Leonardo", "Zezé Di Camargo & Luciano", "Milionário & José Rico"],
        "correct_option_index": 0,
        "difficulty": "easy",
        "category": "Sertanejo",
    },
    {
        "question": "Quem é o vocalista principal e líder histórico da banda britânica Queen?",
        "options": ["Freddie Mercury", "Brian May", "Roger Taylor", "John Deacon"],
        "correct_option_index": 0,
        "difficulty": "easy",
        "category": "Rock Internacional",
    },
    {
        "question": "Em que década o movimento da Bossa Nova teve início no Brasil?",
        "options": ["Anos 50", "Anos 40", "Anos 60", "Anos 70"],
        "correct_option_index": 0,
        "difficulty": "medium",
        "category": "Bossa Nova",
    },
    {
        "question": "Qual álbum de Michael Jackson de 1982 tornou-se o mais vendido da história da música?",
        "options": ["Thriller", "Bad", "Off the Wall", "Dangerous"],
        "correct_option_index": 0,
        "difficulty": "easy",
        "category": "Pop Internacional",
    },
    {
        "question": "Qual cantor e compositor pernambucano é reverenciado como o 'Rei do Baião'?",
        "options": ["Luiz Gonzaga", "Dominguinhos", "Jackson do Pandeiro", "Alceu Valença"],
        "correct_option_index": 0,
        "difficulty": "easy",
        "category": "Música Brasileira",
    },
    {
        "question": "Qual banda de rock nacional compôs a clássica 'Tempo Perdido'?",
        "options": ["Legião Urbana", "Titãs", "Barão Vermelho", "Paralamas do Sucesso"],
        "correct_option_index": 0,
        "difficulty": "easy",
        "category": "Rock Nacional",
    },
    {
        "question": "Qual banda inglesa gravou o álbum 'Abbey Road' em 1969?",
        "options": ["The Beatles", "The Rolling Stones", "Pink Floyd", "Led Zeppelin"],
        "correct_option_index": 0,
        "difficulty": "easy",
        "category": "Rock Clássico",
    },
    {
        "question": "Qual grupo de pagode dos anos 90 fez estrondoso sucesso com 'Cheia de Manias'?",
        "options": ["Raça Negra", "Só Pra Contrariar", "Exaltasamba", "Molejo"],
        "correct_option_index": 0,
        "difficulty": "easy",
        "category": "Pagode",
    },
    {
        "question": "Quem é a Rainha do Rock brasileiro, compositora de 'Mania de Você' e 'Ovelha Negra'?",
        "options": ["Rita Lee", "Cássia Eller", "Pitty", "Baby do Brasil"],
        "correct_option_index": 0,
        "difficulty": "easy",
        "category": "Rock Nacional",
    },
    {
        "question": "Qual instrumento de fole é a espinha dorsal tradicional do Forró pé-de-serra?",
        "options": ["Sanfona", "Bandolim", "Cavaquinho", "Violão de 7 cordas"],
        "correct_option_index": 0,
        "difficulty": "easy",
        "category": "Música Regional",
    },
    {
        "question": "Qual cantora britânica de voz marcante lançou o antológico álbum 'Back to Black'?",
        "options": ["Amy Winehouse", "Adele", "Duffy", "Joss Stone"],
        "correct_option_index": 0,
        "difficulty": "medium",
        "category": "Soul / Pop",
    },
]


# =============================================================================
# Gerenciamento de Sessão de Jogo
# =============================================================================
def get_or_create_game_session(db: Session) -> GameSession:
    """Retorna a sessão de jogo ativa ou cria uma padrão."""
    session = db.query(GameSession).filter(GameSession.is_active == True).first()
    if not session:
        session = GameSession(
            is_active=True,
            game_mode=GameMode.INFINITE.value,
            championship_submode=None,
            total_songs_limit=10,
            songs_played_count=0,
            selection_mode=SelectionMode.RANDOM.value,
            state=GameState.IDLE.value,
        )
        db.add(session)
        db.commit()
        db.refresh(session)
    return session


async def configure_game_session(
    db: Session,
    game_mode: str,
    championship_submode: Optional[str] = None,
    total_songs_limit: int = 10,
    selection_mode: str = SelectionMode.RANDOM.value,
    reset_scores: bool = False,
) -> GameSession:
    """
    Configura ou reinicia a sessão de jogo (Infinito ou Campeonato).
    Opcionalmente zera as pontuações dos participantes para um novo campeonato.
    """
    session = get_or_create_game_session(db)
    previous_state = session.state

    session.game_mode = game_mode
    if game_mode == GameMode.CHAMPIONSHIP.value:
        session.championship_submode = championship_submode or ChampionshipSubmode.MUSIC_ONLY.value
        session.total_songs_limit = max(1, total_songs_limit)
    else:
        session.championship_submode = None

    session.selection_mode = selection_mode
    session.songs_played_count = 0
    session.state = GameState.IDLE.value
    session.current_track_id = None
    session.current_queue_item_id = None
    session.current_question_id = None

    if reset_scores:
        db.query(Participant).update(
            {
                Participant.score_music: 0.0,
                Participant.score_quiz: 0.0,
                Participant.bonus_consensus: 0.0,
                Participant.total_score: 0.0,
            }
        )

    db.commit()
    db.refresh(session)

    # Notifica via WebSocket
    await ws_manager.notify_state_change(
        current_state=session.state,
        session_id=session.id,
        game_mode=session.game_mode,
        songs_played_count=session.songs_played_count,
        total_songs_limit=session.total_songs_limit,
        previous_state=previous_state,
        details={
            "championship_submode": session.championship_submode,
            "selection_mode": session.selection_mode,
        },
    )
    leaderboard = calculate_leaderboard(db)
    await ws_manager.broadcast("LEADERBOARD_UPDATED", {"leaderboard": leaderboard})

    return session


# =============================================================================
# 1. Fim da Música (POST /player/track-finished)
# =============================================================================
async def handle_track_finished(
    db: Session,
    queue_item_id: Optional[int] = None,
) -> Dict[str, Any]:
    """
    O Player notifica o fim da execução da música.
    - O estado transiciona para 'scoring_song'.
    - Ativa formulário de notas (0 a 100) no celular dos participantes ('OPEN_SCORING').
    """
    session = get_or_create_game_session(db)

    # Encontra o QueueItem que estava tocando ou especificado
    if queue_item_id:
        target_item = (
            db.query(QueueItem)
            .options(joinedload(QueueItem.participant), joinedload(QueueItem.track))
            .filter(QueueItem.id == queue_item_id)
            .first()
        )
    else:
        target_item = (
            db.query(QueueItem)
            .options(joinedload(QueueItem.participant), joinedload(QueueItem.track))
            .filter(QueueItem.status == QueueStatus.PLAYING.value)
            .first()
        )
        if not target_item:
            # Fallback para o último finalizado ou recente
            target_item = (
                db.query(QueueItem)
                .options(joinedload(QueueItem.participant), joinedload(QueueItem.track))
                .order_by(QueueItem.id.desc())
                .first()
            )

    if not target_item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Nenhuma música em execução para ser finalizada.",
        )

    # Marca o item como FINISHED
    target_item.status = QueueStatus.FINISHED.value
    session.state = GameState.SCORING_SONG.value
    session.current_queue_item_id = target_item.id
    session.current_track_id = target_item.track_id
    db.commit()
    db.refresh(session)
    db.refresh(target_item)

    payload_track = format_queue_item_payload(target_item)

    # 1. Emite mudança de estado para 'scoring_song'
    await ws_manager.notify_state_change(
        current_state=GameState.SCORING_SONG.value,
        session_id=session.id,
        game_mode=session.game_mode,
        songs_played_count=session.songs_played_count,
        total_songs_limit=session.total_songs_limit,
        previous_state=GameState.PLAYING.value,
        details={
            "finished_queue_item_id": target_item.id,
            "track_title": target_item.track.title,
            "singer_name": target_item.participant.name,
        },
    )

    # 2. Emite evento específico OPEN_SCORING para ativar o formulário de notas no celular
    await ws_manager.notify_open_scoring(
        queue_item_id=target_item.id,
        track_title=target_item.track.title,
        artist=target_item.track.artist,
        singer_id=target_item.participant.id,
        singer_name=target_item.participant.name,
        track_id=target_item.track.id,
        duration_seconds=30,
    )

    return {
        "status": "scoring_song",
        "message": f"Música finalizada. Avaliações abertas para {target_item.participant.name}.",
        "queue_item": payload_track,
        "scoring_duration_seconds": 30,
    }


# =============================================================================
# 2. Consolidação de Notas e Transição da Rodada (POST /api/player/close-scoring)
# =============================================================================
def calculate_median(scores: List[float]) -> float:
    """
    Cálculo estatístico da Nota da Música:
    - Neutraliza votos de má-fé (0 proposital) ou favoritismo (100 inflado) usando a MEDIANA.
    - Se a quantidade de notas for ímpar: valor central.
    - Se a quantidade de notas for par: média simples dos dois valores centrais.
    """
    if not scores:
        return 0.0
    s = sorted(scores)
    n = len(s)
    mid = n // 2
    if n % 2 == 1:
        return round(float(s[mid]), 1)
    else:
        return round(float(s[mid - 1] + s[mid]) / 2.0, 1)


async def close_scoring_and_advance(db: Session) -> Dict[str, Any]:
    """
    Consolida as notas enviadas pelos colegas para a apresentação encerrada:
    - Calcula a MEDIANA das avaliações (0 a 100), neutralizando notas de má-fé e favoritismo.
    - Se a quantidade de notas for par, a nota oficial é a média simples dos dois valores centrais.
    - Credita a nota mediana ao score_music do participante que cantou.
    - Mecânica de Bônus de Consenso (Fair Play):
      * Jurado(s) com menor diferença absoluta |nota - mediana| recebem +2 pontos (bonus_consensus e total_score).
    - Emite evento 'SCORE_RESULT' via WebSocket com detalhes da apuração.
    - Incrementa o contador de músicas tocadas (`songs_played_count += 1`).
    - Avalia transição:
      * Se Campeonato e atingiu total_songs_limit -> 'game_over' (declara campeão).
      * Se Campeonato e submodo 'music_quiz' -> 'quiz' (sorteia e dispara pergunta).
      * Se submodo 'music_only' ou modo 'infinite' -> 'song_selection'.
    """
    session = get_or_create_game_session(db)
    queue_item_id = session.current_queue_item_id

    target_item = None
    if queue_item_id:
        target_item = (
            db.query(QueueItem)
            .options(joinedload(QueueItem.participant), joinedload(QueueItem.track))
            .filter(QueueItem.id == queue_item_id)
            .first()
        )

    # 1. Coleta de votos e cálculo estatístico da Mediana
    round_music_score = 0.0
    total_evaluations = 0
    raw_scores: List[float] = []
    consensus_winners: List[Dict[str, Any]] = []
    singer = None

    if target_item:
        singer = target_item.participant
        scores = db.query(Score).filter(Score.queue_item_id == target_item.id).all()
        if scores:
            total_evaluations = len(scores)
            raw_scores = [float(s.score_value) for s in scores]
            round_music_score = calculate_median(raw_scores)

            # Avalia Bônus de Consenso (+2 pontos para quem mais se aproximou da Mediana)
            diffs = [(s, abs(float(s.score_value) - round_music_score)) for s in scores]
            min_diff = min(d[1] for d in diffs)
            closest_evaluations = [d[0] for d in diffs if d[1] == min_diff]

            for s in closest_evaluations:
                evaluator = db.query(Participant).filter(Participant.id == s.participant_id).first()
                if evaluator:
                    evaluator.bonus_consensus = round(
                        float(getattr(evaluator, "bonus_consensus", 0.0) or 0.0) + 2.0, 1
                    )
                    evaluator.recalculate_total_score()
                    consensus_winners.append(
                        {
                            "participant_id": evaluator.id,
                            "name": evaluator.name,
                            "submitted_score": float(s.score_value),
                            "diff_from_median": round(min_diff, 1),
                            "bonus_awarded": 2.0,
                        }
                    )

        # Esta pontuação calculada é somada ao score_music do participante que cantou
        singer.score_music = round(float(singer.score_music or 0.0) + round_music_score, 1)
        singer.recalculate_total_score()
        db.commit()
        db.refresh(singer)

    # 2. Incrementa contador de músicas
    session.songs_played_count += 1
    db.commit()
    db.refresh(session)

    # 3. Emite evento SCORE_RESULT via WebSocket para telão e celulares
    if target_item and singer:
        await ws_manager.notify_score_result(
            queue_item_id=target_item.id,
            track_title=target_item.track.title if target_item.track else "Música",
            singer_id=singer.id,
            singer_name=singer.name,
            median_score=round_music_score,
            total_evaluations=total_evaluations,
            raw_scores=raw_scores,
            consensus_bonus_winners=consensus_winners,
            bonus_points_awarded=2.0,
        )

    # Atualiza o ranking geral em tempo real
    leaderboard = calculate_leaderboard(db)
    await ws_manager.broadcast("LEADERBOARD_UPDATED", {"leaderboard": leaderboard})

    # =========================================================================
    # 4. Transição de Estado Pós-Avaliação
    # =========================================================================

    # Cenário A: Campeonato atingiu o limite de músicas -> GAME OVER imediato
    if (
        session.game_mode == GameMode.CHAMPIONSHIP.value
        and session.songs_played_count >= session.total_songs_limit
    ):
        return await declare_game_over(db, session, leaderboard)

    # Cenário B: Campeonato no submodo 'music_quiz' -> FASE DE QUIZ
    if (
        session.game_mode == GameMode.CHAMPIONSHIP.value
        and session.championship_submode == ChampionshipSubmode.MUSIC_QUIZ.value
    ):
        return await trigger_quiz_phase(
            db,
            session,
            round_music_score=round_music_score,
            consensus_winners=consensus_winners,
        )

    # Cenário C: Submodo 'music_only' ou Modo 'infinite' -> Próxima Música
    session.state = GameState.SONG_SELECTION.value
    db.commit()

    await ws_manager.notify_state_change(
        current_state=GameState.SONG_SELECTION.value,
        session_id=session.id,
        game_mode=session.game_mode,
        songs_played_count=session.songs_played_count,
        total_songs_limit=session.total_songs_limit,
        previous_state=GameState.SCORING_SONG.value,
        details={
            "last_performer": singer.name if singer else None,
            "round_music_score": round_music_score,
            "median_score": round_music_score,
            "evaluations_count": total_evaluations,
            "consensus_bonus_winners": consensus_winners,
        },
    )

    return {
        "status": "song_selection",
        "message": "Avaliações consolidadas via mediana com bônus de consenso. Pronto para a próxima música.",
        "round_music_score": round_music_score,
        "median_score": round_music_score,
        "total_evaluations": total_evaluations,
        "raw_scores": raw_scores,
        "consensus_bonus_winners": consensus_winners,
        "songs_played_count": session.songs_played_count,
        "total_songs_limit": session.total_songs_limit,
    }


# =============================================================================
# 3. Disparo e Resolução do Quiz (POST /quiz/answer)
# =============================================================================
async def trigger_quiz_phase(
    db: Session,
    session: GameSession,
    round_music_score: float = 0.0,
    consensus_winners: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    Sorteia uma pergunta de Quiz do banco SQLite e dispara simultaneamente
    para o telão (Player) e para todos os celulares ('QUIZ_QUESTION').
    """
    # Busca perguntas já respondidas nesta sessão para evitar repetição
    answered_q_ids = (
        db.query(QuizAnswer.question_id)
        .filter(QuizAnswer.session_id == session.id)
        .distinct()
        .all()
    )
    excluded_ids = [q[0] for q in answered_q_ids]

    available_questions_query = db.query(QuizQuestion)
    if excluded_ids:
        available_questions_query = available_questions_query.filter(QuizQuestion.id.notin_(excluded_ids))

    question = available_questions_query.order_by(func.random()).first()

    # Se não houver perguntas inéditas, pega qualquer uma aleatória do banco
    if not question:
        question = db.query(QuizQuestion).order_by(func.random()).first()

    # Se ainda não houver nenhuma pergunta cadastrada, insere do dataset de fallback
    if not question:
        logger.info("[Quiz] Nenhuma pergunta no banco. Semeando com dataset curado...")
        await seed_curated_quiz_questions(db)
        question = db.query(QuizQuestion).first()

    if not question:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Não foi possível selecionar ou gerar uma pergunta de quiz.",
        )

    session.state = GameState.QUIZ.value
    session.current_question_id = question.id
    db.commit()
    db.refresh(session)

    # 1. Notifica mudança de estado
    await ws_manager.notify_state_change(
        current_state=GameState.QUIZ.value,
        session_id=session.id,
        game_mode=session.game_mode,
        songs_played_count=session.songs_played_count,
        total_songs_limit=session.total_songs_limit,
        previous_state=GameState.SCORING_SONG.value,
        details={"question_id": question.id, "category": question.category},
    )

    # 2. Dispara a pergunta via WebSocket (sem correct_option_index)
    await ws_manager.notify_quiz_question(
        question_id=question.id,
        question=question.question,
        options=question.options,
        difficulty=question.difficulty,
        category=question.category,
        time_limit_seconds=15,
    )

    return {
        "status": "quiz",
        "message": "Quiz iniciado com sucesso!",
        "question_id": question.id,
        "question": question.question,
        "options": question.options,
        "time_limit_seconds": 15,
        "round_music_score": round_music_score,
        "consensus_bonus_winners": consensus_winners or [],
    }


async def submit_quiz_answer(
    db: Session,
    participant_id: int,
    question_id: int,
    selected_option_index: int,
    response_time_ms: Optional[float] = None,
) -> Dict[str, Any]:
    """
    Processa a resposta do participante logado sob trava anti-concorrência:
    - Apenas a PRIMEIRA resposta CORRETA submetida é premiada com 25 pontos.
    - Utiliza trava assíncrona (_quiz_lock) para evitar race conditions em requisições simultâneas.
    - Respostas subsequentes ou erradas não pontuam.
    - Notifica vencedor, resposta correta e ranking via WebSocket ('QUIZ_RESULT').
    """
    async with _quiz_lock:
        session = get_or_create_game_session(db)

        # Verifica se o participante já submeteu resposta para esta pergunta
        existing_answer = (
            db.query(QuizAnswer)
            .filter(
                QuizAnswer.session_id == session.id,
                QuizAnswer.question_id == question_id,
                QuizAnswer.participant_id == participant_id,
            )
            .first()
        )
        if existing_answer:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Você já respondeu a esta pergunta do quiz.",
            )

        # Busca a questão no banco
        question = db.query(QuizQuestion).filter(QuizQuestion.id == question_id).first()
        if not question:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Pergunta de quiz não encontrada.",
            )

        participant = db.query(Participant).filter(Participant.id == participant_id).first()
        if not participant:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Participante não encontrado.",
            )

        # Verifica se alguém já acertou primeiro nesta rodada (dentro da trava crítica)
        first_winner_answer = (
            db.query(QuizAnswer)
            .filter(
                QuizAnswer.session_id == session.id,
                QuizAnswer.question_id == question_id,
                QuizAnswer.is_correct == True,
            )
            .first()
        )

        is_correct = selected_option_index == question.correct_option_index
        correct_option_text = question.options[question.correct_option_index]

        # Cenário 1: Já existe um vencedor mais rápido anterior
        if first_winner_answer:
            # Registra a tentativa tardia sem atribuir pontos
            answer_record = QuizAnswer(
                session_id=session.id,
                question_id=question_id,
                participant_id=participant_id,
                is_correct=is_correct,
                selected_option_index=selected_option_index,
                response_time_ms=response_time_ms,
                points_awarded=0.0,
            )
            db.add(answer_record)
            db.commit()

            winner_name = first_winner_answer.participant.name
            return {
                "status": "late",
                "message": f"O participante '{winner_name}' já respondeu corretamente primeiro!",
                "points_awarded": 0.0,
                "is_correct": is_correct,
                "question_id": question_id,
                "winner_name": winner_name,
                "total_score": participant.total_score,
            }

        # Cenário 2: Acertou e é o primeiro!
        if is_correct:
            QUIZ_POINTS = 25.0  # 1/4 da nota máxima da música (100)
            participant.score_quiz = round(float(participant.score_quiz or 0.0) + QUIZ_POINTS, 1)
            participant.recalculate_total_score()

            answer_record = QuizAnswer(
                session_id=session.id,
                question_id=question_id,
                participant_id=participant_id,
                is_correct=True,
                selected_option_index=selected_option_index,
                response_time_ms=response_time_ms,
                points_awarded=QUIZ_POINTS,
            )
            db.add(answer_record)
            db.commit()
            db.refresh(participant)

            # Emite evento QUIZ_RESULT via WebSocket
            scores_update = [
                {
                    "participant_id": participant.id,
                    "name": participant.name,
                    "score_quiz": participant.score_quiz,
                    "total_score": participant.total_score,
                }
            ]
            fastest_info = {
                "id": participant.id,
                "name": participant.name,
                "points": QUIZ_POINTS,
                "response_time_ms": response_time_ms,
            }

            await ws_manager.notify_quiz_result(
                question_id=question_id,
                correct_option_index=question.correct_option_index,
                correct_option_text=correct_option_text,
                fastest_participant=fastest_info,
                scores_update=scores_update,
            )

            leaderboard = calculate_leaderboard(db)
            await ws_manager.broadcast("LEADERBOARD_UPDATED", {"leaderboard": leaderboard})

            return {
                "status": "winner",
                "message": "Parabéns! Você foi o mais rápido a acertar e faturou 25 pontos!",
                "points_awarded": QUIZ_POINTS,
                "is_correct": True,
                "question_id": question_id,
                "winner_name": participant.name,
                "total_score": participant.total_score,
            }

        # Cenário 3: Errou a resposta
        answer_record = QuizAnswer(
            session_id=session.id,
            question_id=question_id,
            participant_id=participant_id,
            is_correct=False,
            selected_option_index=selected_option_index,
            response_time_ms=response_time_ms,
            points_awarded=0.0,
        )
        db.add(answer_record)
        db.commit()

        return {
            "status": "incorrect",
            "message": "Resposta incorreta. Que pena!",
            "points_awarded": 0.0,
            "is_correct": False,
            "question_id": question_id,
            "winner_name": None,
            "total_score": participant.total_score,
        }


async def on_quiz_finished_and_advance(db: Session) -> Dict[str, Any]:
    """
    Chamado pelo Player ao término do tempo de exibição do resultado do quiz.
    Avança para o estado seguinte:
    - Se atingiu o limite de músicas no campeonato -> 'game_over'
    - Caso contrário -> 'song_selection'
    """
    session = get_or_create_game_session(db)
    leaderboard = calculate_leaderboard(db)

    # Verifica se encerrou o campeonato
    if (
        session.game_mode == GameMode.CHAMPIONSHIP.value
        and session.songs_played_count >= session.total_songs_limit
    ):
        return await declare_game_over(db, session, leaderboard)

    # Caso contrário, avança para seleção da próxima música
    session.state = GameState.SONG_SELECTION.value
    session.current_question_id = None
    db.commit()

    await ws_manager.notify_state_change(
        current_state=GameState.SONG_SELECTION.value,
        session_id=session.id,
        game_mode=session.game_mode,
        songs_played_count=session.songs_played_count,
        total_songs_limit=session.total_songs_limit,
        previous_state=GameState.QUIZ.value,
    )

    return {
        "status": "song_selection",
        "message": "Quiz finalizado. Pronto para a próxima música.",
        "songs_played_count": session.songs_played_count,
        "total_songs_limit": session.total_songs_limit,
    }


handle_quiz_finished = on_quiz_finished_and_advance


# =============================================================================
# 4. Finalização do Campeonato (GAME OVER)
# =============================================================================
async def declare_game_over(
    db: Session,
    session: GameSession,
    leaderboard: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    Finaliza o campeonato, define pódio e grande campeão pelo maior somatório de pontos.
    """
    session.state = GameState.GAME_OVER.value
    db.commit()
    db.refresh(session)

    if not leaderboard:
        leaderboard = calculate_leaderboard(db)

    champion = leaderboard[0] if leaderboard else {"name": "Nenhum participante", "total_points": 0.0}
    podium = leaderboard[:3] if len(leaderboard) >= 3 else leaderboard

    await ws_manager.notify_game_over(
        champion=champion,
        podium=podium,
        session_id=session.id,
        total_songs_played=session.songs_played_count,
        leaderboard=leaderboard,
        session_summary={
            "game_mode": session.game_mode,
            "championship_submode": session.championship_submode,
            "total_songs_limit": session.total_songs_limit,
            "songs_played_count": session.songs_played_count,
        },
    )

    await ws_manager.notify_state_change(
        current_state=GameState.GAME_OVER.value,
        session_id=session.id,
        game_mode=session.game_mode,
        songs_played_count=session.songs_played_count,
        total_songs_limit=session.total_songs_limit,
        previous_state=GameState.SCORING_SONG.value,
        details={"champion": champion["name"], "podium_count": len(podium)},
    )

    return {
        "status": "game_over",
        "message": f"Campeonato encerrado! Campeão: {champion.get('name', 'N/A')}",
        "champion": champion,
        "podium": podium,
        "songs_played_count": session.songs_played_count,
        "total_songs_limit": session.total_songs_limit,
        "leaderboard": leaderboard,
    }


# =============================================================================
# 5. Ingestão e Sanitização Externa de Quiz (/api/admin/quiz/fetch-external)
# =============================================================================
async def seed_curated_quiz_questions(db: Session) -> List[QuizQuestion]:
    """Popula perguntas pré-configuradas no banco SQLite com is_manual=False."""
    inserted = []
    for item in CURATED_MUSIC_QUIZ_DATA:
        exists = db.query(QuizQuestion).filter(QuizQuestion.question == item["question"]).first()
        if not exists:
            q = QuizQuestion(
                question=item["question"],
                options=item["options"],
                correct_option_index=item["correct_option_index"],
                difficulty=item["difficulty"],
                category=item["category"],
                is_manual=False,
            )
            db.add(q)
            inserted.append(q)
    if inserted:
        db.commit()
    return inserted


async def fetch_external_quiz_questions(
    db: Session,
    amount: int = 10,
    category: Optional[str] = None,
    difficulty: Optional[str] = None,
    translate: bool = True,
    target_lang: str = "pt",
) -> Dict[str, Any]:
    """
    Consome a API pública Open Trivia DB na categoria selecionada (ou qualquer categoria se 'any'),
    com suporte a tradução automática via GoogleTranslator/fallback resiliente para o idioma desejado (padrão 'pt'),
    sanitizando caracteres HTML, criando 4 opções embaralhadas e salvando no SQLite com is_manual=False.
    """
    clean_cat = str(category).strip() if category else "12"
    cat_query = ""
    if clean_cat.lower() != "any":
        if clean_cat.isdigit():
            cat_query = f"&category={clean_cat}"
        else:
            matched_id = next(
                (
                    c["id"]
                    for c in OPENTDB_CATEGORIES
                    if c["name_en"].lower() == clean_cat.lower()
                    or c["name_pt"].lower() == clean_cat.lower()
                ),
                None,
            )
            if matched_id and matched_id != "any":
                cat_query = f"&category={matched_id}"
            else:
                cat_query = "&category=12"

    opentdb_url = f"https://opentdb.com/api.php?amount={amount}{cat_query}&type=multiple"
    if difficulty:
        opentdb_url += f"&difficulty={difficulty.lower()}"

    created_questions = []
    source = "open_trivia_db"

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(opentdb_url)
            if resp.status_code == 200:
                data = resp.json()
                if data.get("response_code") == 0 and data.get("results"):
                    results = data["results"]
                    friendly_cat_name = get_category_friendly_name(clean_cat)

                    for item in results:
                        q_text = html.unescape(item["question"]).strip()
                        correct_ans = html.unescape(item["correct_answer"]).strip()
                        incorrects = [
                            html.unescape(ans).strip() for ans in item["incorrect_answers"]
                        ]
                        raw_category = item.get("category", "")
                        item_cat_name = (
                            friendly_cat_name
                            if clean_cat != "any"
                            else get_category_friendly_name(raw_category)
                        )

                        # Verifica duplicidade no banco
                        if db.query(QuizQuestion).filter(QuizQuestion.question == q_text).first():
                            continue

                        # Monta e embaralha as 4 alternativas
                        options = [correct_ans] + incorrects
                        random.shuffle(options)
                        correct_index = options.index(correct_ans)

                        # Tradução automática assíncrona se solicitada
                        if translate and target_lang and target_lang.lower() != "en":
                            try:
                                trans_q, trans_opts = await translate_quiz_item(
                                    question=q_text,
                                    options=options,
                                    source="en",
                                    target=target_lang,
                                )
                                q_text = trans_q
                                options = trans_opts
                                await asyncio.sleep(0.15)
                            except Exception as trans_err:
                                logger.warning(
                                    f"[Translation] Erro ao traduzir questão individual: {trans_err}"
                                )

                        quiz_obj = QuizQuestion(
                            question=q_text,
                            options=options,
                            correct_option_index=correct_index,
                            difficulty=item.get("difficulty", "medium"),
                            category=item_cat_name,
                            is_manual=False,
                        )
                        db.add(quiz_obj)
                        created_questions.append(quiz_obj)

                    db.commit()
            else:
                logger.warning(f"[OpenTDB] Status {resp.status_code}. Usando fallback curado.")
                source = "fallback_curated"

    except Exception as e:
        logger.warning(f"[OpenTDB] Erro de conexão externa: {e}. Usando fallback curado.")
        source = "fallback_curated"

    # Fallback se a API externa não retornou questões novas ou falhou
    if not created_questions:
        source = "fallback_curated"
        seed_questions = await seed_curated_quiz_questions(db)
        created_questions = seed_questions

    # Recarrega as questões criadas para serialização no response
    for q in created_questions:
        db.refresh(q)

    status_suffix = " e traduzidas" if (translate and target_lang.lower() != "en") else ""
    return {
        "imported_count": len(created_questions),
        "source": source,
        "message": f"{len(created_questions)} perguntas importadas{status_suffix} com sucesso.",
        "questions": created_questions,
    }
