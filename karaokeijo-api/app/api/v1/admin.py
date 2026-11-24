import asyncio
import base64
import io
import os
import re
import uuid
import httpx
from pydantic import BaseModel
from typing import Any, Dict, List, Optional
from datetime import timedelta
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session
from app.api.deps import PrincipalUser, get_tenant_owner_id, require_active_subscription
from app.core.config import settings
from app.core.database import get_db
from app.core.minio_client import build_track_object_key, get_track_storage_prefix, minio_service
from app.core.websocket_manager import ws_manager
from app.models.models import (
    GameSession,
    MediaType,
    Participant,
    QueueStatus,
    QuizDifficulty,
    QuizQuestion,
    SelectionMode,
    SessionSetting,
    Track,
)
from app.schemas.schemas import (
    ExternalQuizFetchRequest,
    ExternalQuizFetchResponse,
    GameSessionCreate,
    GameSessionRead,
    LRCLIBLookupResponse,
    ParticipantCreate,
    ParticipantRead,
    ParticipantUpdate,
    ParticipantWithQRCodeResponse,
    QuizQuestionCreate,
    QuizQuestionRead,
    QuizQuestionUpdate,
    SessionSettingRead,
    SessionSettingUpdate,
    TrackCreate,
    TrackRead,
    TrackUpdate,
    FileCategory,
    MediaConfirmUploadRequest,
    MediaFoldersResponse,
    MediaUploadRequest,
    MediaUploadResponse,
    QuizTranslateRequest,
    QuizTranslateResponse,
    QuizCategoryItem,
    QuizStoredCategoryItem,
    QuizAICorrectRequest,
    QuizAICorrectResponse,
    QuizBatchAICleanRequest,
    QuizBatchAICleanResponse,
    QuizComparisonItem,
    QuizQuestionInput,
    QuizQuestionOutput,
)
from app.services.translation_service import (
    OPENTDB_CATEGORIES,
    translate_stored_questions,
)
from app.services.quiz_ai_service import (
    check_ai_api_key,
    review_quiz_questions,
)
from app.services.game_service import (
    configure_game_session,
    fetch_external_quiz_questions,
    get_or_create_game_session,
)
from app.services.lrclib_service import lrclib_service
from app.services.player_service import (
    calculate_leaderboard,
    get_current_playing_track,
    get_or_create_settings,
    resolve_cover_url,
    resolve_media_url,
)
from app.services.qrcode_service import (
    create_participant_access_payload,
    generate_secure_token,
)

router = APIRouter(
    prefix="/api/admin",
    tags=["Admin"],
    dependencies=[Depends(require_active_subscription)],
)


def _apply_track_catalog_filter(query, owner_id):
    """Filtra catálogo híbrido: músicas públicas licenciadas + músicas privadas do tenant."""
    if owner_id is not None:
        return query.filter(or_(Track.is_public_library == True, Track.owner_id == owner_id))
    return query.filter(or_(Track.is_public_library == True, Track.owner_id.is_(None)))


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
    current_user: PrincipalUser = Depends(require_active_subscription),
):
    """
    Cadastra um novo participante, gera um token único e seguro,
    e retorna o payload com a imagem em Base64 do QR Code para a interface mobile.
    """
    owner_id = get_tenant_owner_id(current_user)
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
        owner_id=owner_id,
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
    current_user: PrincipalUser = Depends(require_active_subscription),
):
    owner_id = get_tenant_owner_id(current_user)
    query = db.query(Participant)
    if owner_id is not None:
        query = query.filter(Participant.owner_id == owner_id)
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


@router.get("/tracks", response_model=List[Dict[str, Any]], summary="Lista músicas cadastradas (catálogo híbrido)")
def list_tracks(
    q: Optional[str] = Query(None, description="Filtro por título ou artista"),
    media_type: Optional[MediaType] = None,
    db: Session = Depends(get_db),
    current_user: PrincipalUser = Depends(require_active_subscription),
):
    owner_id = get_tenant_owner_id(current_user)
    query = _apply_track_catalog_filter(db.query(Track), owner_id)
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
def get_track_detail(
    track_id: int,
    db: Session = Depends(get_db),
    current_user: PrincipalUser = Depends(require_active_subscription),
):
    owner_id = get_tenant_owner_id(current_user)
    track = _apply_track_catalog_filter(db.query(Track), owner_id).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Música não encontrada.")

    data = TrackRead.model_validate(track).model_dump()
    data["streaming_url"] = resolve_media_url(track)
    data["cover_url"] = resolve_cover_url(track)
    return data


