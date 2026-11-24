from contextlib import asynccontextmanager
from typing import AsyncGenerator, Optional
from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from app.api.deps import get_current_participant, get_db
from app.core.config import settings
from app.core.database import init_db
from app.core.minio_client import minio_service
from app.models.models import Participant
from app.schemas.schemas import (
    PresignedUrlRequest,
    PresignedUrlResponse,
    QuizAnswerCreate,
    QuizAnswerSubmissionResult,
    ScoreRequest,
)
from app.services.game_service import handle_track_finished, submit_quiz_answer
from app.services.queue_service import submit_score

from app.api.v1.admin import router as admin_router
from app.api.v1.auth import router as auth_router
from app.api.v1.billing import router as billing_router
from app.api.v1.mobile import router as mobile_router
from app.api.v1.player import router as player_router
from app.api.websocket import router as websocket_router
from app.core.database import engine, init_db


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    # Startup: Initialize SQLite database tables
    init_db()
    yield
    # Shutdown logic (if any)


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Backend API para a plataforma de karaokê Karaokeijo",
    lifespan=lifespan,
)

# Enable CORS for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Subscription-Warning"],
)

# Register REST and WebSocket Routers
app.include_router(auth_router)
app.include_router(billing_router)
app.include_router(admin_router)
app.include_router(mobile_router)
app.include_router(player_router)
app.include_router(websocket_router)


@app.get("/health", tags=["Health"])
def health_check():
    """Health check endpoint to verify API and configuration status."""
    return {
        "status": "healthy",
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "app_mode": settings.APP_MODE,
        "database": engine.dialect.name,
        "minio_endpoint": settings.MINIO_ENDPOINT,
        "minio_bucket": settings.MINIO_BUCKET_NAME,
    }


@app.get("/api/system/config", tags=["System"])
def get_system_config():
    """Endpoint público leve consultado pelo frontend na inicialização para detectar o modo (saas ou home)."""
    return {
        "mode": settings.APP_MODE,
        "trial_days": settings.TRIAL_DAYS,
        "grace_period_days": settings.GRACE_PERIOD_DAYS,
        "payment_provider": settings.PAYMENT_PROVIDER,
    }


@app.post(
    f"{settings.API_V1_STR}/media/presigned-url",
    response_model=PresignedUrlResponse,
    tags=["MinIO Media"],
    summary="Gera URL pré-assinada para streaming/download de áudio, vídeo ou letra LRC",
)
def generate_media_presigned_url(payload: PresignedUrlRequest):
    """
    Gera uma URL pré-assinada temporária para acessar arquivos no MinIO.
    Suporta arquivos de áudio (.mp3, .ogg), vídeo (.mp4, .webm) e letras (.lrc).
    """
    try:
        url = minio_service.get_media_presigned_url(
            object_name=payload.object_name,
            expires_seconds=payload.expires_seconds,
            inline=True,
        )
        return PresignedUrlResponse(
            url=url,
            object_name=payload.object_name,
            expires_in_seconds=payload.expires_seconds or settings.MINIO_PRESIGNED_EXPIRATION_SECONDS,
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao gerar URL pré-assinada: {str(e)}",
        )


# ==========================================
# Rotas Globais de Atalho Direto
# ==========================================
@app.post(
    "/player/track-finished",
    tags=["Player"],
    summary="Atalho direto para notificação de fim de música pelo Player central",
)
async def global_track_finished(
    queue_item_id: Optional[int] = None,
    db: Session = Depends(get_db),
):
    return await handle_track_finished(db=db, queue_item_id=queue_item_id)


@app.post(
    "/quiz/answer",
    response_model=QuizAnswerSubmissionResult,
    tags=["Mobile"],
    summary="Atalho direto para submissão de resposta do quiz",
)
async def global_quiz_answer(
    payload: QuizAnswerCreate,
    db: Session = Depends(get_db),
    current_participant: Participant = Depends(get_current_participant),
):
    return await submit_quiz_answer(
        db=db,
        participant_id=current_participant.id,
        question_id=payload.question_id,
        selected_option_index=payload.selected_option_index,
        response_time_ms=payload.response_time_ms,
    )


@app.post(
    "/mobile/score",
    tags=["Mobile"],
    summary="Atalho direto para avaliação da apresentação pelo participante",
)
async def global_mobile_score(
    payload: ScoreRequest,
    db: Session = Depends(get_db),
    current_participant: Participant = Depends(get_current_participant),
):
    return await submit_score(
        db=db,
        evaluator_id=current_participant.id,
        score_value=payload.score_value,
        queue_item_id=payload.queue_item_id,
    )


