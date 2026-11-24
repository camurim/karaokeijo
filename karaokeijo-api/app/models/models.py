from datetime import datetime
from typing import List, Optional
import enum
import secrets
import uuid
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base


# ==========================================
# Enumerations
# ==========================================
class SubscriptionStatus(str, enum.Enum):
    TRIALING = "trialing"
    ACTIVE = "active"
    GRACE_PERIOD = "grace_period"
    EXPIRED = "expired"
    CANCELED = "canceled"


class PlanType(str, enum.Enum):
    TRIAL = "trial"
    ONE_TIME = "one_time"
    RECURRING = "recurring"
class MediaType(str, enum.Enum):
    LOCAL_AUDIO = "local_audio"
    LOCAL_VIDEO = "local_video"
    YOUTUBE = "youtube"


class QueueStatus(str, enum.Enum):
    PENDING = "pending"
    PLAYING = "playing"
    FINISHED = "finished"


class SelectionMode(str, enum.Enum):
    RANDOM = "random"
    VOTING = "voting"


class GameMode(str, enum.Enum):
    INFINITE = "infinite"
    CHAMPIONSHIP = "championship"


class ChampionshipSubmode(str, enum.Enum):
    MUSIC_ONLY = "music_only"
    MUSIC_QUIZ = "music_quiz"


class GameState(str, enum.Enum):
    IDLE = "idle"
    SONG_SELECTION = "song_selection"
    PLAYING = "playing"
    SCORING_SONG = "scoring_song"
    QUIZ = "quiz"
    GAME_OVER = "game_over"


class QuizDifficulty(str, enum.Enum):
    EASY = "easy"
    MEDIUM = "medium"
    HARD = "hard"


# ==========================================
# Database Models
# ==========================================
class User(Base):
    """Assinante / Tenant da plataforma SaaS."""

    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True
    )
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    is_superadmin: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    # Assinatura & Ciclo de Vida (Trial 3d + Carência 3d)
    subscription_status: Mapped[str] = mapped_column(
        String(20), default=SubscriptionStatus.TRIALING.value, nullable=False, index=True
    )
    plan_type: Mapped[str] = mapped_column(
        String(20), default=PlanType.TRIAL.value, nullable=False
    )
    current_period_end: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    grace_period_end: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)

    # Identificadores de Gateway de Pagamento (Stripe / Mercado Pago / Asaas etc.)
    stripe_customer_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True, index=True)
    gateway_customer_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True, index=True)
    needs_password_setup: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    participants: Mapped[List["Participant"]] = relationship(
        "Participant", back_populates="owner", cascade="all, delete-orphan"
    )
    game_sessions: Mapped[List["GameSession"]] = relationship(
        "GameSession", back_populates="owner", cascade="all, delete-orphan"
    )
    tracks: Mapped[List["Track"]] = relationship(
        "Track", back_populates="owner", cascade="all, delete-orphan"
    )
    playlists: Mapped[List["Playlist"]] = relationship(
        "Playlist", back_populates="owner", cascade="all, delete-orphan"
    )
    queue_items: Mapped[List["QueueItem"]] = relationship(
        "QueueItem", back_populates="owner", cascade="all, delete-orphan"
    )
    quiz_questions: Mapped[List["QuizQuestion"]] = relationship(
        "QuizQuestion", back_populates="owner", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return (
            f"<User id={self.id} email='{self.email}' "
            f"status='{self.subscription_status}' plan='{self.plan_type}'>"
        )


class Participant(Base):
    __tablename__ = "participants"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True, autoincrement=True)
    owner_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    session_id: Mapped[str] = mapped_column(String(128), unique=True, index=True, nullable=False)
    token: Mapped[str] = mapped_column(
        String(256),
        unique=True,
        index=True,
        nullable=False,
        default=lambda: secrets.token_urlsafe(16),
    )
    score_music: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    score_quiz: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    bonus_consensus: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    total_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    owner: Mapped[Optional["User"]] = relationship("User", back_populates="participants")
    queue_items: Mapped[List["QueueItem"]] = relationship(
        "QueueItem", back_populates="participant", cascade="all, delete-orphan"
    )
    scores_given: Mapped[List["Score"]] = relationship(
        "Score", back_populates="participant", cascade="all, delete-orphan"
    )
    votes: Mapped[List["Vote"]] = relationship(
        "Vote", back_populates="participant", cascade="all, delete-orphan"
    )
    quiz_answers: Mapped[List["QuizAnswer"]] = relationship(
        "QuizAnswer", back_populates="participant", cascade="all, delete-orphan"
    )

    def recalculate_total_score(self) -> float:
        music = self.score_music or 0.0
        quiz = self.score_quiz or 0.0
        bonus = getattr(self, "bonus_consensus", 0.0) or 0.0
        self.total_score = round(music + quiz + bonus, 2)
        return self.total_score

    def __repr__(self) -> str:
        return f"<Participant id={self.id} name='{self.name}' total_score={self.total_score}>"


