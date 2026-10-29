from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field
from app.models.models import MediaType, QueueStatus, SelectionMode


# ==========================================
# Participant Schemas
# ==========================================
class ParticipantBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=100, description="Nome do participante")
    session_id: str = Field(..., min_length=1, max_length=128, description="Identificador único da sessão/dispositivo")
    token: Optional[str] = Field(None, max_length=256, description="Token de autenticação/acesso se aplicável")
    is_active: bool = Field(True, description="Se o participante está ativo na sessão")


class ParticipantCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    session_id: str = Field(..., min_length=1, max_length=128)
    token: Optional[str] = Field(None, max_length=256)


class ParticipantUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    is_active: Optional[bool] = None


class ParticipantRead(ParticipantBase):
    id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# Track Schemas
# ==========================================
class TrackBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=255, description="Título da música")
    artist: str = Field(..., min_length=1, max_length=255, description="Artista ou banda")
    media_type: MediaType = Field(default=MediaType.LOCAL_AUDIO, description="Tipo de mídia ('local_audio', 'local_video', 'youtube')")
    media_path_or_url: str = Field(..., description="Caminho relativo no MinIO ou URL do YouTube")
    cover_image_url: Optional[str] = Field(None, description="URL ou caminho no MinIO da imagem de arte/capa da música")
    lyrics_lrc: Optional[str] = Field(None, description="Conteúdo de letra LRC sincronizada ou caminho do arquivo")
    duration: Optional[float] = Field(None, ge=0, description="Duração em segundos")


class TrackCreate(TrackBase):
    pass


class TrackUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    artist: Optional[str] = Field(None, min_length=1, max_length=255)
    media_type: Optional[MediaType] = None
    media_path_or_url: Optional[str] = None
    cover_image_url: Optional[str] = None
    lyrics_lrc: Optional[str] = None
    duration: Optional[float] = Field(None, ge=0)


class TrackRead(TrackBase):
    id: int
    cover_url: Optional[str] = None
    streaming_url: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# Playlist & PlaylistTrack Schemas
# ==========================================
class PlaylistTrackBase(BaseModel):
    track_id: int
    order: int = Field(0, ge=0)


class PlaylistTrackCreate(PlaylistTrackBase):
    pass


class PlaylistTrackRead(PlaylistTrackBase):
    id: int
    playlist_id: int
    track: Optional[TrackRead] = None

    model_config = ConfigDict(from_attributes=True)


class PlaylistBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=150, description="Nome da playlist")


class PlaylistCreate(PlaylistBase):
    pass


class PlaylistRead(PlaylistBase):
    id: int
    created_at: datetime
    tracks: List[PlaylistTrackRead] = []

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# QueueItem Schemas
# ==========================================
class QueueItemBase(BaseModel):
    participant_id: int
    track_id: int
    status: QueueStatus = Field(default=QueueStatus.PENDING)


class QueueItemCreate(BaseModel):
    participant_id: int
    track_id: int


class QueueItemUpdate(BaseModel):
    status: QueueStatus


class QueueItemRead(BaseModel):
    id: int
    participant_id: int
    track_id: int
    status: QueueStatus
    added_at: datetime
    participant: Optional[ParticipantRead] = None
    track: Optional[TrackRead] = None

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# Score Schemas
# ==========================================
class ScoreBase(BaseModel):
    queue_item_id: int
    participant_id: int = Field(..., description="ID do participante avaliador")
    score_value: float = Field(..., ge=0.0, le=100.0, description="Nota de 0 a 100")


class ScoreCreate(ScoreBase):
    pass


class ScoreRead(ScoreBase):
    id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# SessionSetting Schemas
# ==========================================
class SessionSettingBase(BaseModel):
    selection_mode: SelectionMode = Field(
        default=SelectionMode.RANDOM, description="Modo de seleção ('random' ou 'voting')"
    )
    is_voting_active: bool = Field(False, description="Indica se a votação de músicas está aberta")


class SessionSettingCreate(SessionSettingBase):
    pass


class SessionSettingUpdate(BaseModel):
    selection_mode: Optional[SelectionMode] = None
    is_voting_active: Optional[bool] = None


class SessionSettingRead(SessionSettingBase):
    id: int

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# Vote Schemas
# ==========================================
class VoteBase(BaseModel):
    queue_item_id: int
    participant_id: int


class VoteCreate(VoteBase):
    pass


class VoteRead(VoteBase):
    id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# MinIO Helper Schemas
# ==========================================
class PresignedUrlRequest(BaseModel):
    object_name: str = Field(..., description="Nome/caminho do arquivo no bucket MinIO")
    expires_seconds: Optional[int] = Field(3600, ge=60, le=86400, description="Tempo de expiração da URL em segundos")


class PresignedUrlResponse(BaseModel):
    url: str
    object_name: str
    expires_in_seconds: int


# ==========================================
# Specialized Flow Schemas (Admin, Mobile & Player)
# ==========================================
class ParticipantWithQRCodeResponse(BaseModel):
    id: int
    name: str
    session_id: str
    token: str
    is_active: bool
    created_at: datetime
    mobile_url: str
    qr_code_base64: str

    model_config = ConfigDict(from_attributes=True)


class LRCLIBLookupRequest(BaseModel):
    track_name: str = Field(..., description="Nome da música")
    artist_name: str = Field(..., description="Nome do artista")
    album_name: Optional[str] = Field(None, description="Nome do álbum (opcional)")
    duration: Optional[float] = Field(None, description="Duração em segundos (opcional)")


class LRCLIBLookupResponse(BaseModel):
    synced_lyrics: Optional[str] = None
    plain_lyrics: Optional[str] = None
    duration: Optional[int] = None
    instrumental: bool = False
    source: str


class AddToQueueRequest(BaseModel):
    track_id: int = Field(..., description="ID da música a ser adicionada na fila")


class VoteRequest(BaseModel):
    queue_item_id: int = Field(..., description="ID da música candidata na fila de votação")


class ScoreRequest(BaseModel):
    score_value: float = Field(..., ge=0.0, le=100.0, description="Nota da apresentação entre 0 e 100")
    queue_item_id: Optional[int] = Field(None, description="ID do item da fila sendo avaliado (opcional; padrão é a música atual)")


class LeaderboardItem(BaseModel):
    rank: int
    participant_id: int
    name: str
    is_active: bool
    songs_performed: int
    total_evaluations: int
    average_score: float
    total_points: float

