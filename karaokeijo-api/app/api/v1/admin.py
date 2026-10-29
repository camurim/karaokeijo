import base64
import io
import uuid
import httpx
from pydantic import BaseModel
from typing import Any, Dict, List, Optional
from datetime import timedelta
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.database import get_db
from app.core.minio_client import minio_service
from app.core.websocket_manager import ws_manager
from app.models.models import Participant, Track, SessionSetting, SelectionMode, MediaType, QueueStatus
from app.schemas.schemas import (
    ParticipantCreate,
    ParticipantRead,
    ParticipantUpdate,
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
from app.services.player_service import (
    calculate_leaderboard,
    get_current_playing_track,
    get_or_create_settings,
    resolve_media_url,
    resolve_cover_url,
)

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


@router.get(
    "/participants/{participant_id}/qrcode",
    response_model=ParticipantWithQRCodeResponse,
    summary="Obtém ou regenera o QR Code de acesso mobile de um participante existente",
)
def get_participant_qrcode(
    participant_id: int,
    db: Session = Depends(get_db),
):
    participant = db.query(Participant).filter(Participant.id == participant_id).first()
    if not participant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Participante com ID {participant_id} não encontrado.",
        )

    token = participant.token or participant.session_id
    access_info = create_participant_access_payload(token=token)

    return ParticipantWithQRCodeResponse(
        id=participant.id,
        name=participant.name,
        session_id=participant.session_id,
        token=token,
        is_active=participant.is_active,
        created_at=participant.created_at,
        mobile_url=access_info["mobile_url"],
        qr_code_base64=access_info["qr_code_base64"],
    )


@router.put(
    "/participants/{participant_id}",
    response_model=ParticipantRead,
    summary="Atualiza dados de um participante",
)
async def update_participant(
    participant_id: int,
    payload: ParticipantUpdate,
    db: Session = Depends(get_db),
):
    participant = db.query(Participant).filter(Participant.id == participant_id).first()
    if not participant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Participante com ID {participant_id} não encontrado.",
        )

    if payload.name is not None and payload.name.strip():
        participant.name = payload.name.strip()
    if payload.is_active is not None:
        participant.is_active = payload.is_active

    db.commit()
    db.refresh(participant)

    # Notifica telão e participantes conectados
    leaderboard = calculate_leaderboard(db)
    await ws_manager.broadcast("LEADERBOARD_UPDATED", {"leaderboard": leaderboard})
    await ws_manager.broadcast("QUEUE_UPDATED", {"action": "participant_updated", "participant_id": participant_id})
    return participant


@router.delete(
    "/participants/{participant_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Exclui um participante e seus dados associados",
)
async def delete_participant(
    participant_id: int,
    db: Session = Depends(get_db),
):
    participant = db.query(Participant).filter(Participant.id == participant_id).first()
    if not participant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Participante com ID {participant_id} não encontrado.",
        )

    db.delete(participant)
    db.commit()

    # Notifica telão e participantes conectados
    leaderboard = calculate_leaderboard(db)
    await ws_manager.broadcast("LEADERBOARD_UPDATED", {"leaderboard": leaderboard})
    await ws_manager.broadcast("QUEUE_UPDATED", {"action": "participant_deleted", "participant_id": participant_id})
    return None


# ==========================================
# 2. CRUD de Músicas (/tracks)
# ==========================================
class CoverUploadBase64Request(BaseModel):
    image_base64: str
    filename: Optional[str] = "cover.jpg"


@router.get("/tracks", response_model=List[Dict[str, Any]], summary="Lista músicas cadastradas")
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
    tracks = query.order_by(Track.artist.asc(), Track.title.asc()).all()
    results = []
    for t in tracks:
        item = TrackRead.model_validate(t).model_dump()
        item["streaming_url"] = resolve_media_url(t)
        item["cover_url"] = resolve_cover_url(t)
        results.append(item)
    return results


