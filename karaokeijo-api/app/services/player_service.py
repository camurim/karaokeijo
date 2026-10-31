import random
from typing import Any, Dict, List, Optional
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload
from app.core.database import SessionLocal
from app.core.minio_client import minio_service
from app.core.websocket_manager import ws_manager
from app.models.models import (
    GameMode,
    GameSession,
    GameState,
    MediaType,
    Participant,
    QueueItem,
    QueueStatus,
    QuizQuestion,
    Score,
    SelectionMode,
    SessionSetting,
    Track,
    Vote,
)


def get_or_create_game_session(db: Session) -> GameSession:
    """Retorna a sessão de jogo ativa ou cria uma nova com os parâmetros padrão."""
    session = db.query(GameSession).filter(GameSession.is_active == True).first()
    if not session:
        session = GameSession(
            is_active=True,
            game_mode=GameMode.INFINITE.value,
            championship_submode=None,
            total_songs_limit=10,
            songs_played_count=0,
            selection_mode=SelectionMode.RANDOM.value,
            state=GameState.IDLE.value,
        )
        db.add(session)
        db.commit()
        db.refresh(session)
    return session


def get_or_create_settings(db: Session) -> SessionSetting:
    """Gets the global session settings or creates default if none exists."""
    setting = db.query(SessionSetting).first()
    if not setting:
        setting = SessionSetting(
            selection_mode=SelectionMode.RANDOM.value,
            is_voting_active=False,
        )
        db.add(setting)
        db.commit()
        db.refresh(setting)
    return setting


def normalize_minio_path(raw: str) -> str:
    """
    Normalizes any MinIO path or URL into a clean browser-accessible relative path:
    e.g.
    'karaokeijo-media/los_hermanos/song.mp3' -> '/karaokeijo-media/los_hermanos/song.mp3'
    '/karaokeijo-media/los_hermanos/song.mp3' -> '/karaokeijo-media/los_hermanos/song.mp3'
    'los_hermanos/song.mp3' -> '/karaokeijo-media/los_hermanos/song.mp3'
    'http://localhost:9000/karaokeijo-media/los_hermanos/song.mp3' -> '/karaokeijo-media/los_hermanos/song.mp3'
    """
    cleaned = raw.strip()
    if "karaokeijo-media" in cleaned:
        parts = cleaned.split("karaokeijo-media/")
        if len(parts) > 1:
            subpath = parts[-1].split("?")[0].lstrip("/")
            return f"/karaokeijo-media/{subpath}"

    if cleaned.startswith("http://") or cleaned.startswith("https://") or cleaned.startswith("data:"):
        return cleaned

    subpath = cleaned.lstrip("/")
    return f"/karaokeijo-media/{subpath}"


def resolve_media_url(track: Track) -> str:
    """Generates browser-accessible URL for MinIO local media or returns the direct YouTube URL."""
    if track.media_type in (MediaType.LOCAL_AUDIO.value, MediaType.LOCAL_VIDEO.value):
        return normalize_minio_path(track.media_path_or_url)
    return track.media_path_or_url.strip()


def resolve_cover_url(track: Track) -> Optional[str]:
    """Generates direct browser-accessible URL for cover art."""
    if not track.cover_image_url:
        return None
    return normalize_minio_path(track.cover_image_url)


def format_queue_item_payload(item: QueueItem) -> Dict[str, Any]:
    """Helper to format a QueueItem with streaming URL, cover URL, lyrics, and participant info."""
    media_url = resolve_media_url(item.track)
    cover_url = resolve_cover_url(item.track)
    return {
        "queue_item_id": item.id,
        "status": item.status,
        "participant": {
            "id": item.participant.id,
            "name": item.participant.name,
        },
        "track": {
            "id": item.track.id,
            "title": item.track.title,
            "artist": item.track.artist,
            "media_type": item.track.media_type,
            "media_url": media_url,
            "cover_url": cover_url,
            "cover_image_url": item.track.cover_image_url,
            "lyrics_lrc": item.track.lyrics_lrc,
            "duration": item.track.duration,
        },
        "added_at": item.added_at.isoformat() if item.added_at else None,
    }


