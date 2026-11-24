from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.api.deps import PrincipalUser, get_tenant_owner_id, require_active_subscription
from app.core.database import get_db
from app.models.models import GameMode, GameSession, GameState, QuizQuestion
from app.schemas.schemas import (
    GameSessionCreate,
    GameSessionRead,
    LeaderboardItem,
    QuizQuestionPublic,
)
from app.services.game_service import (
    close_scoring_and_advance,
    configure_game_session,
    get_or_create_game_session,
    handle_quiz_finished,
    handle_track_finished,
)
from app.services.player_service import (
    calculate_leaderboard,
    finish_current_playing_track,
    get_current_playing_track,
    get_current_voting_options,
    get_or_create_settings,
    next_track_flow,
)

router = APIRouter(prefix="/api/player", tags=["Player"])


# ==========================================
# 1. Sessão de Jogo e Máquina de Estados
# ==========================================
@router.get("/session", response_model=GameSessionRead, summary="Consulta a sessão de jogo ativa")
def get_session_info(db: Session = Depends(get_db)):
    """Retorna a configuração e o estado atual da sessão de jogo (Infinito ou Campeonato)."""
    return get_or_create_game_session(db)


@router.post(
    "/session",
    response_model=GameSessionRead,
    summary="Configura ou reinicia a sessão de jogo (Infinito / Campeonato)",
)
async def setup_session(
    payload: GameSessionCreate,
    reset_scores: bool = Query(False, description="Zera as pontuações dos participantes"),
    db: Session = Depends(get_db),
    current_user: PrincipalUser = Depends(require_active_subscription),
):
    """
    Configura os parâmetros da partida:
    - Modo Infinito ou Campeonato.
    - Submodo 'music_only' ou 'music_quiz' (se campeonato).
    - Quantidade limite de músicas para encerramento.
    - Modo de escolha ('random' ou 'voting').
    """
    _ = get_tenant_owner_id(current_user)
    return await configure_game_session(
        db=db,
        game_mode=payload.game_mode.value,
        championship_submode=payload.championship_submode.value if payload.championship_submode else None,
        total_songs_limit=payload.total_songs_limit,
        selection_mode=payload.selection_mode.value,
        reset_scores=reset_scores,
    )


# ==========================================
# 2. Reprodução e Ciclo da Música
# ==========================================
@router.get("/current-track", summary="Retorna a música atualmente em reprodução no telão/player")
def get_current_track(db: Session = Depends(get_db)):
    """
    Retorna os detalhes completos da música em reprodução no momento,
    incluindo participante, URLs de streaming e letra sincronizada (.lrc).
    """
    current = get_current_playing_track(db)
    if not current:
        return {"status": "idle", "message": "Nenhuma música em execução no momento.", "track": None}
    return {"status": "playing", "track": current}


@router.post("/next-track", summary="Avança ou seleciona a próxima música (Random ou Voting)")
async def advance_next_track(db: Session = Depends(get_db)):
    """
    Executa a seleção da próxima música respeitando o modo (Random ou Voting)
    e checa as travas da máquina de estados do campeonato.
    """
    session = get_or_create_game_session(db)

    # Se já atingiu o limite no campeonato, não avança novas músicas
    if (
        session.game_mode == GameMode.CHAMPIONSHIP.value
        and session.songs_played_count >= session.total_songs_limit
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="O limite de músicas do campeonato foi atingido. O jogo está encerrado.",
        )

    result = await next_track_flow(db)

    # Se uma música foi iniciada, atualiza o estado para playing
    if result.get("action") == "track_started":
        session.state = GameState.PLAYING.value
        current = get_current_playing_track(db)
        if current:
            session.current_queue_item_id = current.get("queue_item_id")
            session.current_track_id = current.get("track", {}).get("id")
        db.commit()

    return result


@router.post("/track-finished", summary="Notifica o fim da música pelo Player e abre avaliações")
async def track_finished(
    queue_item_id: Optional[int] = Query(None, description="ID do item finalizado (opcional)"),
    db: Session = Depends(get_db),
):
    """
    O Player central (TV/Telão) aciona esta rota quando o áudio/vídeo da música termina:
    - O estado transiciona para 'scoring_song'.
    - Dispara WebSocket OPEN_SCORING para ativar o envio de notas de 0 a 100 no celular dos participantes.
    """
    return await handle_track_finished(db=db, queue_item_id=queue_item_id)


@router.post("/finish-track", summary="Finaliza manualmente a música atual em reprodução (legado)")
async def finish_track(db: Session = Depends(get_db)):
    """Rota legada para finalizar a música atual."""
    return await handle_track_finished(db=db)


# ==========================================
# 3. Transição Pós-Avaliação & Quiz
# ==========================================
@router.post("/close-scoring", summary="Consolida notas da apresentação e avança para Quiz ou próxima música")
async def close_scoring(db: Session = Depends(get_db)):
    """
    Consolida as notas recebidas pelo cantor, atualiza sua média e pontuação total:
    - Se modo Campeonato e limite atingido -> encerra em 'game_over'.
    - Se modo Campeonato com Quiz ('music_quiz') -> transiciona para 'quiz' e dispara pergunta.
    - Se 'music_only' ou 'infinite' -> avança para 'song_selection'.
    """
    return await close_scoring_and_advance(db=db)


@router.post("/quiz-finished", summary="Finaliza a rodada de quiz e avança a sessão")
async def quiz_finished(db: Session = Depends(get_db)):
    """
    Acionado ao término do tempo de exibição do resultado do quiz:
    - Checa se o limite de músicas do campeonato foi atingido para declarar GAME OVER.
    - Caso contrário, avança para seleção da próxima música.
    """
    return await handle_quiz_finished(db=db)


@router.get("/current-quiz", response_model=Optional[QuizQuestionPublic], summary="Pergunta pública atual da rodada")
def get_current_quiz_question(db: Session = Depends(get_db)):
    """Retorna a pergunta de quiz em andamento (sem a resposta correta)."""
    session = get_or_create_game_session(db)
    if session.state != GameState.QUIZ.value or not session.current_question_id:
        return None

    question = db.query(QuizQuestion).filter(QuizQuestion.id == session.current_question_id).first()
    if not question:
        return None

    return question


# ==========================================
# 4. Votação e Classificação
# ==========================================
@router.get("/voting-options", summary="Consulta as opções de votação ativas e votos computados")
def get_voting_candidates(db: Session = Depends(get_db)):
    """Retorna os candidatos da rodada de votação atual e quantidade de votos."""
    settings = get_or_create_settings(db)
    options = get_current_voting_options(db) if settings.is_voting_active else []
    return {
        "selection_mode": settings.selection_mode,
        "is_voting_active": settings.is_voting_active,
        "options": options,
    }


@router.get("/leaderboard", response_model=List[LeaderboardItem], summary="Ranking e pontuação acumulada dos participantes")
def get_leaderboard(db: Session = Depends(get_db)):
    """
    Retorna a tabela de classificação com ranking, notas de música, quiz e total somado.
    """
    return calculate_leaderboard(db)