@router.post("/tracks", response_model=Dict[str, Any], status_code=status.HTTP_201_CREATED, summary="Cadastra nova música")
def create_track(
    payload: TrackCreate,
    db: Session = Depends(get_db),
    current_user: PrincipalUser = Depends(require_active_subscription),
):
    """
    Cadastra uma faixa no catálogo híbrido.
    - Assinantes comuns criam faixas privadas associadas ao seu owner_id.
    - Superadmins podem cadastrar faixas na biblioteca pública (is_public_library=True, owner_id=None).
    """
    owner_id = get_tenant_owner_id(current_user)
    is_public = bool(payload.is_public_library and getattr(current_user, "is_superadmin", False))
    effective_owner_id = None if is_public else owner_id

    track = Track(
        owner_id=effective_owner_id,
        is_public_library=is_public,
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


# ==========================================
# 5. Gestão de Perguntas de Quiz (/quiz)
# ==========================================
@router.get("/quiz", response_model=List[QuizQuestionRead], summary="Lista perguntas de quiz com filtros e paginação")
def list_quiz_questions(
    q: Optional[str] = Query(None, description="Busca por texto no enunciado"),
    category: Optional[str] = Query(None, description="Filtrar por categoria"),
    difficulty: Optional[str] = Query(None, description="Filtrar por dificuldade ('easy', 'medium', 'hard')"),
    is_manual: Optional[bool] = Query(None, description="Filtrar perguntas manuais ou automáticas"),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: PrincipalUser = Depends(require_active_subscription),
):
    """Retorna perguntas globais do sistema + perguntas privadas do assinante."""
    owner_id = get_tenant_owner_id(current_user)
    query = db.query(QuizQuestion)
    if owner_id is not None:
        query = query.filter(or_(QuizQuestion.owner_id.is_(None), QuizQuestion.owner_id == owner_id))
    if q:
        query = query.filter(QuizQuestion.question.ilike(f"%{q.strip()}%"))
    if category:
        clean_cat = category.strip()
        search_terms = {clean_cat}
        for opentdb_cat in OPENTDB_CATEGORIES:
            if (
                clean_cat.lower() == opentdb_cat["id"].lower()
                or clean_cat.lower() == opentdb_cat["name_pt"].lower()
                or clean_cat.lower() == opentdb_cat["name_en"].lower()
            ):
                search_terms.add(opentdb_cat["name_pt"])
                search_terms.add(opentdb_cat["name_en"])
                if ":" in opentdb_cat["name_en"]:
                    search_terms.add(opentdb_cat["name_en"].split(":", 1)[1].strip())
                if ":" in opentdb_cat["name_pt"]:
                    search_terms.add(opentdb_cat["name_pt"].split(":", 1)[1].strip())
                break

        query = query.filter(
            or_(*[QuizQuestion.category.ilike(f"%{term}%") for term in search_terms])
        )
    if difficulty:
        query = query.filter(QuizQuestion.difficulty == difficulty.lower())
    if is_manual is not None:
        query = query.filter(QuizQuestion.is_manual == is_manual)

    return query.order_by(QuizQuestion.id.desc()).offset(skip).limit(limit).all()


@router.post(
    "/quiz",
    response_model=QuizQuestionRead,
    status_code=status.HTTP_201_CREATED,
    summary="Cadastra manualmente uma pergunta de quiz",
)
def create_quiz_question(
    payload: QuizQuestionCreate,
    db: Session = Depends(get_db),
    current_user: PrincipalUser = Depends(require_active_subscription),
):
    """
    Cria uma nova questão de quiz manual contendo enunciado, exatamente 4 alternativas
    e o índice da resposta correta (0 a 3).
    """
    owner_id = get_tenant_owner_id(current_user)
    question = QuizQuestion(
        owner_id=owner_id,
        question=payload.question.strip(),
        options=payload.options,
        correct_option_index=payload.correct_option_index,
        difficulty=payload.difficulty,
        category=payload.category,
        is_manual=True,
    )
    db.add(question)
    db.commit()
    db.refresh(question)
    return question


@router.get(
    "/quiz/categories",
    response_model=List[QuizCategoryItem],
    summary="Lista as categorias disponíveis da Open Trivia DB (OpenTDB) com nomes em português",
)
def get_quiz_categories():
    """Retorna o catálogo de temas/categorias disponíveis para importação da OpenTDB."""
    return [QuizCategoryItem(**cat) for cat in OPENTDB_CATEGORIES]


@router.get(
    "/quiz/stored-categories",
    response_model=List[QuizStoredCategoryItem],
    summary="Lista categorias distintas existentes no banco de dados com a contagem de perguntas",
)
def get_stored_quiz_categories(db: Session = Depends(get_db)):
    """Retorna todas as categorias presentes nas perguntas cadastradas no banco de dados com o número de perguntas."""
    rows = (
        db.query(QuizQuestion.category, func.count(QuizQuestion.id))
        .group_by(QuizQuestion.category)
        .order_by(func.count(QuizQuestion.id).desc(), QuizQuestion.category.asc())
        .all()
    )
    return [QuizStoredCategoryItem(category=row[0], count=int(row[1])) for row in rows if row[0]]


@router.get("/quiz/{question_id}", response_model=QuizQuestionRead, summary="Obtém detalhes de uma pergunta")
def get_quiz_question(question_id: int, db: Session = Depends(get_db)):
    """Retorna os dados completos de uma pergunta de quiz pelo seu ID."""
    question = db.query(QuizQuestion).filter(QuizQuestion.id == question_id).first()
    if not question:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pergunta de quiz não encontrada.",
        )
    return question


