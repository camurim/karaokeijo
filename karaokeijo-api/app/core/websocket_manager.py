from typing import Any, Dict, List
import json
import logging
from fastapi import WebSocket

logger = logging.getLogger("karaokeijo.websocket")


class ConnectionManager:
    """Manages active WebSocket connections and broadcasts events to all connected clients."""

    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active_connections.append(websocket)
        logger.info(f"WebSocket client connected. Total clients: {len(self.active_connections)}")

    def disconnect(self, websocket: WebSocket) -> None:
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
            logger.info(f"WebSocket client disconnected. Total clients: {len(self.active_connections)}")

    async def send_personal_message(self, message: Dict[str, Any], websocket: WebSocket) -> None:
        try:
            await websocket.send_text(json.dumps(message))
        except Exception as e:
            logger.warning(f"Error sending message to specific client: {e}")
            self.disconnect(websocket)

    async def broadcast(self, event: str, data: Any = None) -> None:
        """
        Broadcasts an event message to all connected clients.
        Structure: {"event": event_name, "data": data}
        """
        message = {
            "event": event,
            "data": data or {},
        }
        payload = json.dumps(message)
        disconnected = []

        for connection in list(self.active_connections):
            try:
                await connection.send_text(payload)
            except Exception as e:
                logger.warning(f"Failed to send to client ({e}), queuing disconnect.")
                disconnected.append(connection)

        for conn in disconnected:
            self.disconnect(conn)


# Global singleton instance
ws_manager = ConnectionManager()
