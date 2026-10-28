from typing import Any, Dict, List, Optional
from datetime import timedelta
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.database import get_db
from app.core.minio_client import minio_service
from app.core.websocket_manager import ws_manager
from app.models.models import Participant, Track, SessionSetting, SelectionMode, MediaType
from app.schemas.schemas import (
    ParticipantCreate,
    ParticipantRead,
    ParticipantWithQRCodeResponse,
    TrackCreate,
    TrackRead,
    TrackUpdate,
    SessionSettingRead,
    SessionSettingUpdate,
    LRCLIBLookupResponse,
)
from app.services.qrcode_service import (
    generate_secure_token,
    create_participant_access_payload,
)
from app.services.lrclib_service import lrclib_service
from app.services.player_service import get_or_create_settings, resolve_media_url

router = APIRouter(prefix="/api/admin", tags=["Admin"])


# ==========================================
# 1. Participantes & QR Code
# ==========================================
@router.post(
    "/participants",
    response_model=ParticipantWithQRCodeResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Cadastra participante e gera QR Code Base64 com URL de acesso mobile",
)
def create_participant_with_qrcode(
    payload: ParticipantCreate,
    db: Session = Depends(get_db),
):
    """
    Cadastra um novo participante, gera um token único e seguro,
    e retorna o payload com a imagem em Base64 do QR Code para a interface mobile.
    """
    token = payload.token or generate_secure_token()
    session_id = payload.session_id or token

    # Check for existing session_id
    existing = db.query(Participant).filter(Participant.session_id == session_id).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Participante com session_id '{session_id}' já existe.",
        )

    participant = Participant(
        name=payload.name,
        session_id=session_id,
        token=token,
        is_active=True,
    )
    db.add(participant)
    db.commit()
    db.refresh(participant)

    access_info = create_participant_access_payload(token=token)

    return ParticipantWithQRCodeResponse(
        id=participant.id,
        name=participant.name,
        session_id=participant.session_id,
        token=participant.token,
        is_active=participant.is_active,
        created_at=participant.created_at,
        mobile_url=access_info["mobile_url"],
        qr_code_base64=access_info["qr_code_base64"],
    )


@router.get("/participants", response_model=List[ParticipantRead], summary="Lista participantes")
def list_participants(
    active_only: bool = False,
    db: Session = Depends(get_db),
):
    query = db.query(Participant)
    if active_only:
        query = query.filter(Participant.is_active == True)
    return query.order_by(Participant.id.asc()).all()


# ==========================================
# 2. CRUD de Músicas (/tracks)
# ==========================================
@router.get("/tracks", response_model=List[TrackRead], summary="Lista músicas cadastradas")
def list_tracks(
    q: Optional[str] = Query(None, description="Filtro por título ou artista"),
    media_type: Optional[MediaType] = None,
    db: Session = Depends(get_db),
):
    query = db.query(Track)
    if q:
        search_filter = f"%{q.strip()}%"
        query = query.filter((Track.title.ilike(search_filter)) | (Track.artist.ilike(search_filter)))
    if media_type:
        query = query.filter(Track.media_type == media_type.value)
    return query.order_by(Track.artist.asc(), Track.title.asc()).all()


@router.get("/tracks/{track_id}", response_model=Dict[str, Any], summary="Obtém detalhes de uma música")
def get_track_detail(track_id: int, db: Session = Depends(get_db)):
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Música não encontrada.")

    data = TrackRead.model_validate(track).model_dump()
    data["streaming_url"] = resolve_media_url(track)
    return data


@router.post("/tracks", response_model=Dict[str, Any], status_code=status.HTTP_201_CREATED, summary="Cadastra nova música")
def create_track(payload: TrackCreate, db: Session = Depends(get_db)):
    """
    Cadastra uma faixa no catálogo.
    Suporta mídias locais (apontando para arquivos no MinIO) e URLs de streaming como YouTube.
    """
    track = Track(
        title=payload.title,
        artist=payload.artist,
        media_type=payload.media_type.value,
        media_path_or_url=payload.media_path_or_url,
        lyrics_lrc=payload.lyrics_lrc,
        duration=payload.duration,
    )
    db.add(track)
    db.commit()
    db.refresh(track)

    response = TrackRead.model_validate(track).model_dump()
    response["streaming_url"] = resolve_media_url(track)
    return response


