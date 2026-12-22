import asyncio
import json
import logging
from typing import Dict, List, Optional
from fastapi import WebSocket, WebSocketDisconnect

logger = logging.getLogger("humsafar.websocket")


class ConnectionManager:
    """
    Manages active WebSocket connections for:
    1. Ride-specific rooms (/ws/rides/{ride_id}) - synchronizing passenger & driver on that ride.
    2. Global dispatch channel (/ws/rides) - streaming new rides and status updates to drivers & admin.
    """

    def __init__(self):
        # Maps ride_id -> list of active WebSocket connections
        self.ride_rooms: Dict[int, List[WebSocket]] = {}
        # Global connections (e.g. driver dispatch feed, admin console)
        self.global_clients: List[WebSocket] = []
        # Main event loop reference
        self.loop: Optional[asyncio.AbstractEventLoop] = None

    def set_loop(self, loop: asyncio.AbstractEventLoop):
        self.loop = loop

    async def connect_ride(self, websocket: WebSocket, ride_id: int):
        await websocket.accept()
        if ride_id not in self.ride_rooms:
            self.ride_rooms[ride_id] = []
        self.ride_rooms[ride_id].append(websocket)
        logger.info(f"WebSocket client connected to ride room #{ride_id} (Total: {len(self.ride_rooms[ride_id])})")

    def disconnect_ride(self, websocket: WebSocket, ride_id: int):
        if ride_id in self.ride_rooms and websocket in self.ride_rooms[ride_id]:
            self.ride_rooms[ride_id].remove(websocket)
            logger.info(f"WebSocket client disconnected from ride room #{ride_id}")
            if not self.ride_rooms[ride_id]:
                del self.ride_rooms[ride_id]

    async def connect_global(self, websocket: WebSocket):
        await websocket.accept()
        self.global_clients.append(websocket)
        logger.info(f"WebSocket client connected to global feed (Total: {len(self.global_clients)})")

    def disconnect_global(self, websocket: WebSocket):
        if websocket in self.global_clients:
            self.global_clients.remove(websocket)
            logger.info(f"WebSocket client disconnected from global feed")

    async def broadcast_to_ride(self, ride_id: int, message: dict):
        """Send message to all clients listening to a specific ride."""
        if ride_id not in self.ride_rooms:
            return
        dead_sockets = []
        for socket in list(self.ride_rooms.get(ride_id, [])):
            try:
                await socket.send_json(message)
            except Exception as e:
                logger.warning(f"Failed to send to client in ride #{ride_id}: {e}")
                dead_sockets.append(socket)
        for dead in dead_sockets:
            self.disconnect_ride(dead, ride_id)

    async def broadcast_global(self, message: dict):
        """Send message to all clients on the global dispatch channel."""
        dead_sockets = []
        for socket in list(self.global_clients):
            try:
                await socket.send_json(message)
            except Exception as e:
                logger.warning(f"Failed to send to global client: {e}")
                dead_sockets.append(socket)
        for dead in dead_sockets:
            self.disconnect_global(dead)

    def broadcast_sync(self, ride_id: Optional[int], message: dict):
        """
        Thread-safe broadcast helper that can be called from synchronous
        FastAPI endpoint worker threads.
        """
        coro = self.broadcast_to_ride(ride_id, message) if ride_id else self.broadcast_global(message)
        if self.loop and self.loop.is_running():
            asyncio.run_coroutine_threadsafe(coro, self.loop)
        else:
            try:
                loop = asyncio.get_running_loop()
                loop.create_task(coro)
            except RuntimeError:
                asyncio.run(coro)


# Singleton manager instance
ws_manager = ConnectionManager()