@router.put("/quiz/{question_id}", response_model=QuizQuestionRead, summary="Atualiza uma pergunta de quiz")
def update_quiz_question(
    question_id: int,
    payload: QuizQuestionUpdate,
    db: Session = Depends(get_db),
):
    """Atualiza enunciado, alternativas, resposta correta, categoria ou dificuldade."""
    question = db.query(QuizQuestion).filter(QuizQuestion.id == question_id).first()
    if not question:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pergunta de quiz não encontrada.",
        )

    if payload.question is not None:
        question.question = payload.question.strip()
    if payload.options is not None:
        question.options = payload.options
    if payload.correct_option_index is not None:
        question.correct_option_index = payload.correct_option_index
    if payload.difficulty is not None:
        question.difficulty = payload.difficulty
    if payload.category is not None:
        question.category = payload.category
    if payload.is_manual is not None:
        question.is_manual = payload.is_manual

    db.commit()
    db.refresh(question)
    return question


@router.delete("/quiz/{question_id}", status_code=status.HTTP_200_OK, summary="Exclui uma pergunta de quiz")
def delete_quiz_question(question_id: int, db: Session = Depends(get_db)):
    """Remove uma pergunta do banco de dados SQLite."""
    question = db.query(QuizQuestion).filter(QuizQuestion.id == question_id).first()
    if not question:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pergunta de quiz não encontrada.",
        )

    db.delete(question)
    db.commit()
    return {"message": "Pergunta excluída com sucesso.", "question_id": question_id}


@router.post(
    "/quiz/fetch-external",
    response_model=ExternalQuizFetchResponse,
    summary="Consome API externa pública e salva perguntas no SQLite com is_manual=False e tradução automática",
)
async def fetch_external_questions(
    payload: Optional[ExternalQuizFetchRequest] = None,
    amount: int = Query(10, ge=1, le=50, description="Quantidade se payload não fornecido"),
    db: Session = Depends(get_db),
):
    """
    Consome perguntas da Open Trivia DB na categoria selecionada,
    com tradução automática assíncrona (GoogleTranslator / fallback resiliente),
    decodifica entidades HTML, formata e salva localmente no SQLite com is_manual=False.
    """
    req_amount = payload.amount if payload else amount
    req_category = payload.category if payload else None
    req_difficulty = payload.difficulty if payload else None
    req_translate = payload.translate if payload else True
    req_target_lang = payload.target_lang if payload else "pt"

    return await fetch_external_quiz_questions(
        db=db,
        amount=req_amount,
        category=req_category,
        difficulty=req_difficulty,
        translate=req_translate,
        target_lang=req_target_lang,
    )


