import json
import logging
from typing import Optional
from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect, status
from app.core.database import SessionLocal
from app.core.security import decode_jwt_token
from app.core.websocket_manager import build_room_key, ws_manager
from app.models.models import Participant
from app.services.player_service import (
    calculate_leaderboard,
    get_current_playing_track,
    get_current_voting_options,
    get_or_create_game_session,
    get_or_create_settings,
)

logger = logging.getLogger("karaokeijo.websocket_router")
router = APIRouter(tags=["WebSocket"])


async def handle_websocket_connection(
    websocket: WebSocket,
    token: Optional[str] = None,
    client_type: Optional[str] = None,
    session_id: Optional[int] = None,
    owner_id: Optional[str] = None,
    access_token: Optional[str] = None,
) -> None:
    """
    Controlador central de ciclo de vida de WebSocket para o Player e Mobile.
    Realiza autenticação de participantes, isolamento de sala por tenant/sessão e envio de snapshot inicial.
    """
    resolved_client_type = "mobile"
    participant = None
    resolved_owner_id: Optional[str] = owner_id
    db = SessionLocal()

    try:
        # Resolve owner_id a partir do JWT (Player / Admin no modo SaaS)
        if access_token and not resolved_owner_id:
            try:
                jwt_payload = decode_jwt_token(access_token, expected_type="access")
                resolved_owner_id = str(jwt_payload.get("sub"))
            except Exception as exc:
                logger.warning(f"[WS Auth] JWT inválido no handshake: {exc}")
                await websocket.close(
                    code=status.WS_1008_POLICY_VIOLATION,
                    reason="Token JWT inválido ou expirado.",
                )
                return

        # 1. Identificação do Player central (TV/Telão)
        if (
            (token and token.strip().upper() in ("PLAYER", "TELAO", "TV"))
            or (client_type and client_type.strip().lower() == "player")
        ):
            resolved_client_type = "player"
        # 2. Identificação do participante Mobile por token ou session_id
        elif token:
            participant = (
                db.query(Participant)
                .filter((Participant.token == token) | (Participant.session_id == token))
                .first()
            )
            if not participant:
                logger.warning(f"[WS Auth] Token inválido: {token}")
                await websocket.close(
                    code=status.WS_1008_POLICY_VIOLATION,
                    reason="Participante não encontrado para o token fornecido.",
                )
                return

            if not participant.is_active:
                logger.warning(f"[WS Auth] Participante inativo tentou conectar: {participant.name}")
                await websocket.close(
                    code=status.WS_1008_POLICY_VIOLATION,
                    reason="Este participante está inativo na sessão.",
                )
                return

            if participant.owner_id is not None and not resolved_owner_id:
                resolved_owner_id = str(participant.owner_id)

            resolved_client_type = "mobile"
        else:
            # Sem token informado: se solicitado player, player; caso contrário mobile anônimo/espectador
            resolved_client_type = "player" if client_type == "player" else "mobile"

        room_key = build_room_key(owner_id=resolved_owner_id, session_id=session_id)

        # 3. Registra a conexão autenticada e isolada na sala do WebSocket Manager
        await ws_manager.connect(
            websocket=websocket,
            client_type=resolved_client_type,
            participant_id=participant.id if participant else None,
            participant_name=participant.name if participant else None,
            token=participant.token if participant else token,
            room_key=room_key,
            owner_id=resolved_owner_id,
            session_id=session_id,
        )

        # 4. Prepara e despacha o snapshot inicial de estado para o cliente
        game_session = get_or_create_game_session(db)
        settings = get_or_create_settings(db)
        current_track = get_current_playing_track(db)
        leaderboard = calculate_leaderboard(db)
        voting_options = get_current_voting_options(db) if settings.is_voting_active else []

        initial_state = {
            "client_type": resolved_client_type,
            "room_key": room_key,
            "owner_id": resolved_owner_id,
            "participant": {
                "id": participant.id,
                "name": participant.name,
                "token": participant.token,
                "score_music": participant.score_music,
                "score_quiz": participant.score_quiz,
                "total_score": participant.total_score,
            }
            if participant
            else None,
            "session": {
                "id": game_session.id,
                "game_mode": game_session.game_mode,
                "championship_submode": game_session.championship_submode,
                "total_songs_limit": game_session.total_songs_limit,
                "songs_played_count": game_session.songs_played_count,
                "selection_mode": game_session.selection_mode,
                "state": game_session.state,
                "is_active": game_session.is_active,
            },
            "selection_mode": settings.selection_mode,
            "is_voting_active": settings.is_voting_active,
            "current_track": current_track,
            "voting_options": voting_options,
            "leaderboard": leaderboard,
        }

        await ws_manager.send_personal_message(
            {"event": "INITIAL_STATE", "data": initial_state},
            websocket,
        )

    except Exception as e:
        logger.error(f"[WS Connect Error] Falha na inicialização do WebSocket: {e}", exc_info=True)
    finally:
        db.close()

    # 5. Loop de escuta para batimentos cardíacos (PING/PONG) e desconexão
    try:
        while True:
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
        logger.warning(f"[WS Error] Erro inesperado no cliente WebSocket: {e}")
        ws_manager.disconnect(websocket)


@router.websocket("/ws/session")
async def websocket_session_endpoint(
    websocket: WebSocket,
    token: Optional[str] = Query(None, description="Token de acesso do participante ou 'PLAYER'"),
    client_type: Optional[str] = Query(None, description="Tipo de cliente ('player' ou 'mobile')"),
    session_id: Optional[int] = Query(None, description="ID da sessão para isolamento de sala"),
    owner_id: Optional[str] = Query(None, description="UUID do tenant (assinante) para isolamento de sala"),
    access_token: Optional[str] = Query(None, description="JWT do assinante/player no modo SaaS"),
):
    """
    Canal WebSocket autenticado e isolado por sala (owner_id / session_id)
    para Telão (Player) e Celulares (Mobile).
    """
    await handle_websocket_connection(
        websocket,
        token=token,
        client_type=client_type,
        session_id=session_id,
        owner_id=owner_id,
        access_token=access_token,
    )


@router.websocket("/ws")
async def websocket_legacy_endpoint(
    websocket: WebSocket,
    token: Optional[str] = Query(None),
    client_type: Optional[str] = Query(None),
):
    """Rota legada mantida para retrocompatibilidade com versões anteriores dos clientes."""
    await handle_websocket_connection(websocket, token=token, client_type=client_type)
