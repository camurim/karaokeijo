from typing import Optional
from fastapi import Depends, Header, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.models import Participant


def get_current_participant(
    x_participant_token: Optional[str] = Header(None, alias="X-Participant-Token"),
    token: Optional[str] = Query(None, description="Token de acesso do participante"),
    db: Session = Depends(get_db),
) -> Participant:
    """
    Resolves the active participant from the provided token (via header or query parameter).
    """
    auth_token = x_participant_token or token
    if not auth_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token de identificação do participante não fornecido. Escaneie o QR Code ou informe o token.",
        )

    participant = (
        db.query(Participant)
        .filter(
            (Participant.token == auth_token) | (Participant.session_id == auth_token)
        )
        .first()
    )

    if not participant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Participante não encontrado para o token fornecido.",
        )

    if not participant.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Este participante está inativo na sessão.",
        )

    return participant
