from contextlib import asynccontextmanager
from typing import AsyncGenerator
from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.core.database import init_db
from app.core.minio_client import minio_service
from app.schemas.schemas import PresignedUrlRequest, PresignedUrlResponse


from app.api.v1.admin import router as admin_router
from app.api.v1.mobile import router as mobile_router
from app.api.v1.player import router as player_router
from app.api.websocket import router as websocket_router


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
)

# Register REST and WebSocket Routers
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
        "database": "sqlite",
        "minio_endpoint": settings.MINIO_ENDPOINT,
        "minio_bucket": settings.MINIO_BUCKET_NAME,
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

