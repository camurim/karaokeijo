from datetime import datetime
from typing import Any, Dict, List, Optional
import enum
import uuid
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from app.models.models import (
    ChampionshipSubmode,
    GameMode,
    GameState,
    MediaType,
    PlanType,
    QueueStatus,
    QuizDifficulty,
    SelectionMode,
    SubscriptionStatus,
)


# ==========================================
# WebSocket Event Types
# ==========================================
class WebSocketEventType(str, enum.Enum):
    STATE_CHANGE = "STATE_CHANGE"
    TRACK_STARTED = "TRACK_STARTED"
    OPEN_SCORING = "OPEN_SCORING"
    SCORE_RESULT = "SCORE_RESULT"
    QUIZ_QUESTION = "QUIZ_QUESTION"
    QUIZ_RESULT = "QUIZ_RESULT"
    GAME_OVER = "GAME_OVER"
    INITIAL_STATE = "INITIAL_STATE"
    SCORE_SUBMITTED = "SCORE_SUBMITTED"
    LEADERBOARD_UPDATED = "LEADERBOARD_UPDATED"
    VOTE_REGISTERED = "VOTE_REGISTERED"
    QUEUE_UPDATED = "QUEUE_UPDATED"
    SETTINGS_CHANGED = "SETTINGS_CHANGED"
    ERROR = "ERROR"


# ==========================================
# Participant Schemas
# ==========================================
class ParticipantBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=100, description="Nome do participante")
    session_id: Optional[str] = Field(None, max_length=128, description="Identificador único da sessão/dispositivo")
    token: Optional[str] = Field(None, max_length=256, description="Token de autenticação/acesso do participante")
    score_music: float = Field(0.0, description="Pontuação acumulada ou média musical")
    score_quiz: float = Field(0.0, description="Pontuação acumulada no quiz")
    bonus_consensus: float = Field(0.0, description="Bônus acumulado por aproximação da mediana (+2 por acerto)")
    total_score: float = Field(0.0, description="Pontuação total combinada")
    is_active: bool = Field(True, description="Se o participante está ativo na sessão")


class ParticipantCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    session_id: Optional[str] = Field(None, max_length=128)
    token: Optional[str] = Field(None, max_length=256)


class ParticipantUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    is_active: Optional[bool] = None
    score_music: Optional[float] = None
    score_quiz: Optional[float] = None
    bonus_consensus: Optional[float] = None
    total_score: Optional[float] = None


class ParticipantRead(BaseModel):
    id: int
    name: str
    session_id: str
    token: Optional[str] = None
    score_music: float = 0.0
    score_quiz: float = 0.0
    bonus_consensus: float = 0.0
    total_score: float = 0.0
    is_active: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# GameSession Schemas
# ==========================================
class GameSessionBase(BaseModel):
    game_mode: GameMode = Field(
        default=GameMode.INFINITE,
        description="Modo de jogo: 'infinite' ou 'championship'",
    )
    championship_submode: Optional[ChampionshipSubmode] = Field(
        None,
        description="Submodo do campeonato ('music_only', 'music_quiz') — nulo se modo infinito",
    )
    total_songs_limit: int = Field(
        default=10,
        ge=1,
        le=200,
        description="Quantidade limite de músicas para o campeonato",
    )
    songs_played_count: int = Field(
        default=0,
        ge=0,
        description="Contador de músicas já cantadas na sessão",
    )
    selection_mode: SelectionMode = Field(
        default=SelectionMode.RANDOM,
        description="Modo de escolha ('random' ou 'voting')",
    )
    state: GameState = Field(
        default=GameState.IDLE,
        description="Estado atual do jogo ('idle', 'song_selection', 'playing', 'scoring_song', 'quiz', 'game_over')",
    )
    is_active: bool = Field(True, description="Indica se a sessão está ativa")