def get_current_playing_track(db: Session) -> Optional[Dict[str, Any]]:
    """Retrieves the song currently being performed."""
    current = (
        db.query(QueueItem)
        .options(joinedload(QueueItem.participant), joinedload(QueueItem.track))
        .filter(QueueItem.status == QueueStatus.PLAYING.value)
        .first()
    )
    if not current:
        return None
    return format_queue_item_payload(current)


def finish_current_playing_track(db: Session) -> Optional[Dict[str, Any]]:
    """Marks the currently playing track as finished."""
    current = (
        db.query(QueueItem)
        .options(joinedload(QueueItem.participant), joinedload(QueueItem.track))
        .filter(QueueItem.status == QueueStatus.PLAYING.value)
        .first()
    )
    if not current:
        return None

    current.status = QueueStatus.FINISHED.value
    db.commit()
    db.refresh(current)

    payload = format_queue_item_payload(current)
    return payload


def get_active_participants_pending_items(db: Session) -> List[QueueItem]:
    """
    Finds the next pending song for each active participant.
    """
    active_participants = db.query(Participant).filter(Participant.is_active == True).all()
    candidates: List[QueueItem] = []

    for participant in active_participants:
        next_item = (
            db.query(QueueItem)
            .options(joinedload(QueueItem.participant), joinedload(QueueItem.track))
            .filter(
                QueueItem.participant_id == participant.id,
                QueueItem.status == QueueStatus.PENDING.value,
            )
            .order_by(QueueItem.added_at.asc(), QueueItem.id.asc())
            .first()
        )
        if next_item:
            candidates.append(next_item)

    return candidates


def get_current_voting_options(db: Session) -> List[Dict[str, Any]]:
    """Returns the candidate queue items currently in voting with their vote counts."""
    candidates = get_active_participants_pending_items(db)
    options = []
    for item in candidates:
        vote_count = db.query(func.count(Vote.id)).filter(Vote.queue_item_id == item.id).scalar() or 0
        options.append({
            "queue_item_id": item.id,
            "track_id": item.track.id,
            "title": item.track.title,
            "artist": item.track.artist,
            "participant_id": item.participant.id,
            "participant_name": item.participant.name,
            "votes": vote_count,
        })
    return options