@router.post(
    "/quiz/translate",
    response_model=QuizTranslateResponse,
    summary="Traduz em lote questões já cadastradas no banco de dados SQLite para o idioma desejado",
)
async def translate_existing_quiz_questions(
    payload: QuizTranslateRequest,
    db: Session = Depends(get_db),
):
    """
    Permite traduzir assincronamente as perguntas já existentes no banco de dados SQLite
    em lotes controlados com proteção contra rate-limiting.
    """
    result = await translate_stored_questions(
        db=db,
        target_lang=payload.target_lang,
        source_lang=payload.source_lang,
        question_ids=payload.question_ids,
        batch_size=payload.batch_size,
    )

    questions_read = [QuizQuestionRead.model_validate(q) for q in result["questions"]]
    return QuizTranslateResponse(
        translated_count=result["translated_count"],
        target_lang=result["target_lang"],
        message=result["message"],
        questions=questions_read,
    )


# ------------------------------------------
# Revisão e Correção Inteligente por IA
# ------------------------------------------
@router.post(
    "/quiz/ai-correct",
    response_model=QuizAICorrectResponse,
    summary="Revisão inteligente de perguntas de quiz por IA com preview comparativo",
)
async def ai_correct_quiz(
    payload: QuizAICorrectRequest,
    auto_apply: Optional[bool] = Query(
        None, description="Se fornecido via query parameter, sobrescreve a flag auto_apply do corpo JSON"
    ),
    db: Session = Depends(get_db),
):
    """
    Submete perguntas de quiz a um modelo de Inteligência Artificial para correção cultural e linguística
    (EN -> PT-BR), preservando estritamente nomes próprios de bandas, artistas, títulos de músicas, álbuns
    e mantendo o gabarito.

    - Recebe uma lista de IDs salvos no banco SQLite ou os dados de uma questão avulsa.
    - Dispara a revisão pelo serviço de IA.
    - Retorna o preview comparativo (Antes vs Depois) ou já atualiza diretamente os registros no banco SQLite
      caso 'auto_apply' seja True.
    """
    check_ai_api_key()

    should_auto_apply = auto_apply if auto_apply is not None else payload.auto_apply

    inputs: List[QuizQuestionInput] = []
    db_records_map: Dict[int, QuizQuestion] = {}

    if payload.question_ids is not None:
        if len(payload.question_ids) == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A lista 'question_ids' foi fornecida vazia.",
            )
        db_questions = (
            db.query(QuizQuestion)
            .filter(QuizQuestion.id.in_(payload.question_ids))
            .all()
        )
        if not db_questions:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Nenhuma pergunta de quiz foi encontrada para os IDs informados.",
            )

        for q in db_questions:
            db_records_map[q.id] = q
            opts = q.options if isinstance(q.options, list) else []
            inputs.append(
                QuizQuestionInput(
                    id=q.id,
                    question=q.question,
                    options=opts,
                    correct_option_index=q.correct_option_index,
                    category=q.category,
                    difficulty=q.difficulty,
                )
            )

    elif payload.single_question is not None:
        inputs.append(payload.single_question)
        if payload.single_question.id:
            existing = (
                db.query(QuizQuestion)
                .filter(QuizQuestion.id == payload.single_question.id)
                .first()
            )
            if existing:
                db_records_map[existing.id] = existing

    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="É obrigatório fornecer 'question_ids' ou 'single_question' no payload.",
        )

    # Dispara a revisão pelo serviço de IA
    reviewed_outputs = await review_quiz_questions(inputs)

    items: List[QuizComparisonItem] = []
    outputs_by_id = {out.id: out for out in reviewed_outputs if out.id is not None}

    for idx, inp in enumerate(inputs):
        matched_out = None
        if inp.id is not None and inp.id in outputs_by_id:
            matched_out = outputs_by_id[inp.id]
        elif idx < len(reviewed_outputs):
            matched_out = reviewed_outputs[idx]

        if not matched_out:
            continue

        applied = False

        if should_auto_apply:
            if inp.id is not None and inp.id in db_records_map:
                record = db_records_map[inp.id]
                record.question = matched_out.question
                record.options = matched_out.options
                record.correct_option_index = matched_out.correct_option_index
                if matched_out.category:
                    record.category = matched_out.category
                record.ai_reviewed = True
                applied = True
            elif payload.single_question is not None and inp.id is None:
                # Questão avulsa nova gravada no banco
                new_q = QuizQuestion(
                    question=matched_out.question,
                    options=matched_out.options,
                    correct_option_index=matched_out.correct_option_index,
                    difficulty=inp.difficulty or QuizDifficulty.MEDIUM.value,
                    category=matched_out.category or inp.category or "geral",
                    is_manual=True,
                    ai_reviewed=True,
                )
                db.add(new_q)
                db.commit()
                db.refresh(new_q)
                matched_out.id = new_q.id
                applied = True

        items.append(
            QuizComparisonItem(
                id=matched_out.id or inp.id,
                applied=applied,
                before=inp,
                after=matched_out,
            )
        )

    if should_auto_apply:
        db.commit()
        msg = f"{len(items)} pergunta(s) revisada(s) e atualizada(s) no banco de dados SQLite com sucesso."
    else:
        msg = f"{len(items)} pergunta(s) revisada(s) com sucesso (modo pré-visualização, alterações não persistidas)."

    return QuizAICorrectResponse(
        success=True,
        auto_applied=should_auto_apply,
        total_processed=len(items),
        items=items,
        message=msg,
    )