class GameSessionCreate(BaseModel):
    game_mode: GameMode = Field(default=GameMode.INFINITE)
    championship_submode: Optional[ChampionshipSubmode] = None
    total_songs_limit: int = Field(default=10, ge=1, le=200)
    selection_mode: SelectionMode = Field(default=SelectionMode.RANDOM)

    @model_validator(mode="after")
    def validate_championship_submode(self) -> "GameSessionCreate":
        if self.game_mode == GameMode.CHAMPIONSHIP and self.championship_submode is None:
            self.championship_submode = ChampionshipSubmode.MUSIC_ONLY
        elif self.game_mode == GameMode.INFINITE:
            self.championship_submode = None
        return self


class GameSessionUpdate(BaseModel):
    is_active: Optional[bool] = None
    game_mode: Optional[GameMode] = None
    championship_submode: Optional[ChampionshipSubmode] = None
    total_songs_limit: Optional[int] = Field(None, ge=1, le=200)
    songs_played_count: Optional[int] = Field(None, ge=0)
    selection_mode: Optional[SelectionMode] = None
    state: Optional[GameState] = None
    current_track_id: Optional[int] = None
    current_queue_item_id: Optional[int] = None
    current_question_id: Optional[int] = None


class GameSessionRead(GameSessionBase):
    id: int
    current_track_id: Optional[int] = None
    current_queue_item_id: Optional[int] = None
    current_question_id: Optional[int] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# QuizQuestion Schemas
# ==========================================
class QuizQuestionBase(BaseModel):
    question: str = Field(..., min_length=3, description="Enunciado da pergunta de quiz")
    options: List[str] = Field(
        ...,
        min_length=4,
        max_length=4,
        description="Lista JSON contendo exatamente 4 alternativas",
    )
    correct_option_index: int = Field(
        ...,
        ge=0,
        le=3,
        description="Índice da alternativa correta (0 a 3)",
    )
    difficulty: str = Field(default=QuizDifficulty.MEDIUM.value, description="Dificuldade: easy, medium, hard")
    category: str = Field(default="geral", description="Categoria musical ou temática")
    is_manual: bool = Field(default=False, description="Indica se foi cadastrada manualmente")
    ai_reviewed: bool = Field(default=False, description="Indica se foi revisada por Inteligência Artificial")

    @field_validator("options")
    @classmethod
    def validate_options_length(cls, v: List[str]) -> List[str]:
        if len(v) != 4:
            raise ValueError("O quiz deve conter exatamente 4 alternativas.")
        for idx, opt in enumerate(v):
            if not opt or not str(opt).strip():
                raise ValueError(f"Alternativa {idx + 1} não pode ser vazia.")
        return [str(opt).strip() for opt in v]


class QuizQuestionCreate(QuizQuestionBase):
    pass


class QuizQuestionUpdate(BaseModel):
    question: Optional[str] = Field(None, min_length=3)
    options: Optional[List[str]] = Field(None, min_length=4, max_length=4)
    correct_option_index: Optional[int] = Field(None, ge=0, le=3)
    difficulty: Optional[str] = None
    category: Optional[str] = None
    is_manual: Optional[bool] = None
    ai_reviewed: Optional[bool] = None

    @field_validator("options")
    @classmethod
    def validate_options_length(cls, v: Optional[List[str]]) -> Optional[List[str]]:
        if v is not None:
            if len(v) != 4:
                raise ValueError("O quiz deve conter exatamente 4 alternativas.")
            for idx, opt in enumerate(v):
                if not opt or not str(opt).strip():
                    raise ValueError(f"Alternativa {idx + 1} não pode ser vazia.")
            return [str(opt).strip() for opt in v]
        return v


class QuizQuestionRead(QuizQuestionBase):
    id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class QuizQuestionPublic(BaseModel):
    """Schema público transmitido aos celulares e telão (oculta a resposta correta)."""
    id: int
    question: str
    options: List[str]
    difficulty: str
    category: str
    time_limit_seconds: int = 15

    model_config = ConfigDict(from_attributes=True)


