import json
import logging
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from app.core.database import SessionLocal
from app.core.websocket_manager import ws_manager
from app.services.player_service import (
    calculate_leaderboard,
    get_current_playing_track,
    get_current_voting_options,
    get_or_create_settings,
)

logger = logging.getLogger("karaokeijo.websocket_router")
router = APIRouter(tags=["WebSocket"])


@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    """
    Canal de WebSocket em tempo real para sincronização entre o Player (telão),
    interfaces Mobile dos participantes e painel de Administração.

    Eventos emitidos:
    - TRACK_CHANGED: nova música em execução (streaming URL + lyrics)
    - TRACK_FINISHED: música atual finalizada
    - VOTING_OPENED: período de votação aberto com lista de opções
    - VOTING_CLOSED: período de votação encerrado com o vencedor
    - VOTE_REGISTERED: novo voto computado
    - SCORE_SUBMITTED: nova nota recebida para a performance atual
    - LEADERBOARD_UPDATED: atualização do ranking geral
    - QUEUE_UPDATED: alterações na fila de músicas
    - SETTINGS_CHANGED: alteração no modo de jogo (random/voting)
    """
    await ws_manager.connect(websocket)

    # Send initial session snapshot upon connecting
    db = SessionLocal()
    try:
        settings = get_or_create_settings(db)
        current_track = get_current_playing_track(db)
        leaderboard = calculate_leaderboard(db)
        voting_options = get_current_voting_options(db) if settings.is_voting_active else []

        await ws_manager.send_personal_message(
            {
                "event": "INITIAL_STATE",
                "data": {
                    "selection_mode": settings.selection_mode,
                    "is_voting_active": settings.is_voting_active,
                    "current_track": current_track,
                    "voting_options": voting_options,
                    "leaderboard": leaderboard,
                },
            },
            websocket,
        )
    except Exception as e:
        logger.error(f"Error preparing initial WebSocket state: {e}")
    finally:
        db.close()

    try:
        while True:
            # Keep connection open and handle incoming client messages (e.g. heartbeat ping)
            data = await websocket.receive_text()
            try:
                msg = json.loads(data)
                if msg.get("type") == "PING":
                    await websocket.send_text(json.dumps({"type": "PONG"}))
            except Exception:
                pass
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
    except Exception as e:
        logger.warning(f"WebSocket client error: {e}")
        ws_manager.disconnect(websocket)