@router.get("/tracks/{track_id}", response_model=Dict[str, Any], summary="Obtém detalhes de uma música")
def get_track_detail(track_id: int, db: Session = Depends(get_db)):
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Música não encontrada.")

    data = TrackRead.model_validate(track).model_dump()
    data["streaming_url"] = resolve_media_url(track)
    data["cover_url"] = resolve_cover_url(track)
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
        cover_image_url=payload.cover_image_url,
        lyrics_lrc=payload.lyrics_lrc,
        duration=payload.duration,
    )
    db.add(track)
    db.commit()
    db.refresh(track)

    response = TrackRead.model_validate(track).model_dump()
    response["streaming_url"] = resolve_media_url(track)
    response["cover_url"] = resolve_cover_url(track)
    return response


@router.put("/tracks/{track_id}", response_model=Dict[str, Any], summary="Atualiza uma música")
async def update_track(track_id: int, payload: TrackUpdate, db: Session = Depends(get_db)):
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
    response["cover_url"] = resolve_cover_url(track)

    # Notifica participantes e telão sobre a atualização
    await ws_manager.broadcast("QUEUE_UPDATED", {"action": "track_updated", "track_id": track_id})

    # Se a música estiver sendo reproduzida no telão no momento, envia os dados atualizados
    current_playing = get_current_playing_track(db)
    if current_playing and current_playing.get("track", {}).get("id") == track_id:
        await ws_manager.broadcast("TRACK_STARTED", current_playing)

    return response


@router.delete("/tracks/{track_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Remove uma música")
async def delete_track(track_id: int, db: Session = Depends(get_db)):
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Música não encontrada.")

    had_playing = any(qi.status == QueueStatus.PLAYING.value for qi in track.queue_items)

    db.delete(track)
    db.commit()

    # Notifica telão e participantes conectados
    await ws_manager.broadcast("QUEUE_UPDATED", {"action": "track_deleted", "track_id": track_id})
    if had_playing:
        await ws_manager.broadcast("TRACK_FINISHED", {"track_id": track_id})

    return None


@router.post("/tracks/upload-cover-base64", summary="Faz upload de imagem de capa em base64 diretamente para o MinIO")
def upload_cover_base64(payload: CoverUploadBase64Request):
    try:
        raw_b64 = payload.image_base64
        content_type = "image/jpeg"
        if "," in raw_b64:
            header, raw_b64 = raw_b64.split(",", 1)
            if "image/png" in header:
                content_type = "image/png"
            elif "image/webp" in header:
                content_type = "image/webp"

        image_bytes = base64.b64decode(raw_b64)
        ext = "png" if "png" in content_type else "webp" if "webp" in content_type else "jpg"
        clean_name = "".join(c for c in (payload.filename or "cover") if c.isalnum() or c in "._-")
        object_name = f"covers/{uuid.uuid4().hex[:10]}_{clean_name}"
        if not object_name.endswith(f".{ext}"):
            object_name = f"{object_name}.{ext}"

        minio_service.client.put_object(
            bucket_name=minio_service.bucket_name,
            object_name=object_name,
            data=io.BytesIO(image_bytes),
            length=len(image_bytes),
            content_type=content_type,
        )
        media_url = f"/karaokeijo-media/{object_name}"
        return {
            "cover_path": media_url,
            "cover_url": media_url,
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao salvar capa no storage: {e}",
        )


@router.get("/artwork/search", summary="Busca capas de álbum em alta resolução online")
async def search_artwork(
    title: str = Query(..., description="Título da música"),
    artist: str = Query(..., description="Artista"),
):
    query = f"{artist} {title}".strip()
    url = "https://itunes.apple.com/search"
    headers = {"User-Agent": "Karaokeijo/1.0"}
    async with httpx.AsyncClient(timeout=8.0, headers=headers) as client:
        try:
            resp = await client.get(url, params={"term": query, "entity": "song", "limit": 6})
            if resp.status_code == 200:
                data = resp.json()
                results = []
                for item in data.get("results", []):
                    art = item.get("artworkUrl100", "")
                    art_hi_res = art.replace("100x100bb.jpg", "600x600bb.jpg") if art else art
                    results.append({
                        "title": item.get("trackName"),
                        "artist": item.get("artistName"),
                        "album": item.get("collectionName"),
                        "artwork_url": art_hi_res,
                        "thumbnail_url": art,
                    })
                return {"results": results}
        except Exception as e:
            return {"results": [], "error": str(e)}
    return {"results": []}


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
