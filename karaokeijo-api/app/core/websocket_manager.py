from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Set
import json
import logging
from fastapi import WebSocket

logger = logging.getLogger("karaokeijo.websocket")


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def build_room_key(
    owner_id: Optional[Any] = None,
    session_id: Optional[Any] = None,
) -> str:
    """Gera a chave de isolamento de sala WebSocket por tenant (owner_id) e/ou session_id."""
    if owner_id is not None and session_id is not None:
        return f"tenant:{owner_id}:session:{session_id}"
    if owner_id is not None:
        return f"tenant:{owner_id}"
    if session_id is not None:
        return f"session:{session_id}"
    return "home"


@dataclass
class ClientConnection:
    websocket: WebSocket
    client_type: str  # 'player', 'mobile', 'admin'
    participant_id: Optional[int] = None
    participant_name: Optional[str] = None
    token: Optional[str] = None
    room_key: str = "home"
    owner_id: Optional[str] = None
    session_id: Optional[int] = None
    connected_at: datetime = field(default_factory=_utc_now)


class ConnectionManager:
    """
    Gerenciador nativo de conexões WebSocket para sincronização em tempo real
    entre o Player central (TV/Telão) e as telas Mobile dos participantes,
    com isolamento de salas por tenant (owner_id) e/ou session_id.
    """

    def __init__(self):
        # Mapeamento do websocket para os metadados da conexão
        self.active_connections: Dict[WebSocket, ClientConnection] = {}
        # Conexões isoladas por sala (tenant/sessão)
        self.rooms: Dict[str, Set[WebSocket]] = {}
        # Conexões ativas do Player (TV / Telão)
        self.player_connections: Set[WebSocket] = set()
        # Conexões indexadas por participant_id (um participante pode ter abas/reconexões)
        self.mobile_connections: Dict[int, Set[WebSocket]] = {}
        # Conexões mobile não autenticadas ou convidadas
        self.anonymous_mobile_connections: Set[WebSocket] = set()

    async def connect(
        self,
        websocket: WebSocket,
        client_type: str = "mobile",
        participant_id: Optional[int] = None,
        participant_name: Optional[str] = None,
        token: Optional[str] = None,
        room_key: str = "home",
        owner_id: Optional[str] = None,
        session_id: Optional[int] = None,
    ) -> ClientConnection:
        """Aceita o handshake WebSocket e registra o cliente no canal e sala adequados."""
        await websocket.accept()
        effective_room = room_key or build_room_key(owner_id=owner_id, session_id=session_id)
        conn = ClientConnection(
            websocket=websocket,
            client_type=client_type,
            participant_id=participant_id,
            participant_name=participant_name,
            token=token,
            room_key=effective_room,
            owner_id=str(owner_id) if owner_id is not None else None,
            session_id=session_id,
            connected_at=_utc_now(),
        )
        self.active_connections[websocket] = conn
        self.rooms.setdefault(effective_room, set()).add(websocket)

        if client_type == "player":
            self.player_connections.add(websocket)
            logger.info(
                f"[WS] Player central conectado. Total players: {len(self.player_connections)}"
            )
        elif participant_id is not None:
            if participant_id not in self.mobile_connections:
                self.mobile_connections[participant_id] = set()
            self.mobile_connections[participant_id].add(websocket)
            logger.info(
                f"[WS] Mobile autenticado conectado: {participant_name} (ID {participant_id}). "
                f"Total participantes: {len(self.mobile_connections)}"
            )
        else:
            self.anonymous_mobile_connections.add(websocket)
            logger.info(
                f"[WS] Mobile anônimo conectado. Total anônimos: {len(self.anonymous_mobile_connections)}"
            )

        return conn

    def disconnect(self, websocket: WebSocket) -> None:
        """Remove o cliente de todos os registros e índices."""
        conn = self.active_connections.pop(websocket, None)
        if not conn:
            return

        room_sockets = self.rooms.get(conn.room_key)
        if room_sockets:
            room_sockets.discard(websocket)
            if not room_sockets:
                self.rooms.pop(conn.room_key, None)

        if conn.client_type == "player":
            self.player_connections.discard(websocket)
            logger.info(
                f"[WS] Player central desconectado. Restantes: {len(self.player_connections)}"
            )
        elif conn.participant_id is not None:
            p_sockets = self.mobile_connections.get(conn.participant_id)
            if p_sockets:
                p_sockets.discard(websocket)
                if not p_sockets:
                    self.mobile_connections.pop(conn.participant_id, None)
            logger.info(
                f"[WS] Mobile desconectado: {conn.participant_name} (ID {conn.participant_id})"
            )
        else:
            self.anonymous_mobile_connections.discard(websocket)
            logger.info("[WS] Mobile anônimo desconectado.")

    async def send_personal_message(self, message: Dict[str, Any], websocket: WebSocket) -> bool:
        """Envia mensagem direta para uma conexão WebSocket específica."""
        try:
            await websocket.send_text(json.dumps(message))
            return True
        except Exception as e:
            logger.warning(f"[WS] Falha ao enviar mensagem direta: {e}")
            self.disconnect(websocket)
            return False

    async def send_to_participant(self, participant_id: int, event: str, data: Any = None) -> int:
        """Envia mensagem para todas as telas ativas de um participante específico."""
        sockets = self.mobile_connections.get(participant_id, set())
        if not sockets:
            return 0

        payload = json.dumps({"event": event, "data": data or {}})
        success_count = 0
        dead_connections = []

        for ws in list(sockets):
            try:
                await ws.send_text(payload)
                success_count += 1
            except Exception as e:
                logger.warning(f"[WS] Erro ao enviar para participante {participant_id}: {e}")
                dead_connections.append(ws)

        for ws in dead_connections:
            self.disconnect(ws)

        return success_count

    async def broadcast(
        self,
        event: str,
        data: Any = None,
        room_key: Optional[str] = None,
    ) -> int:
        """
        Transmite evento para os clientes conectados.
        Quando 'room_key' é fornecido, envia EXCLUSIVAMENTE para a sala daquele tenant/sessão,
        impedindo vazamento de eventos entre festas diferentes no modo SaaS.
        """
        payload = json.dumps({"event": event, "data": data or {}})
        dead_connections = []
        sent_count = 0

        if room_key is not None:
            targets = list(self.rooms.get(room_key, set()))
        else:
            targets = list(self.active_connections.keys())

        for ws in targets:
            try:
                await ws.send_text(payload)
                sent_count += 1
            except Exception as e:
                logger.warning(f"[WS] Erro durante broadcast ({event}): {e}")
                dead_connections.append(ws)

        for ws in dead_connections:
            self.disconnect(ws)

        return sent_count

    async def broadcast_to_players(
        self,
        event: str,
        data: Any = None,
        room_key: Optional[str] = None,
    ) -> int:
        """Transmite evento exclusivamente para telas de Player (TV/Telão), opcionalmente filtrado por sala."""
        payload = json.dumps({"event": event, "data": data or {}})
        dead_connections = []
        sent_count = 0

        for ws in list(self.player_connections):
            if room_key is not None:
                conn = self.active_connections.get(ws)
                if not conn or conn.room_key != room_key:
                    continue
            try:
                await ws.send_text(payload)
                sent_count += 1
            except Exception as e:
                logger.warning(f"[WS] Erro durante broadcast para players ({event}): {e}")
                dead_connections.append(ws)

        for ws in dead_connections:
            self.disconnect(ws)

        return sent_count

    async def broadcast_to_mobiles(self, event: str, data: Any = None) -> int:
        """Transmite evento exclusivamente para telas Mobile (participantes)."""
        payload = json.dumps({"event": event, "data": data or {}})
        dead_connections = []
        sent_count = 0

        # Conexões autenticadas
        for sockets in list(self.mobile_connections.values()):
            for ws in list(sockets):
                try:
                    await ws.send_text(payload)
                    sent_count += 1
                except Exception as e:
                    logger.warning(f"[WS] Erro ao enviar para mobile autenticado: {e}")
                    dead_connections.append(ws)

        # Conexões anônimas
        for ws in list(self.anonymous_mobile_connections):
            try:
                await ws.send_text(payload)
                sent_count += 1
            except Exception as e:
                logger.warning(f"[WS] Erro ao enviar para mobile anônimo: {e}")
                dead_connections.append(ws)

        for ws in dead_connections:
            self.disconnect(ws)

        return sent_count

    # =========================================================================
    # Event Emitters Especializados para o Fluxo do Jogo
    # =========================================================================

    async def notify_state_change(
        self,
        current_state: str,
        session_id: int = 1,
        game_mode: str = "infinite",
        songs_played_count: int = 0,
        total_songs_limit: int = 10,
        previous_state: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None,
    ) -> None:
        """
        Emite evento 'STATE_CHANGE':
        Transição de telas (idle, song_selection, playing, scoring_song, quiz, game_over).
        Sincroniza o telão e todos os celulares dos participantes.
        """
        payload = {
            "session_id": session_id,
            "previous_state": previous_state,
            "current_state": current_state,
            "game_mode": game_mode,
            "songs_played_count": songs_played_count,
            "total_songs_limit": total_songs_limit,
            "details": details or {},
            "timestamp": _utc_now_iso(),
        }
        await self.broadcast("STATE_CHANGE", payload)

    async def notify_track_started(
        self,
        track_data: Dict[str, Any],
        singer: Dict[str, Any],
        queue_item_id: Optional[int] = None,
    ) -> None:
        """
        Emite evento 'TRACK_STARTED':
        Início de execução de música com metadados (título, artista, URLs e cantor).
        """
        payload = {
            "queue_item_id": queue_item_id,
            "track": track_data,
            "singer": singer,
            "timestamp": _utc_now_iso(),
        }
        await self.broadcast("TRACK_STARTED", payload)

    async def notify_open_scoring(
        self,
        queue_item_id: int,
        track_title: str,
        artist: str,
        singer_id: int,
        singer_name: str,
        track_id: Optional[int] = None,
        duration_seconds: int = 30,
    ) -> None:
        """
        Emite evento 'OPEN_SCORING':
        Ativa formulário de notas (0 a 100) no celular dos participantes para avaliarem a performance.
        """
        payload = {
            "queue_item_id": queue_item_id,
            "track_id": track_id,
            "track_title": track_title,
            "artist": artist,
            "singer_id": singer_id,
            "singer_name": singer_name,
            "min_score": 0.0,
            "max_score": 100.0,
            "duration_seconds": duration_seconds,
            "timestamp": _utc_now_iso(),
        }
        await self.broadcast("OPEN_SCORING", payload)

    async def notify_score_result(
        self,
        queue_item_id: int,
        track_title: str,
        singer_id: int,
        singer_name: str,
        median_score: float,
        total_evaluations: int,
        raw_scores: List[float],
        consensus_bonus_winners: List[Dict[str, Any]],
        bonus_points_awarded: float = 2.0,
    ) -> None:
        """
        Emite evento 'SCORE_RESULT':
        Divulga a nota mediana oficial da música e os participantes premiados com o bônus de consenso (+2 pontos).
        """
        payload = {
            "queue_item_id": queue_item_id,
            "track_title": track_title,
            "singer_id": singer_id,
            "singer_name": singer_name,
            "median_score": median_score,
            "total_evaluations": total_evaluations,
            "raw_scores": raw_scores,
            "consensus_bonus_winners": consensus_bonus_winners,
            "bonus_points_awarded": bonus_points_awarded,
            "timestamp": _utc_now_iso(),
        }
        await self.broadcast("SCORE_RESULT", payload)

    async def notify_quiz_question(
        self,
        question_id: int,
        question: str,
        options: List[str],
        difficulty: str = "medium",
        category: str = "geral",
        time_limit_seconds: int = 15,
    ) -> None:
        """
        Emite evento 'QUIZ_QUESTION':
        Dispara a pergunta e as 4 alternativas simultaneamente para todos os celulares e telão.
        Nota de segurança: O índice da resposta correta é omitido da mensagem para evitar trapaça.
        """
        payload = {
            "question_id": question_id,
            "question": question,
            "options": options,
            "difficulty": difficulty,
            "category": category,
            "time_limit_seconds": time_limit_seconds,
            "timestamp": _utc_now_iso(),
        }
        await self.broadcast("QUIZ_QUESTION", payload)

    async def notify_quiz_result(
        self,
        question_id: int,
        correct_option_index: int,
        correct_option_text: str,
        fastest_participant: Optional[Dict[str, Any]],
        scores_update: List[Dict[str, Any]],
    ) -> None:
        """
        Emite evento 'QUIZ_RESULT':
        Informa quem foi o mais rápido a acertar e atualiza os placares parciais.
        """
        payload = {
            "question_id": question_id,
            "correct_option_index": correct_option_index,
            "correct_option_text": correct_option_text,
            "fastest_participant": fastest_participant,
            "scores_update": scores_update,
            "timestamp": _utc_now_iso(),
        }
        await self.broadcast("QUIZ_RESULT", payload)

    async def notify_game_over(
        self,
        champion: Dict[str, Any],
        podium: List[Dict[str, Any]],
        session_id: int = 1,
        total_songs_played: int = 0,
        leaderboard: Optional[List[Dict[str, Any]]] = None,
        session_summary: Optional[Dict[str, Any]] = None,
    ) -> None:
        """
        Emite evento 'GAME_OVER':
        Exibe o pódio e o grande campeão da rodada ou campeonato.
        """
        payload = {
            "session_id": session_id,
            "champion": champion,
            "podium": podium,
            "total_songs_played": total_songs_played,
            "leaderboard": leaderboard or [],
            "session_summary": session_summary or {},
            "timestamp": _utc_now_iso(),
        }
        await self.broadcast("GAME_OVER", payload)

    def get_stats(self) -> Dict[str, Any]:
        """Retorna estatísticas de conexões ativas e salas isoladas."""
        return {
            "total_connections": len(self.active_connections),
            "players_connected": len(self.player_connections),
            "authenticated_mobiles": len(self.mobile_connections),
            "anonymous_mobiles": len(self.anonymous_mobile_connections),
            "rooms_count": len(self.rooms),
        }


# Global singleton instance
ws_manager = ConnectionManager()
