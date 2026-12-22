import json
import logging
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from app.websocket import ws_manager

logger = logging.getLogger("humsafar.websocket")
router = APIRouter(tags=["WebSockets"])


@router.websocket("/ws/rides/{ride_id}")
async def ride_websocket_endpoint(websocket: WebSocket, ride_id: int):
    """
    WebSocket connection for a specific ride.
    Used by passenger and bidding/assigned drivers to receive real-time updates:
    - New counter-offers/bids placed
    - Bid accepted
    - Ride started (PIN verified)
    - Ride completed
    """
    await ws_manager.connect_ride(websocket, ride_id)
    try:
        # Send initial confirmation message
        await websocket.send_json({
            "event": "CONNECTED",
            "ride_id": ride_id,
            "message": f"Connected to live updates for Ride #{ride_id}",
        })
        while True:
            # Keep connection alive and receive client pings/messages
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
            else:
                try:
                    payload = json.loads(data)
                    if payload.get("type") == "ping" or payload.get("event") == "ping":
                        await websocket.send_json({"event": "pong"})
                except Exception:
                    pass
    except WebSocketDisconnect:
        ws_manager.disconnect_ride(websocket, ride_id)
    except Exception as e:
        logger.warning(f"Error on ride #{ride_id} websocket: {e}")
        ws_manager.disconnect_ride(websocket, ride_id)


@router.websocket("/ws/rides")
async def global_rides_websocket_endpoint(websocket: WebSocket):
    """
    Global WebSocket connection for drivers and dispatch monitoring.
    Broadcasts new ride requests and updates across all active rides.
    """
    await ws_manager.connect_global(websocket)
    try:
        await websocket.send_json({
            "event": "CONNECTED",
            "message": "Connected to HumSafar Global Dispatch Feed",
        })
        while True:
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
            else:
                try:
                    payload = json.loads(data)
                    if payload.get("type") == "ping" or payload.get("event") == "ping":
                        await websocket.send_json({"event": "pong"})
                except Exception:
                    pass
    except WebSocketDisconnect:
        ws_manager.disconnect_global(websocket)
    except Exception as e:
        logger.warning(f"Error on global websocket: {e}")
        ws_manager.disconnect_global(websocket)