@router.post(
    "/quiz/batch-ai-clean",
    response_model=QuizBatchAICleanResponse,
    summary="Limpeza e revisão em lote por IA de perguntas externas não revisadas",
)
async def batch_ai_clean_quiz_questions(
    payload: Optional[QuizBatchAICleanRequest] = None,
    batch_size: int = Query(5, ge=1, le=20, description="Tamanho de cada lote enviado à IA se payload não fornecido"),
    max_questions: Optional[int] = Query(None, ge=1, le=200, description="Limite máximo total se payload não fornecido"),
    db: Session = Depends(get_db),
):
    """
    Processa em lotes (batching) todas as questões cadastradas via API externa (is_manual=False)
    que ainda não tenham sido marcadas como revisadas por IA (ai_reviewed=False).

    Aplica as diretrizes para sanar traduções literais e preservação de termos musicais/culturais,
    atualizando os registros e marcando a flag ai_reviewed=True no SQLite.
    """
    check_ai_api_key()

    req_batch_size = payload.batch_size if payload else batch_size
    req_max_questions = payload.max_questions if payload else max_questions
    req_delay = payload.delay_between_batches if payload else 0.5

    query = (
        db.query(QuizQuestion)
        .filter(QuizQuestion.is_manual == False, QuizQuestion.ai_reviewed == False)
        .order_by(QuizQuestion.id.asc())
    )

    total_unreviewed = query.count()

    if total_unreviewed == 0:
        return QuizBatchAICleanResponse(
            total_found=0,
            total_cleaned=0,
            remaining_unreviewed=0,
            message="Nenhuma pergunta de API externa pendente de revisão por IA encontrada no banco.",
            items=[],
        )

    questions_to_process = query.limit(req_max_questions).all() if req_max_questions else query.all()

    cleaned_items: List[QuizComparisonItem] = []

    # Processamento em lotes controlados
    for start_idx in range(0, len(questions_to_process), req_batch_size):
        chunk = questions_to_process[start_idx : start_idx + req_batch_size]

        chunk_inputs: List[QuizQuestionInput] = [
            QuizQuestionInput(
                id=q.id,
                question=q.question,
                options=q.options if isinstance(q.options, list) else [],
                correct_option_index=q.correct_option_index,
                category=q.category,
                difficulty=q.difficulty,
            )
            for q in chunk
        ]

        reviewed_outputs = await review_quiz_questions(chunk_inputs)
        outputs_by_id = {out.id: out for out in reviewed_outputs if out.id is not None}

        for idx, q_record in enumerate(chunk):
            matched_out = outputs_by_id.get(q_record.id)
            if not matched_out and idx < len(reviewed_outputs):
                matched_out = reviewed_outputs[idx]

            if matched_out:
                before_inp = chunk_inputs[idx]
                q_record.question = matched_out.question
                q_record.options = matched_out.options
                q_record.correct_option_index = matched_out.correct_option_index
                if matched_out.category:
                    q_record.category = matched_out.category
                q_record.ai_reviewed = True

                cleaned_items.append(
                    QuizComparisonItem(
                        id=q_record.id,
                        applied=True,
                        before=before_inp,
                        after=matched_out,
                    )
                )

        db.commit()

        # Delay entre lotes para respeitar rate limit do provedor
        if start_idx + req_batch_size < len(questions_to_process) and req_delay > 0:
            await asyncio.sleep(req_delay)

    remaining_count = (
        db.query(QuizQuestion)
        .filter(QuizQuestion.is_manual == False, QuizQuestion.ai_reviewed == False)
        .count()
    )

    return QuizBatchAICleanResponse(
        total_found=total_unreviewed,
        total_cleaned=len(cleaned_items),
        remaining_unreviewed=remaining_count,
        message=f"{len(cleaned_items)} pergunta(s) externa(s) revisada(s) e limpa(s) por IA com sucesso.",
        items=cleaned_items,
    )


