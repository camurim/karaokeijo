from app.api.v1.admin import router as admin_router
from app.api.v1.mobile import router as mobile_router
from app.api.v1.player import router as player_router

__all__ = ["admin_router", "mobile_router", "player_router"]
