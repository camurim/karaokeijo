from typing import List, Optional, Dict, Any
from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload
from app.core.websocket_manager import ws_manager
from app.models.models import (
    Participant,
    QueueItem,
    QueueStatus,
    Score,
    SessionSetting,
    Track,
    Vote,
)
from app.services.player_service import (
    calculate_leaderboard,
    format_queue_item_payload,
    get_or_create_settings,
)


def get_participant_queue(db: Session, participant_id: int) -> List[Dict[str, Any]]:
    """Retrieves all queue items for a specific participant."""
    items = (
        db.query(QueueItem)
        .options(joinedload(QueueItem.track), joinedload(QueueItem.participant))
        .filter(QueueItem.participant_id == participant_id)
        .order_by(QueueItem.added_at.asc())
        .all()
    )
    return [format_queue_item_payload(i) for i in items]


async def add_track_to_queue(db: Session, participant_id: int, track_id: int) -> Dict[str, Any]:
    """Adds a track to the participant's personal queue."""
    participant = db.query(Participant).filter(Participant.id == participant_id).first()
    if not participant:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Participante não encontrado.")

    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Música não encontrada.")

    item = QueueItem(
        participant_id=participant_id,
        track_id=track_id,
        status=QueueStatus.PENDING.value,
    )
    db.add(item)
    db.commit()
    db.refresh(item)

    payload = format_queue_item_payload(item)
    await ws_manager.broadcast("QUEUE_UPDATED", {"action": "track_added", "item": payload})
    return payload


async def remove_track_from_queue(db: Session, participant_id: int, queue_item_id: int) -> bool:
    """Removes a pending track from the participant's queue."""
    item = (
        db.query(QueueItem)
        .filter(QueueItem.id == queue_item_id, QueueItem.participant_id == participant_id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Item da fila não encontrado.")

    if item.status != QueueStatus.PENDING.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Não é possível remover músicas que já estão tocando ou finalizadas.",
        )

    db.delete(item)
    db.commit()

    await ws_manager.broadcast("QUEUE_UPDATED", {"action": "track_removed", "queue_item_id": queue_item_id})
    return True


async def submit_vote(db: Session, participant_id: int, queue_item_id: int) -> Dict[str, Any]:
    """Casts a vote for a candidate track during active voting mode."""
    settings = get_or_create_settings(db)
    if not settings.is_voting_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A votação não está aberta no momento.",
        )

    item = db.query(QueueItem).filter(QueueItem.id == queue_item_id).first()
    if not item or item.status != QueueStatus.PENDING.value:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Música candidata para votação não encontrada ou inválida.",
        )

    # Check if participant already voted in this voting round
    # In Karaokeijo voting round, each participant gets 1 vote per candidate selection round
    existing_vote = (
        db.query(Vote)
        .join(QueueItem, Vote.queue_item_id == QueueItem.id)
        .filter(
            Vote.participant_id == participant_id,
            QueueItem.status == QueueStatus.PENDING.value,
        )
        .first()
    )
    if existing_vote:
        if existing_vote.queue_item_id == queue_item_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Você já votou nesta opção.",
            )
        # Update vote to the new choice
        existing_vote.queue_item_id = queue_item_id
        db.commit()
        db.refresh(existing_vote)
        vote_obj = existing_vote
    else:
        vote_obj = Vote(queue_item_id=queue_item_id, participant_id=participant_id)
        db.add(vote_obj)
        db.commit()
        db.refresh(vote_obj)

    # Count total votes for this option
    total_votes = db.query(Vote).filter(Vote.queue_item_id == queue_item_id).count()

    response_data = {
        "vote_id": vote_obj.id,
        "queue_item_id": queue_item_id,
        "participant_id": participant_id,
        "votes_for_item": total_votes,
    }

    await ws_manager.broadcast("VOTE_REGISTERED", response_data)
    return response_data


async def submit_score(
    db: Session,
    evaluator_id: int,
    score_value: float,
    queue_item_id: Optional[int] = None,
) -> Dict[str, Any]:
    """Submits a performance score (0 to 100) for the current or specified queue track."""
    if score_value < 0 or score_value > 100:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A nota deve estar entre 0 e 100.",
        )

    # Determine targeted QueueItem
    if queue_item_id:
        target_item = db.query(QueueItem).filter(QueueItem.id == queue_item_id).first()
    else:
        # Default to currently playing or most recently finished track
        target_item = (
            db.query(QueueItem)
            .filter(QueueItem.status.in_([QueueStatus.PLAYING.value, QueueStatus.FINISHED.value]))
            .order_by(QueueItem.id.desc())
            .first()
        )

    if not target_item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Nenhuma música ativa para ser avaliada no momento.",
        )

    # Ensure evaluator is not scoring their own song
    if target_item.participant_id == evaluator_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Você não pode atribuir nota para sua própria apresentação.",
        )

    # Check for duplicate score
    existing = (
        db.query(Score)
        .filter(
            Score.queue_item_id == target_item.id,
            Score.participant_id == evaluator_id,
        )
        .first()
    )
    if existing:
        existing.score_value = score_value
        db.commit()
        db.refresh(existing)
        score_obj = existing
    else:
        score_obj = Score(
            queue_item_id=target_item.id,
            participant_id=evaluator_id,
            score_value=score_value,
        )
        db.add(score_obj)
        db.commit()
        db.refresh(score_obj)

    # Calculate average score for this performance
    all_scores = [s.score_value for s in target_item.scores]
    avg_score = round(sum(all_scores) / len(all_scores), 1) if all_scores else score_value

    payload = {
        "score_id": score_obj.id,
        "queue_item_id": target_item.id,
        "singer_id": target_item.participant_id,
        "evaluator_id": evaluator_id,
        "score_value": score_value,
        "current_round_average": avg_score,
        "total_evaluations": len(all_scores),
    }

    # Broadcast WebSocket updates
    await ws_manager.broadcast("SCORE_SUBMITTED", payload)
    leaderboard = calculate_leaderboard(db)
    await ws_manager.broadcast("LEADERBOARD_UPDATED", {"leaderboard": leaderboard})

    return payload