class GameSession(Base):
    __tablename__ = "game_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True, autoincrement=True)
    owner_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    game_mode: Mapped[str] = mapped_column(
        String(20), default=GameMode.INFINITE.value, nullable=False
    )  # 'infinite' | 'championship'
    championship_submode: Mapped[Optional[str]] = mapped_column(
        String(20), nullable=True
    )  # 'music_only' | 'music_quiz' | None
    total_songs_limit: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    songs_played_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    selection_mode: Mapped[str] = mapped_column(
        String(20), default=SelectionMode.RANDOM.value, nullable=False
    )  # 'random' | 'voting'
    state: Mapped[str] = mapped_column(
        String(30), default=GameState.IDLE.value, nullable=False
    )  # 'idle', 'song_selection', 'playing', 'scoring_song', 'quiz', 'game_over'

    # Current context pointers (optional references)
    current_track_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("tracks.id", ondelete="SET NULL"), nullable=True
    )
    current_queue_item_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("queue_items.id", ondelete="SET NULL"), nullable=True
    )
    current_question_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("quiz_questions.id", ondelete="SET NULL"), nullable=True
    )

    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False
    )

    # Relationships
    owner: Mapped[Optional["User"]] = relationship("User", back_populates="game_sessions")
    quiz_answers: Mapped[List["QuizAnswer"]] = relationship(
        "QuizAnswer", back_populates="session", cascade="all, delete-orphan"
    )
    current_track: Mapped[Optional["Track"]] = relationship(
        "Track", foreign_keys=[current_track_id]
    )
    current_queue_item: Mapped[Optional["QueueItem"]] = relationship(
        "QueueItem", foreign_keys=[current_queue_item_id]
    )
    current_question: Mapped[Optional["QuizQuestion"]] = relationship(
        "QuizQuestion", foreign_keys=[current_question_id]
    )

    def __repr__(self) -> str:
        return (
            f"<GameSession id={self.id} mode='{self.game_mode}' "
            f"state='{self.state}' songs={self.songs_played_count}/{self.total_songs_limit}>"
        )


class QuizQuestion(Base):
    __tablename__ = "quiz_questions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True, autoincrement=True)
    owner_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )  # None = pergunta global do sistema; UUID = pergunta privada do assinante
    question: Mapped[str] = mapped_column(Text, nullable=False)
    options: Mapped[list] = mapped_column(JSON, nullable=False)  # JSON list with 4 options
    correct_option_index: Mapped[int] = mapped_column(
        Integer, nullable=False
    )  # 0 to 3
    difficulty: Mapped[str] = mapped_column(
        String(20), default=QuizDifficulty.MEDIUM.value, nullable=False
    )
    category: Mapped[str] = mapped_column(String(50), default="geral", nullable=False)
    is_manual: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    ai_reviewed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    owner: Mapped[Optional["User"]] = relationship("User", back_populates="quiz_questions")
    answers: Mapped[List["QuizAnswer"]] = relationship(
        "QuizAnswer", back_populates="question", cascade="all, delete-orphan"
    )

    __table_args__ = (
        CheckConstraint(
            "correct_option_index >= 0 AND correct_option_index <= 3",
            name="check_quiz_option_index_0_3",
        ),
    )

    def __repr__(self) -> str:
        return f"<QuizQuestion id={self.id} category='{self.category}' difficulty='{self.difficulty}'>"


class QuizAnswer(Base):
    __tablename__ = "quiz_answers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True, autoincrement=True)
    session_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("game_sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    question_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("quiz_questions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    participant_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("participants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    answered_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, nullable=False
    )  # Precise microsecond timestamp
    is_correct: Mapped[bool] = mapped_column(Boolean, nullable=False)
    selected_option_index: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    response_time_ms: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    points_awarded: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)

    # Relationships
    session: Mapped["GameSession"] = relationship("GameSession", back_populates="quiz_answers")
    question: Mapped["QuizQuestion"] = relationship("QuizQuestion", back_populates="answers")
    participant: Mapped["Participant"] = relationship("Participant", back_populates="quiz_answers")

    __table_args__ = (
        UniqueConstraint(
            "session_id", "question_id", "participant_id",
            name="uq_quiz_session_question_participant"
        ),
    )

    def __repr__(self) -> str:
        return (
            f"<QuizAnswer id={self.id} session_id={self.session_id} "
            f"participant_id={self.participant_id} is_correct={self.is_correct}>"
        )


class Track(Base):
    __tablename__ = "tracks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True, autoincrement=True)
    owner_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )  # UUID do assinante dono do upload privado; None para biblioteca pública ou modo home
    is_public_library: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False, index=True
    )  # True (com owner_id=None) = música licenciada da plataforma disponível para todos os assinantes
    title: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    artist: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    media_type: Mapped[str] = mapped_column(
        String(30), nullable=False, default=MediaType.LOCAL_AUDIO.value
    )
    media_path_or_url: Mapped[str] = mapped_column(Text, nullable=False)
    lyrics_lrc: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    cover_image_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    duration: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # Duration in seconds
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    owner: Mapped[Optional["User"]] = relationship("User", back_populates="tracks")
    playlist_tracks: Mapped[List["PlaylistTrack"]] = relationship(
        "PlaylistTrack", back_populates="track", cascade="all, delete-orphan"
    )
    queue_items: Mapped[List["QueueItem"]] = relationship(
        "QueueItem", back_populates="track", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<Track id={self.id} title='{self.title}' artist='{self.artist}'>"


class Playlist(Base):
    __tablename__ = "playlists"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True, autoincrement=True)
    owner_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    name: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    owner: Mapped[Optional["User"]] = relationship("User", back_populates="playlists")
    tracks: Mapped[List["PlaylistTrack"]] = relationship(
        "PlaylistTrack",
        back_populates="playlist",
        cascade="all, delete-orphan",
        order_by="PlaylistTrack.order",
    )

    def __repr__(self) -> str:
        return f"<Playlist id={self.id} name='{self.name}'>"


