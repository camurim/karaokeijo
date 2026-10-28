from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.schemas.schemas import LeaderboardItem
from app.services.player_service import (
    calculate_leaderboard,
    finish_current_playing_track,
    get_current_playing_track,
    get_current_voting_options,
    get_or_create_settings,
    next_track_flow,
)

router = APIRouter(prefix="/api/player", tags=["Player"])


@router.get("/current-track", summary="Retorna a música atualmente em reprodução no telão/player")
def get_current_track(db: Session = Depends(get_db)):
    """
    Retorna os detalhes completos da música em reprodução no momento,
    incluindo participante, URL de streaming (MinIO ou YouTube) e letra sincronizada (.lrc).
    """
    current = get_current_playing_track(db)
    if not current:
        return {"status": "idle", "message": "Nenhuma música em execução no momento.", "track": None}
    return {"status": "playing", "track": current}


@router.post("/next-track", summary="Avança ou seleciona a próxima música (Random ou Voting)")
async def advance_next_track(db: Session = Depends(get_db)):
    """
    Executa a regra de seleção de acordo com o modo configurado:
    - Modo 'random': identifica a próxima música de cada participante ativo e sorteia uma.
    - Modo 'voting': abre o período de votação com as próximas músicas ou finaliza a votação selecionando a mais votada.
    """
    result = await next_track_flow(db)
    return result


@router.post("/finish-track", summary="Finaliza manualmente a música atual em reprodução")
def finish_track(db: Session = Depends(get_db)):
    """
    Marca a música atual como finalizada, permitindo que o sistema registre
    as últimas notas e prepare a próxima rodada.
    """
    finished = finish_current_playing_track(db)
    if not finished:
        return {"status": "idle", "message": "Nenhuma música estava tocando."}
    return {"status": "finished", "finished_track": finished}


@router.get("/voting-options", summary="Consulta as opções de votação ativas e votos computados")
def get_voting_candidates(db: Session = Depends(get_db)):
    """Retorna os candidatos da rodada de votação atual e quantidade de votos."""
    settings = get_or_create_settings(db)
    options = get_current_voting_options(db) if settings.is_voting_active else []
    return {
        "selection_mode": settings.selection_mode,
        "is_voting_active": settings.is_voting_active,
        "options": options,
    }


@router.get("/leaderboard", response_model=List[LeaderboardItem], summary="Ranking e pontuação acumulada dos participantes")
def get_leaderboard(db: Session = Depends(get_db)):
    """
    Calcula a pontuação acumulada, nota média, quantidade de avaliações e total de músicas cantadas
    por cada participante, ordenados pela melhor média.
    """
    return calculate_leaderboard(db)