# ==========================================
# QuizAnswer Schemas
# ==========================================
class QuizAnswerBase(BaseModel):
    session_id: int
    question_id: int
    participant_id: int
    selected_option_index: int = Field(..., ge=0, le=3)
    response_time_ms: Optional[float] = Field(None, ge=0)


class QuizAnswerCreate(BaseModel):
    question_id: int
    selected_option_index: int = Field(..., ge=0, le=3)
    response_time_ms: Optional[float] = Field(None, ge=0)


class QuizAnswerRead(BaseModel):
    id: int
    session_id: int
    question_id: int
    participant_id: int
    answered_at: datetime
    is_correct: bool
    selected_option_index: Optional[int] = None
    response_time_ms: Optional[float] = None
    points_awarded: float = 0.0

    model_config = ConfigDict(from_attributes=True)


class QuizAnswerSubmissionResult(BaseModel):
    status: str = Field(..., description="'winner', 'late', 'incorrect' ou 'error'")
    message: str
    points_awarded: float = 0.0
    is_correct: bool = False
    question_id: int
    winner_name: Optional[str] = None
    total_score: float = 0.0


class ExternalQuizFetchRequest(BaseModel):
    amount: int = Field(10, ge=1, le=50, description="Quantidade de perguntas a importar")
    category: Optional[str] = Field(None, description="Filtro opcional de categoria (ID numérico ou slug OpenTDB)")
    difficulty: Optional[str] = Field(None, description="easy, medium, hard")
    translate: bool = Field(True, description="Se True, traduz automaticamente as perguntas e opções")
    target_lang: str = Field("pt", description="Idioma de destino da tradução (ex: 'pt', 'es')")


class ExternalQuizFetchResponse(BaseModel):
    imported_count: int
    source: str
    message: str
    questions: List[QuizQuestionRead] = []


class QuizTranslateRequest(BaseModel):
    target_lang: str = Field("pt", description="Código do idioma de destino (ex: 'pt', 'es', 'en')")
    source_lang: str = Field("auto", description="Código do idioma de origem (ex: 'auto', 'en')")
    question_ids: Optional[List[int]] = Field(None, description="Lista opcional de IDs de perguntas para traduzir; se vazio, traduz todas")
    batch_size: int = Field(5, ge=1, le=25, description="Tamanho do lote de envio assíncrono controlado")


class QuizTranslateResponse(BaseModel):
    translated_count: int
    target_lang: str
    message: str
    questions: Optional[List[QuizQuestionRead]] = []


class QuizCategoryItem(BaseModel):
    id: str
    name_en: str
    name_pt: str


class QuizStoredCategoryItem(BaseModel):
    category: str
    count: int


# ==========================================
# Quiz AI Review & Correction Schemas
# ==========================================
class QuizQuestionInput(BaseModel):
    id: Optional[int] = Field(None, description="ID da questão no banco SQLite (se existente)")
    question: str = Field(..., min_length=3, description="Enunciado da pergunta a ser revisada")
    options: List[str] = Field(..., min_length=4, max_length=4, description="Exatamente 4 alternativas de resposta")
    correct_option_index: int = Field(..., ge=0, le=3, description="Índice da resposta correta (0 a 3)")
    original_question: Optional[str] = Field(None, description="Enunciado original em inglês (se disponível como contexto mestre)")
    original_options: Optional[List[str]] = Field(None, description="Alternativas originais em inglês (se disponíveis)")
    category: Optional[str] = Field(None, description="Categoria temática ou musical")
    difficulty: Optional[str] = Field(None, description="Dificuldade (easy, medium, hard)")

    @field_validator("options")
    @classmethod
    def validate_options_length(cls, v: List[str]) -> List[str]:
        if len(v) != 4:
            raise ValueError("O quiz deve conter exatamente 4 alternativas.")
        for idx, opt in enumerate(v):
            if not opt or not str(opt).strip():
                raise ValueError(f"Alternativa {idx + 1} não pode ser vazia.")
        return [str(opt).strip() for opt in v]