# ==========================================
# 6. Sessão de Jogo no Painel Admin (/game-session)
# ==========================================
@router.get("/game-session", response_model=GameSessionRead, summary="Consulta a sessão de jogo ativa")
def admin_get_game_session(db: Session = Depends(get_db)):
    """Retorna os dados da sessão de jogo ativa para o painel de controle administrativo."""
    return get_or_create_game_session(db)


@router.post("/game-session", response_model=GameSessionRead, summary="Configura ou reinicia a sessão de jogo")
async def admin_configure_game_session(
    payload: GameSessionCreate,
    reset_scores: bool = Query(False, description="Zera os placares acumulados dos participantes"),
    db: Session = Depends(get_db),
):
    """
    Define modo (Infinito/Campeonato), submodo, limite de músicas e reseta pontuações para novo torneio.
    """
    setting = get_or_create_settings(db)
    if payload.selection_mode:
        setting.selection_mode = payload.selection_mode.value
    db.commit()

    return await configure_game_session(
        db=db,
        game_mode=payload.game_mode.value,
        championship_submode=payload.championship_submode.value if payload.championship_submode else None,
        total_songs_limit=payload.total_songs_limit,
        selection_mode=payload.selection_mode.value,
        reset_scores=reset_scores,
    )


# ==========================================
# 7. Upload Direto de Mídia para MinIO (/media)
# ==========================================
def _sanitize_media_filename(filename: str) -> str:
    """Sanitiza o nome do arquivo preservando a extensão válida."""
    base, ext = os.path.splitext(filename)
    clean_base = re.sub(r"[^a-zA-Z0-9_\-]", "_", base).strip("._-")
    clean_ext = re.sub(r"[^a-zA-Z0-9.]", "", ext).lower()
    if not clean_base:
        clean_base = "media"
    return f"{clean_base}{clean_ext}"


def _sanitize_media_folder(folder: Optional[str]) -> str:
    """Normaliza e sanitiza a estrutura de pastas e subpastas para o MinIO."""
    if not folder or not folder.strip():
        return "geral"
    cleaned = folder.strip().replace("\\", "/")
    segments = [s.strip() for s in cleaned.split("/") if s.strip()]
    if not segments:
        return "geral"
    clean_segments = []
    for seg in segments:
        clean_s = re.sub(r"[^a-zA-Z0-9_\-.]", "_", seg).strip("._-")
        if clean_s:
            clean_segments.append(clean_s)
    return "/".join(clean_segments) if clean_segments else "geral"