@router.put("/tracks/{track_id}", response_model=Dict[str, Any], summary="Atualiza uma música")
def update_track(track_id: int, payload: TrackUpdate, db: Session = Depends(get_db)):
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Música não encontrada.")

    update_data = payload.model_dump(exclude_unset=True)
    if "media_type" in update_data and update_data["media_type"]:
        update_data["media_type"] = update_data["media_type"].value

    for field, value in update_data.items():
        setattr(track, field, value)

    db.commit()
    db.refresh(track)

    response = TrackRead.model_validate(track).model_dump()
    response["streaming_url"] = resolve_media_url(track)
    return response


@router.delete("/tracks/{track_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Remove uma música")
def delete_track(track_id: int, db: Session = Depends(get_db)):
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Música não encontrada.")
    db.delete(track)
    db.commit()
    return None


@router.post("/tracks/presigned-upload-url", summary="Gera Presigned PUT URL no MinIO para upload direto")
def generate_upload_url(
    filename: str = Query(..., description="Nome do arquivo a ser enviado (ex: musica.mp3, video.mp4, letra.lrc)"),
    expires_seconds: int = 1800,
):
    """
    Gera uma URL pré-assinada de upload (PUT) para permitir que arquivos de mídia
    sejam enviados diretamente para o bucket MinIO.
    """
    try:
        url = minio_service.client.get_presigned_url(
            method="PUT",
            bucket_name=minio_service.bucket_name,
            object_name=filename,
            expires=timedelta(seconds=expires_seconds),
        )
        return {
            "upload_url": url,
            "object_name": filename,
            "bucket_name": minio_service.bucket_name,
            "expires_in_seconds": expires_seconds,
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao gerar URL de upload: {e}",
        )


# ==========================================
# 3. Integração com LRCLIB
# ==========================================
@router.get("/lrclib/search", response_model=Optional[LRCLIBLookupResponse], summary="Consulta letra sincronizada no LRCLIB")
async def search_lrclib(
    title: str = Query(..., description="Título da música"),
    artist: str = Query(..., description="Artista"),
):
    """Consulta o serviço LRCLIB em busca de letras sincronizadas (.lrc)."""
    result = await lrclib_service.fetch_lyrics(track_name=title, artist_name=artist)
    if not result:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Nenhuma letra sincronizada encontrada no LRCLIB para '{title}' - '{artist}'.",
        )
    return LRCLIBLookupResponse(**result)


@router.post("/tracks/{track_id}/sync-lrclib", response_model=TrackRead, summary="Sincroniza e associa .lrc do LRCLIB à faixa")
async def sync_track_with_lrclib(
    track_id: int,
    db: Session = Depends(get_db),
):
    """
    Busca automaticamente a letra sincronizada (.lrc) no LRCLIB utilizando o título e artista da faixa,
    e salva o conteúdo .lrc diretamente no registro da música.
    """
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Música não encontrada.")

    result = await lrclib_service.fetch_lyrics(
        track_name=track.title,
        artist_name=track.artist,
        duration=track.duration,
    )

    if not result or not (result.get("synced_lyrics") or result.get("plain_lyrics")):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Nenhuma letra encontrada no LRCLIB para '{track.title}' de '{track.artist}'.",
        )

    # Associate synced lyrics preferably, or plain lyrics as fallback
    track.lyrics_lrc = result.get("synced_lyrics") or result.get("plain_lyrics")
    if result.get("duration") and not track.duration:
        track.duration = float(result["duration"])

    db.commit()
    db.refresh(track)
    return track


# ==========================================
# 4. Configuração da Partida (/settings)
# ==========================================
@router.get("/settings", response_model=SessionSettingRead, summary="Obtém as configurações da partida")
def get_settings(db: Session = Depends(get_db)):
    return get_or_create_settings(db)


@router.patch("/settings", response_model=SessionSettingRead, summary="Atualiza o modo de seleção e votação")
async def update_settings(
    payload: SessionSettingUpdate,
    db: Session = Depends(get_db),
):
    """
    Permite alternar o modo de seleção entre 'random' e 'voting',
    além de ativar ou desativar o período de votação.
    Notifica clientes conectados via WebSocket.
    """
    setting = get_or_create_settings(db)

    if payload.selection_mode is not None:
        setting.selection_mode = payload.selection_mode.value
    if payload.is_voting_active is not None:
        setting.is_voting_active = payload.is_voting_active

    db.commit()
    db.refresh(setting)

    # Broadcast settings change
    await ws_manager.broadcast("SETTINGS_CHANGED", {
        "selection_mode": setting.selection_mode,
        "is_voting_active": setting.is_voting_active,
    })

    return setting