class QuizQuestionOutput(BaseModel):
    id: Optional[int] = Field(None, description="ID da questão correspondente")
    question: str = Field(..., min_length=3, description="Pergunta revisada e natural em Português do Brasil")
    options: List[str] = Field(..., min_length=4, max_length=4, description="Alternativas revisadas mantendo as posições originais")
    correct_option_index: int = Field(..., ge=0, le=3, description="Índice da resposta correta (inalterado em relação à entrada)")
    explanation: Optional[str] = Field(None, description="Breve justificativa das correções linguísticas e culturais realizadas")
    category: Optional[str] = Field(None, description="Categoria ajustada ou refinada em Português do Brasil")


class QuizReviewBatchResponse(BaseModel):
    reviewed_questions: List[QuizQuestionOutput] = Field(
        ..., description="Lista de questões após revisão cultural e linguística"
    )


class QuizComparisonItem(BaseModel):
    id: Optional[int] = None
    applied: bool = False
    before: QuizQuestionInput
    after: QuizQuestionOutput


class QuizAICorrectRequest(BaseModel):
    question_ids: Optional[List[int]] = Field(
        None, description="Lista opcional de IDs de questões já salvas no SQLite para revisar"
    )
    single_question: Optional[QuizQuestionInput] = Field(
        None, description="Dados de uma questão avulsa para revisar diretamente"
    )
    auto_apply: bool = Field(
        False, description="Se True, aplica e salva diretamente as alterações no banco SQLite"
    )


class QuizAICorrectResponse(BaseModel):
    success: bool = True
    auto_applied: bool
    total_processed: int
    items: List[QuizComparisonItem]
    message: str


class QuizBatchAICleanRequest(BaseModel):
    batch_size: int = Field(5, ge=1, le=20, description="Tamanho do lote por chamada à IA")
    max_questions: Optional[int] = Field(
        None, ge=1, le=200, description="Limite máximo total de questões a processar nesta requisição"
    )
    delay_between_batches: float = Field(
        0.5, ge=0.0, le=10.0, description="Delay em segundos entre chamadas de lotes sucessivos"
    )


class QuizBatchAICleanResponse(BaseModel):
    total_found: int = Field(..., description="Total de questões externas não revisadas encontradas")
    total_cleaned: int = Field(..., description="Total de questões revisadas e atualizadas com sucesso")
    remaining_unreviewed: int = Field(..., description="Total de questões que ainda permanecem sem revisão")
    message: str
    items: List[QuizComparisonItem] = Field(
        default_factory=list, description="Lista comparativa das alterações realizadas"
    )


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
    is_public_library: bool = Field(False, description="Se True (e owner_id=None), música licenciada disponível a todos os assinantes")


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
    is_public_library: Optional[bool] = None


class TrackRead(TrackBase):
    id: int
    owner_id: Optional[uuid.UUID] = None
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
# SessionSetting Schemas (Legacy Support)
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
# WebSocket Broadcast Payloads
# ==========================================
class WebSocketMessage(BaseModel):
    event: str
    data: Any = None


class StateChangePayload(BaseModel):
    previous_state: Optional[str] = None
    current_state: str
    session_id: int
    game_mode: str
    songs_played_count: int
    total_songs_limit: int
    details: Optional[Dict[str, Any]] = None


class TrackStartedPayload(BaseModel):
    queue_item_id: int
    track_id: int
    title: str
    artist: str
    media_type: str
    streaming_url: Optional[str] = None
    cover_url: Optional[str] = None
    lyrics_lrc: Optional[str] = None
    duration: Optional[float] = None
    singer: Dict[str, Any]


class OpenScoringPayload(BaseModel):
    queue_item_id: int
    track_id: int
    track_title: str
    artist: str
    singer_id: int
    singer_name: str
    min_score: float = 0.0
    max_score: float = 100.0
    duration_seconds: int = 30


class ConsensusWinner(BaseModel):
    participant_id: int
    name: str
    submitted_score: float
    diff_from_median: float
    bonus_awarded: float = 2.0