@router.post(
    "/media/request-upload",
    response_model=MediaUploadResponse,
    summary="Gera URL pré-assinada para upload direto de arquivo de mídia no MinIO",
)
def request_media_upload(
    payload: MediaUploadRequest,
    current_user: PrincipalUser = Depends(require_active_subscription),
):
    """
    Recebe os metadados do arquivo para upload direto via HTTP PUT no MinIO:
    - Uploads privados de assinantes (SaaS): tenants/{owner_id}/tracks/{folder}/{file_category}/{uuid}_{filename}
    - Biblioteca pública (superadmin): shared/tracks/{folder}/{file_category}/{uuid}_{filename}
    - Modo Home local: tracks/{folder}/{file_category}/{uuid}_{filename}
    """
    try:
        sanitized_folder = _sanitize_media_folder(payload.folder)
        clean_filename = _sanitize_media_filename(payload.filename)
        file_uuid = uuid.uuid4().hex[:8]

        category_val = (
            payload.file_category.value
            if hasattr(payload.file_category, "value")
            else str(payload.file_category)
        ).lower()

        if category_val not in ("audio", "video", "lyrics"):
            ext = os.path.splitext(clean_filename)[1].lower()
            if ext in (".mp3", ".ogg", ".wav", ".m4a", ".flac"):
                category_val = "audio"
            elif ext in (".mp4", ".webm", ".mkv", ".avi", ".mov"):
                category_val = "video"
            elif ext in (".lrc", ".txt"):
                category_val = "lyrics"
            else:
                category_val = "audio"

        owner_id = get_tenant_owner_id(current_user)
        is_public = bool(payload.is_public_library and getattr(current_user, "is_superadmin", False))
        object_key = build_track_object_key(
            sanitized_folder=sanitized_folder,
            file_category=category_val,
            file_uuid=file_uuid,
            clean_filename=clean_filename,
            owner_id=owner_id,
            is_public_library=is_public,
        )
        expires_minutes = 15

        upload_url = minio_service.generate_presigned_upload_url(
            object_name=object_key,
            content_type=payload.content_type,
            expires_minutes=expires_minutes,
        )

        return MediaUploadResponse(
            upload_url=upload_url,
            object_key=object_key,
            expires_in_seconds=expires_minutes * 60,
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao requisitar upload para o MinIO: {str(e)}",
        )


@router.post(
    "/media/confirm-upload",
    response_model=Dict[str, Any],
    status_code=status.HTTP_201_CREATED,
    summary="Confirma o upload HTTP PUT concluído no MinIO e cataloga na tabela Track",
)
async def confirm_media_upload(
    payload: MediaConfirmUploadRequest,
    db: Session = Depends(get_db),
    current_user: PrincipalUser = Depends(require_active_subscription),
):
    """
    Valida a existência do arquivo enviado no MinIO (stat_object).
    Cria ou atualiza a faixa correspondente na tabela 'Track' do SQLite associando
    o caminho persistente e vinculando letra .lrc caso aplicável.
    """
    # 1. Valida existência no MinIO via stat_object
    try:
        minio_service.stat_object(payload.object_key)
    except Exception as e:
        err_msg = str(e).lower()
        if "nosuchkey" in err_msg or "notfound" in err_msg or "404" in err_msg:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"O objeto '{payload.object_key}' não foi localizado no MinIO após o upload.",
            )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao verificar o objeto no MinIO: {str(e)}",
        )

    # Identifica se é arquivo de letra sincronizada (.lrc)
    is_lrc = (
        payload.object_key.lower().endswith(".lrc")
        or "/lyrics/" in payload.object_key.lower()
    )

    lyrics_content: Optional[str] = None
    if is_lrc:
        try:
            obj_data = minio_service.client.get_object(
                bucket_name=minio_service.bucket_name,
                object_name=payload.object_key,
            )
            lyrics_content = obj_data.read().decode("utf-8", errors="replace")
        except Exception:
            lyrics_content = None

    # Tenta obter título e artista do payload ou deduzir do nome do arquivo
    clean_title = (payload.title or "").strip()
    clean_artist = (payload.artist or "").strip()

    if not clean_title or not clean_artist:
        base_name = os.path.basename(payload.object_key)
        if "_" in base_name:
            _, rem = base_name.split("_", 1)
        else:
            rem = base_name
        name_no_ext, _ = os.path.splitext(rem)

        if " - " in name_no_ext:
            parts = name_no_ext.split(" - ", 1)
            inferred_artist = parts[0].replace("_", " ").strip()
            inferred_title = parts[1].replace("_", " ").strip()
        else:
            inferred_artist = "Desconhecido"
            inferred_title = name_no_ext.replace("_", " ").strip()

        if not clean_title:
            clean_title = inferred_title or "Música Sem Título"
        if not clean_artist:
            clean_artist = inferred_artist or "Desconhecido"

    # Se for arquivo de letra (.lrc), busca associar à faixa correspondente
    if is_lrc:
        target_track: Optional[Track] = None
        if payload.track_id:
            target_track = db.query(Track).filter(Track.id == payload.track_id).first()

        if not target_track and clean_title and clean_artist:
            target_track = (
                db.query(Track)
                .filter(
                    func.lower(Track.title) == clean_title.lower(),
                    func.lower(Track.artist) == clean_artist.lower(),
                )
                .first()
            )

        if target_track:
            target_track.lyrics_lrc = lyrics_content or payload.object_key
            db.commit()
            db.refresh(target_track)

            await ws_manager.broadcast(
                "QUEUE_UPDATED", {"action": "track_updated", "track_id": target_track.id}
            )

            response = TrackRead.model_validate(target_track).model_dump()
            response["streaming_url"] = resolve_media_url(target_track)
            response["cover_url"] = resolve_cover_url(target_track)
            response["associated_track_id"] = target_track.id
            return response

    # Para arquivos de áudio/vídeo: cria a faixa ou atualiza se já existir
    media_type_val = (
        payload.media_type.value
        if hasattr(payload.media_type, "value")
        else (payload.media_type or MediaType.LOCAL_AUDIO.value)
    )

    existing_track = (
        db.query(Track).filter(Track.media_path_or_url == payload.object_key).first()
    )
    if existing_track:
        if clean_title:
            existing_track.title = clean_title
        if clean_artist:
            existing_track.artist = clean_artist
        if payload.duration is not None:
            existing_track.duration = payload.duration
        if lyrics_content:
            existing_track.lyrics_lrc = lyrics_content
        existing_track.media_type = media_type_val
        db.commit()
        db.refresh(existing_track)
        track = existing_track
        action = "track_updated"
    else:
        owner_id = get_tenant_owner_id(current_user)
        is_public = bool(
            (payload.is_public_library or payload.object_key.startswith("shared/tracks/"))
            and getattr(current_user, "is_superadmin", False)
        )
        track = Track(
            owner_id=None if is_public else owner_id,
            is_public_library=is_public,
            title=clean_title,
            artist=clean_artist,
            media_type=media_type_val,
            media_path_or_url=payload.object_key,
            duration=payload.duration,
            lyrics_lrc=lyrics_content if is_lrc else None,
            cover_image_url=None,
        )
        db.add(track)
        db.commit()
        db.refresh(track)
        action = "track_created"

    await ws_manager.broadcast("QUEUE_UPDATED", {"action": action, "track_id": track.id})

    response = TrackRead.model_validate(track).model_dump()
    response["streaming_url"] = resolve_media_url(track)
    response["cover_url"] = resolve_cover_url(track)
    response["object_key"] = payload.object_key
    return response


