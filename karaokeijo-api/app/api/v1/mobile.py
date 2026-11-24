from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session
from app.api.deps import get_current_participant, get_db
from app.models.models import GameState, MediaType, Participant, QuizQuestion, Track
from app.schemas.schemas import (
    AddToQueueRequest,
    ParticipantRead,
    QuizAnswerCreate,
    QuizAnswerSubmissionResult,
    QuizQuestionPublic,
    ScoreRequest,
    TrackRead,
    VoteRequest,
)
from app.services.game_service import get_or_create_game_session, submit_quiz_answer
from app.services.player_service import get_current_voting_options, get_or_create_settings
from app.services.queue_service import (
    add_track_to_queue,
    get_participant_queue,
    remove_track_from_queue,
    submit_score,
    submit_vote,
)

router = APIRouter(prefix="/api/mobile", tags=["Mobile"])


@router.get("/me", response_model=ParticipantRead, summary="Dados do participante autenticado")
def get_my_profile(
    current_participant: Participant = Depends(get_current_participant),
):
    """Retorna os dados do participante identificado pelo token de sessão."""
    return current_participant


@router.get("/tracks", response_model=List[TrackRead], summary="Catálogo de músicas para seleção no mobile")
def list_available_tracks(
    q: Optional[str] = Query(None, description="Busca por título ou artista"),
    media_type: Optional[MediaType] = None,
    db: Session = Depends(get_db),
    current_participant: Participant = Depends(get_current_participant),
):
    """
    Lista o catálogo híbrido disponível para o participante:
    (Músicas Públicas Licenciadas) + (Músicas Privadas do Assinante da festa).
    """
    query = db.query(Track)
    if current_participant.owner_id is not None:
        query = query.filter(
            or_(
                Track.is_public_library == True,
                Track.owner_id == current_participant.owner_id,
            )
        )
    else:
        query = query.filter(
            or_(
                Track.is_public_library == True,
                Track.owner_id.is_(None),
            )
        )
    if q:
        search_filter = f"%{q.strip()}%"
        query = query.filter((Track.title.ilike(search_filter)) | (Track.artist.ilike(search_filter)))
    if media_type:
        query = query.filter(Track.media_type == media_type.value)
    return query.order_by(Track.artist.asc(), Track.title.asc()).all()


# ==========================================
# Fila Pessoal (/my-queue & /queue)
# ==========================================
@router.get("/my-queue", response_model=List[Dict[str, Any]], summary="Retorna a fila de músicas do participante logado")
def get_my_queue(
    db: Session = Depends(get_db),
    current_participant: Participant = Depends(get_current_participant),
):
    """Retorna todas as músicas na fila associadas ao participante atual."""
    return get_participant_queue(db, participant_id=current_participant.id)


@router.post("/queue", status_code=status.HTTP_201_CREATED, summary="Adiciona música à fila do participante")
async def add_to_queue(
    payload: AddToQueueRequest,
    db: Session = Depends(get_db),
    current_participant: Participant = Depends(get_current_participant),
):
    """Adiciona uma música escolhida pelo participante à sua fila."""
    return await add_track_to_queue(
        db=db,
        participant_id=current_participant.id,
        track_id=payload.track_id,
    )


@router.delete("/queue/{queue_item_id}", status_code=status.HTTP_200_OK, summary="Remove música pendente da fila")
async def delete_from_queue(
    queue_item_id: int,
    db: Session = Depends(get_db),
    current_participant: Participant = Depends(get_current_participant),
):
    """Remove uma música pendente da fila pessoal."""
    await remove_track_from_queue(
        db=db,
        participant_id=current_participant.id,
        queue_item_id=queue_item_id,
    )
    return {"message": "Música removida da fila com sucesso."}


# ==========================================
# Votação (/vote)
# ==========================================
@router.get("/voting-options", summary="Consulta as opções ativas na rodada de votação")
def get_voting_options(
    db: Session = Depends(get_db),
    _: Participant = Depends(get_current_participant),
):
    """Retorna as músicas candidatas a serem votadas na rodada atual."""
    setting = get_or_create_settings(db)
    options = get_current_voting_options(db) if setting.is_voting_active else []
    return {
        "is_voting_active": setting.is_voting_active,
        "options": options,
    }


@router.post("/vote", summary="Vota na próxima música (quando em modo votação)")
async def cast_vote(
    payload: VoteRequest,
    db: Session = Depends(get_db),
    current_participant: Participant = Depends(get_current_participant),
):
    """
    Registra o voto do participante em uma música candidata durante a rodada de votação aberta.
    """
    return await submit_vote(
        db=db,
        participant_id=current_participant.id,
        queue_item_id=payload.queue_item_id,
    )


# ==========================================
# Avaliação de Nota (/score)
# ==========================================
@router.post("/score", summary="Envia nota (0 a 100) para a apresentação atual")
async def rate_performance(
    payload: ScoreRequest,
    db: Session = Depends(get_db),
    current_participant: Participant = Depends(get_current_participant),
):
    """
    Envia uma avaliação de 0 a 100 para o participante que está cantando ou acabou de cantar.
    Não é permitido que o próprio cantor avalie a si mesmo.
    """
    return await submit_score(
        db=db,
        evaluator_id=current_participant.id,
        score_value=payload.score_value,
        queue_item_id=payload.queue_item_id,
    )


# ==========================================
# Quiz do Participante (/quiz/answer & /current-quiz)
# ==========================================
@router.get("/current-quiz", response_model=Optional[QuizQuestionPublic], summary="Consulta a pergunta ativa de quiz")
def get_current_quiz_question(
    db: Session = Depends(get_db),
    _: Participant = Depends(get_current_participant),
):
    """Retorna a pergunta de quiz em andamento com as 4 opções (ocultando a resposta certa)."""
    session = get_or_create_game_session(db)
    if session.state != GameState.QUIZ.value or not session.current_question_id:
        return None

    question = db.query(QuizQuestion).filter(QuizQuestion.id == session.current_question_id).first()
    return question


@router.post(
    "/quiz/answer",
    response_model=QuizAnswerSubmissionResult,
    summary="Submete a resposta do quiz na disputa de velocidade",
)
async def submit_answer(
    payload: QuizAnswerCreate,
    db: Session = Depends(get_db),
    current_participant: Participant = Depends(get_current_participant),
):
    """
    Submete a alternativa escolhida pelo participante (0 a 3).
    O primeiro a acertar leva 25 pontos (1/4 da nota máxima da música).
    """
    return await submit_quiz_answer(
        db=db,
        participant_id=current_participant.id,
        question_id=payload.question_id,
        selected_option_index=payload.selected_option_index,
        response_time_ms=payload.response_time_ms,
    )