async def next_track_flow(db: Session) -> Dict[str, Any]:
    """
    Core player logic for selecting the next track:
    - Mode 'random': Picks one next pending track per active participant at random, sets to playing.
    - Mode 'voting':
      * If voting is inactive: opens voting round with candidate tracks and broadcasts VOTING_OPENED.
      * If voting is active: closes voting, selects the most-voted candidate, sets to playing and broadcasts VOTING_CLOSED & TRACK_CHANGED.
    """
    settings = get_or_create_settings(db)

    # 1. RANDOM SELECTION MODE
    if settings.selection_mode == SelectionMode.RANDOM.value:
        candidates = get_active_participants_pending_items(db)
        if not candidates:
            return {"action": "none", "message": "Nenhuma música pendente na fila dos participantes ativos."}

        # Randomly choose one candidate
        chosen_item = random.choice(candidates)

        # Mark previously playing track as finished
        finish_current_playing_track(db)

        # Set chosen item to PLAYING
        chosen_item.status = QueueStatus.PLAYING.value
        db.commit()
        db.refresh(chosen_item)

        track_payload = format_queue_item_payload(chosen_item)

        # Broadcast via WebSocket
        await ws_manager.broadcast("TRACK_CHANGED", track_payload)
        await ws_manager.broadcast("QUEUE_UPDATED")

        return {
            "action": "track_started",
            "selection_mode": "random",
            "current_track": track_payload,
        }

    # 2. VOTING SELECTION MODE
    elif settings.selection_mode == SelectionMode.VOTING.value:
        if not settings.is_voting_active:
            # OPEN VOTING
            candidates = get_active_participants_pending_items(db)
            if not candidates:
                return {"action": "none", "message": "Nenhuma música pendente para iniciar votação."}

            # Clear any stale votes for these candidate items
            candidate_ids = [c.id for c in candidates]
            db.query(Vote).filter(Vote.queue_item_id.in_(candidate_ids)).delete(synchronize_session=False)

            settings.is_voting_active = True
            db.commit()

            options = get_current_voting_options(db)
            await ws_manager.broadcast("VOTING_OPENED", {"options": options})

            return {
                "action": "voting_opened",
                "selection_mode": "voting",
                "message": "Votação iniciada! Os participantes já podem votar no mobile.",
                "options": options,
            }

        else:
            # CLOSE VOTING AND PICK WINNER
            candidates = get_active_participants_pending_items(db)
            if not candidates:
                settings.is_voting_active = False
                db.commit()
                return {"action": "none", "message": "Nenhum candidato encontrado na votação."}

            # Calculate votes per candidate
            scores: List[tuple[QueueItem, int]] = []
            for item in candidates:
                vote_count = db.query(func.count(Vote.id)).filter(Vote.queue_item_id == item.id).scalar() or 0
                scores.append((item, vote_count))

            # Sort by vote count descending
            max_votes = max(score[1] for score in scores)
            top_candidates = [item for item, count in scores if count == max_votes]

            # In case of tie, choose randomly among the top
            winner_item = random.choice(top_candidates)

            # Close voting and finish previous track
            settings.is_voting_active = False
            finish_current_playing_track(db)

            winner_item.status = QueueStatus.PLAYING.value
            db.commit()
            db.refresh(winner_item)

            winner_payload = format_queue_item_payload(winner_item)

            await ws_manager.broadcast("VOTING_CLOSED", {
                "winner_queue_item_id": winner_item.id,
                "winner_title": winner_item.track.title,
                "winner_participant": winner_item.participant.name,
                "votes": max_votes,
            })
            await ws_manager.broadcast("TRACK_CHANGED", winner_payload)
            await ws_manager.broadcast("QUEUE_UPDATED")

            return {
                "action": "track_started",
                "selection_mode": "voting",
                "winner": winner_payload,
            }

    return {"action": "none", "message": "Modo de seleção desconhecido."}


def calculate_leaderboard(db: Session) -> List[Dict[str, Any]]:
    """
    Computes cumulative scores and ranking for all participants based on scores received during their performances.
    """
    participants = db.query(Participant).all()
    results = []

    for p in participants:
        # Get all scores received for songs this participant performed
        score_stats = (
            db.query(
                func.count(Score.id).label("total_scores"),
                func.avg(Score.score_value).label("avg_score"),
                func.sum(Score.score_value).label("total_points"),
            )
            .join(QueueItem, Score.queue_item_id == QueueItem.id)
            .filter(QueueItem.participant_id == p.id)
            .first()
        )

        total_scores = score_stats.total_scores if score_stats and score_stats.total_scores else 0
        avg_score = float(score_stats.avg_score) if score_stats and score_stats.avg_score else 0.0
        total_points = float(score_stats.total_points) if score_stats and score_stats.total_points else 0.0

        # Number of completed performances
        songs_performed = (
            db.query(func.count(QueueItem.id))
            .filter(
                QueueItem.participant_id == p.id,
                QueueItem.status == QueueStatus.FINISHED.value,
            )
            .scalar()
            or 0
        )

        music_score = round(p.score_music if p.score_music > 0 else avg_score, 1)
        quiz_score = round(p.score_quiz, 1)
        bonus_consensus = round(getattr(p, "bonus_consensus", 0.0) or 0.0, 1)
        combined_total = round(p.total_score if p.total_score > 0 else (music_score + quiz_score + bonus_consensus), 1)

        results.append({
            "participant_id": p.id,
            "name": p.name,
            "is_active": p.is_active,
            "songs_performed": songs_performed,
            "total_evaluations": total_scores,
            "average_score": round(avg_score, 1),
            "score_music": music_score,
            "score_quiz": quiz_score,
            "bonus_consensus": bonus_consensus,
            "total_points": combined_total,
        })

    # Sort primarily by total_points descending, secondarily by average_score
    results.sort(key=lambda x: (x["total_points"], x["average_score"]), reverse=True)

    # Assign ranks
    for index, item in enumerate(results, start=1):
        item["rank"] = index

    return results