class PlaylistTrack(Base):
    __tablename__ = "playlist_tracks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True, autoincrement=True)
    playlist_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("playlists.id", ondelete="CASCADE"), nullable=False, index=True
    )
    track_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("tracks.id", ondelete="CASCADE"), nullable=False, index=True
    )
    order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # Relationships
    playlist: Mapped["Playlist"] = relationship("Playlist", back_populates="tracks")
    track: Mapped["Track"] = relationship("Track", back_populates="playlist_tracks")

    __table_args__ = (
        UniqueConstraint("playlist_id", "track_id", name="uq_playlist_track"),
    )

    def __repr__(self) -> str:
        return f"<PlaylistTrack id={self.id} playlist_id={self.playlist_id} track_id={self.track_id} order={self.order}>"


class QueueItem(Base):
    __tablename__ = "queue_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True, autoincrement=True)
    owner_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    participant_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("participants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    track_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("tracks.id", ondelete="CASCADE"), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(
        String(20), default=QueueStatus.PENDING.value, nullable=False, index=True
    )
    added_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    owner: Mapped[Optional["User"]] = relationship("User", back_populates="queue_items")
    participant: Mapped[Participant] = relationship("Participant", back_populates="queue_items")
    track: Mapped["Track"] = relationship("Track", back_populates="queue_items")
    scores: Mapped[List["Score"]] = relationship(
        "Score", back_populates="queue_item", cascade="all, delete-orphan"
    )
    votes: Mapped[List["Vote"]] = relationship(
        "Vote", back_populates="queue_item", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<QueueItem id={self.id} participant_id={self.participant_id} track_id={self.track_id} status='{self.status}'>"


class Score(Base):
    __tablename__ = "scores"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True, autoincrement=True)
    queue_item_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("queue_items.id", ondelete="CASCADE"), nullable=False, index=True
    )
    participant_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("participants.id", ondelete="CASCADE"), nullable=False, index=True
    )  # Evaluator
    score_value: Mapped[float] = mapped_column(Float, nullable=False)  # 0 to 100
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    queue_item: Mapped["QueueItem"] = relationship("QueueItem", back_populates="scores")
    participant: Mapped["Participant"] = relationship("Participant", back_populates="scores_given")

    __table_args__ = (
        CheckConstraint("score_value >= 0.0 AND score_value <= 100.0", name="check_score_range_0_100"),
        UniqueConstraint("queue_item_id", "participant_id", name="uq_participant_queue_score"),
    )

    def __repr__(self) -> str:
        return f"<Score id={self.id} queue_item_id={self.queue_item_id} evaluator_id={self.participant_id} value={self.score_value}>"


class SessionSetting(Base):
    __tablename__ = "session_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True, autoincrement=True)
    owner_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    selection_mode: Mapped[str] = mapped_column(
        String(20), default=SelectionMode.RANDOM.value, nullable=False
    )  # 'random' or 'voting'
    is_voting_active: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    def __repr__(self) -> str:
        return f"<SessionSetting id={self.id} mode='{self.selection_mode}' voting_active={self.is_voting_active}>"


class Vote(Base):
    __tablename__ = "votes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True, autoincrement=True)
    queue_item_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("queue_items.id", ondelete="CASCADE"), nullable=False, index=True
    )
    participant_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("participants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    queue_item: Mapped["QueueItem"] = relationship("QueueItem", back_populates="votes")
    participant: Mapped["Participant"] = relationship("Participant", back_populates="votes")

    __table_args__ = (
        UniqueConstraint("queue_item_id", "participant_id", name="uq_participant_queue_vote"),
    )

    def __repr__(self) -> str:
        return f"<Vote id={self.id} queue_item_id={self.queue_item_id} participant_id={self.participant_id}>"


class BillingWebhookEvent(Base):
    """Registro de eventos de webhook processados para garantir idempotência."""

    __tablename__ = "billing_webhook_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True, autoincrement=True)
    event_id: Mapped[str] = mapped_column(String(128), unique=True, index=True, nullable=False)
    provider: Mapped[str] = mapped_column(String(30), default="stripe", nullable=False)
    event_type: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    user_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    status: Mapped[str] = mapped_column(String(30), default="processed", nullable=False)
    processed_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    def __repr__(self) -> str:
        return f"<BillingWebhookEvent event_id='{self.event_id}' type='{self.event_type}'>"