class ScoreResultPayload(BaseModel):
    queue_item_id: int
    track_title: str
    singer_id: int
    singer_name: str
    median_score: float
    total_evaluations: int
    raw_scores: List[float] = []
    consensus_bonus_winners: List[ConsensusWinner] = []
    bonus_points_awarded: float = 2.0
    timestamp: str


class QuizQuestionPayload(BaseModel):
    question_id: int
    question: str
    options: List[str]
    difficulty: str
    category: str
    time_limit_seconds: int = 15
    timestamp: str


class QuizResultPayload(BaseModel):
    question_id: int
    correct_option_index: int
    correct_option_text: str
    fastest_participant: Optional[Dict[str, Any]] = None
    scores_update: List[Dict[str, Any]]


class GameOverPayload(BaseModel):
    session_id: int
    champion: Dict[str, Any]
    podium: List[Dict[str, Any]]
    total_songs_played: int
    leaderboard: List[Dict[str, Any]]
    session_summary: Optional[Dict[str, Any]] = None


# ==========================================
# MinIO & Flow Schemas
# ==========================================
class PresignedUrlRequest(BaseModel):
    object_name: str = Field(..., description="Nome/caminho do arquivo no bucket MinIO")
    expires_seconds: Optional[int] = Field(3600, ge=60, le=86400, description="Tempo de expiração da URL em segundos")


class PresignedUrlResponse(BaseModel):
    url: str
    object_name: str
    expires_in_seconds: int


class ParticipantWithQRCodeResponse(BaseModel):
    id: int
    name: str
    session_id: str
    token: str
    score_music: float = 0.0
    score_quiz: float = 0.0
    bonus_consensus: float = 0.0
    total_score: float = 0.0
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
    score_music: float = 0.0
    score_quiz: float = 0.0
    bonus_consensus: float = 0.0
    total_points: float


# ==========================================
# Direct Media Upload Schemas (MinIO)
# ==========================================
class FileCategory(str, enum.Enum):
    AUDIO = "audio"
    VIDEO = "video"
    LYRICS = "lyrics"


class MediaUploadRequest(BaseModel):
    filename: str = Field(..., min_length=1, description="Nome do arquivo original (ex: 'musica.mp3')")
    content_type: str = Field(..., description="MIME content-type (ex: 'audio/mpeg', 'video/mp4')")
    folder: str = Field("geral", description="Pasta de destino (ex: 'nacionais', 'rock', 'geral' ou aninhada)")
    file_category: FileCategory = Field(FileCategory.AUDIO, description="Categoria do arquivo ('audio', 'video', 'lyrics')")
    is_public_library: bool = Field(False, description="Apenas superadmins: envia para shared/tracks/... como música pública licenciada")


class MediaUploadResponse(BaseModel):
    upload_url: str = Field(..., description="URL Pré-assinada HTTP PUT para upload direto no MinIO")
    object_key: str = Field(..., description="Caminho final normalizado do objeto no bucket")
    expires_in_seconds: int = Field(900, description="Tempo de expiração da URL em segundos (padrão 15 min)")


class MediaConfirmUploadRequest(BaseModel):
    object_key: str = Field(..., min_length=1, description="Chave do objeto gravado no MinIO")
    title: Optional[str] = Field(None, description="Título da música (se vazio, inferido do nome do arquivo)")
    artist: Optional[str] = Field(None, description="Artista da música (se vazio, inferido do nome do arquivo)")
    media_type: Optional[MediaType] = Field(MediaType.LOCAL_AUDIO, description="Tipo de mídia ('local_audio' ou 'local_video')")
    duration: Optional[float] = Field(None, description="Duração da faixa em segundos (opcional)")
    folder: Optional[str] = Field(None, description="Pasta/categoria onde foi alocada")
    track_id: Optional[int] = Field(None, description="ID opcional de uma faixa existente para vincular letra .lrc")
    is_public_library: bool = Field(False, description="Apenas superadmins: marca a música como biblioteca pública licenciada")


