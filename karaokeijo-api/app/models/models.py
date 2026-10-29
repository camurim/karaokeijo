from datetime import datetime
from typing import List, Optional
import enum
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base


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


class Participant(Base):
    __tablename__ = "participants"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    session_id: Mapped[str] = mapped_column(String(128), unique=True, index=True, nullable=False)
    token: Mapped[Optional[str]] = mapped_column(String(256), unique=True, index=True, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    queue_items: Mapped[List["QueueItem"]] = relationship(
        "QueueItem", back_populates="participant", cascade="all, delete-orphan"
    )
    scores_given: Mapped[List["Score"]] = relationship(
        "Score", back_populates="participant", cascade="all, delete-orphan"
    )
    votes: Mapped[List["Vote"]] = relationship(
        "Vote", back_populates="participant", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<Participant id={self.id} name='{self.name}' session_id='{self.session_id}'>"


class Track(Base):
    __tablename__ = "tracks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    artist: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    media_type: Mapped[str] = mapped_column(String(30), nullable=False, default=MediaType.LOCAL_AUDIO.value)
    media_path_or_url: Mapped[str] = mapped_column(Text, nullable=False)
    lyrics_lrc: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    cover_image_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    duration: Mapped[Optional[float]] = mapped_column(Float, nullable=True)  # Duration in seconds
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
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
    name: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    tracks: Mapped[List["PlaylistTrack"]] = relationship(
        "PlaylistTrack", back_populates="playlist", cascade="all, delete-orphan", order_by="PlaylistTrack.order"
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
    participant: Mapped["Participant"] = relationship("Participant", back_populates="queue_items")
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