@router.get(
    "/media/folders",
    response_model=MediaFoldersResponse,
    summary="Lista as pastas/prefixos de mídias já existentes no MinIO e catalogadas no banco",
)
def list_media_folders(
    db: Session = Depends(get_db),
    current_user: PrincipalUser = Depends(require_active_subscription),
):
    """
    Retorna as pastas/prefixos catalogadas no banco e no MinIO
    (isoladas pelo prefixo do tenant + biblioteca pública).
    """
    owner_id = get_tenant_owner_id(current_user)
    folders_set = {"geral", "nacionais", "internacionais", "rock"}

    # 1. Pastas já catalogadas no banco
    try:
        tracks = _apply_track_catalog_filter(db.query(Track), owner_id).all()
        for t in tracks:
            path = (t.media_path_or_url or "").strip()
            if "tracks/" in path:
                rel = path.split("tracks/", 1)[1].lstrip("/")
                parts = rel.split("/")
                if len(parts) >= 1 and parts[0]:
                    folders_set.add(parts[0])
    except Exception:
        pass

    # 2. Pastas existentes no bucket do MinIO (tenant + shared)
    try:
        tenant_prefix = get_track_storage_prefix(owner_id=owner_id, is_public_library=False)
        for prefix in {tenant_prefix, "shared/tracks/"}:
            minio_folders = minio_service.list_folders(prefix=prefix)
            for f in minio_folders:
                if f:
                    folders_set.add(f)
    except Exception:
        pass

    sorted_folders = sorted(list(folders_set))
    if "geral" in sorted_folders:
        sorted_folders.remove("geral")
        sorted_folders.insert(0, "geral")

    return MediaFoldersResponse(folders=sorted_folders)



