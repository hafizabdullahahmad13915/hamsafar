from app.routers.auth import router as auth_router
from app.routers.rides import router as rides_router
from app.routers.bids import router as bids_router
from app.routers.websocket import router as ws_router
from app.routers.admin import router as admin_router

__all__ = [
    "auth_router",
    "rides_router",
    "bids_router",
    "ws_router",
    "admin_router",
]