class MediaFoldersResponse(BaseModel):
    folders: List[str] = Field(default_factory=list, description="Lista de pastas e prefixos catalogados")


# ==========================================
# Auth, Multi-Tenant & Subscription Schemas
# ==========================================
class UserRegisterRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255, description="E-mail único do assinante")
    password: str = Field(..., min_length=6, max_length=128, description="Senha (mínimo 6 caracteres)")
    full_name: str = Field(..., min_length=2, max_length=150, description="Nome completo do assinante")

    @field_validator("email")
    @classmethod
    def validate_email_format(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Informe um endereço de e-mail válido.")
        return cleaned


class UserLoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower()


class RefreshTokenRequest(BaseModel):
    refresh_token: str = Field(..., min_length=10)


class UserRead(BaseModel):
    id: Optional[uuid.UUID] = None
    email: str
    full_name: str
    is_superadmin: bool = False
    subscription_status: SubscriptionStatus
    plan_type: PlanType
    current_period_end: Optional[datetime] = None
    grace_period_end: Optional[datetime] = None
    stripe_customer_id: Optional[str] = None
    gateway_customer_id: Optional[str] = None
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class UserMeResponse(UserRead):
    app_mode: str
    days_remaining: int = 0
    grace_days_remaining: int = 0
    in_grace_period: bool = False
    is_subscription_valid: bool = True


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserMeResponse


# ==========================================
# Billing, Checkout & Webhook Schemas
# ==========================================
class BillingPlanRead(BaseModel):
    id: str = Field(..., description="Identificador do plano ('trial', 'single_pass', 'pro_recurring')")
    name: str
    description: str
    plan_type: PlanType
    checkout_mode: Optional[str] = Field(None, description="'payment', 'subscription' ou None (trial)")
    price_cents: int
    currency: str = "BRL"
    billing_interval: Optional[str] = Field(None, description="'month', 'one_time' ou 'trial'")
    duration_days: int
    grace_period_days: int = 3
    requires_credit_card: bool = False
    benefits: List[str] = Field(default_factory=list)


class BillingPlansResponse(BaseModel):
    provider: str
    grace_period_days: int
    grace_period_policy: str
    plans: List[BillingPlanRead]


class CreateCheckoutRequest(BaseModel):
    plan_id: str = Field(..., description="Plano escolhido: 'single_pass' ou 'pro_recurring'")
    user_email: Optional[str] = Field(
        None, description="E-mail do comprador (obrigatório quando comprando pela Landing Page sem login)"
    )
    full_name: Optional[str] = Field(None, max_length=150, description="Nome do comprador (opcional na Landing Page)")
    success_url: Optional[str] = Field(None, description="URL de retorno após pagamento aprovado")
    cancel_url: Optional[str] = Field(None, description="URL de retorno caso o checkout seja cancelado")

    @field_validator("plan_id")
    @classmethod
    def validate_plan_id(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if cleaned not in ("single_pass", "pro_recurring"):
            raise ValueError("plan_id inválido. Use 'single_pass' ou 'pro_recurring'.")
        return cleaned

    @field_validator("user_email")
    @classmethod
    def normalize_optional_email(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Informe um endereço de e-mail válido.")
        return cleaned


class CreateCheckoutResponse(BaseModel):
    checkout_url: str
    session_id: str
    provider: str
    mode: str
    plan_id: str
    user_id: uuid.UUID
    is_new_account: bool = False


class CustomerPortalRequest(BaseModel):
    return_url: Optional[str] = Field(None, description="URL de retorno após sair do portal de faturamento")


class CustomerPortalResponse(BaseModel):
    portal_url: str
    provider: str


class WebhookProcessResponse(BaseModel):
    received: bool = True
    event_id: str
    event_type: str
    already_processed: bool = False
    action: str
    user_id: Optional[uuid.UUID] = None
    subscription_status: Optional[str] = None
    onboarding_token: Optional[str] = None


