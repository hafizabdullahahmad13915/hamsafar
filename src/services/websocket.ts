/**
 * HumSafar Real-Time WebSocket Service & React Hooks
 * Manages live WebSocket subscriptions for:
 * 1. Ride Room: /ws/rides/{ride_id} - Synchronizes Passenger and Driver on active ride
 * 2. Global Dispatch: /ws/rides - Live ride requests for Drivers and Dispatch
 */

import { useEffect, useRef, useState } from "react";
import { API_BASE_URL, Bid, Ride, User } from "./api";

export type WebSocketEvent =
  | { event: "CONNECTED"; ride_id?: number; message: string }
  | { event: "NEW_BID"; ride_id: number; bid: Bid; ride_status?: string }
  | {
      event: "BID_ACCEPTED";
      ride_id: number;
      bid_id: number;
      driver_id: number;
      fare: number;
      final_fare?: number;
      status: string;
      driver?: User | null;
      ride?: Ride | null;
    }
  | { event: "PIN_VERIFIED"; ride_id: number; status: string }
  | { event: "RIDE_STARTED"; ride_id: number; status: string }
  | { event: "RIDE_COMPLETED"; ride_id: number; status: string }
  | { event: "EMERGENCY_TRIGGERED"; ride_id: number; is_emergency: boolean; status: string; message?: string }
  | { event: "EMERGENCY_RESOLVED"; ride_id: number; is_emergency: boolean }
  | { event: "DRIVER_KYC_UPDATED"; driver_id: number; driver_name?: string; is_verified: boolean; is_active: boolean }
  | { event: "RIDE_REQUESTED"; ride: Ride }
  | { event: "RIDE_UPDATED"; ride_id: number; status: string; driver_id?: number }
  | { event: string; [key: string]: any };

/**
 * Derives the correct ws:// or wss:// URL from import.meta.env.VITE_API_URL
 * (with trailing slashes stripped and no hardcoded localhost/127.0.0.1).
 */
export function getWebSocketBaseUrl(): string {
  const rawBase = (import.meta.env.VITE_API_URL ?? API_BASE_URL ?? "")
    .trim()
    .replace(/\/+$/, "");

  if (!rawBase) {
    if (typeof window !== "undefined") {
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      return `${protocol}//${window.location.host}`;
    }
    return "";
  }
  if (rawBase.startsWith("https://")) {
    return rawBase.replace(/^https:\/\//, "wss://");
  }
  if (rawBase.startsWith("http://")) {
    return rawBase.replace(/^http:\/\//, "ws://");
  }
  if (rawBase.startsWith("wss://") || rawBase.startsWith("ws://")) {
    return rawBase;
  }
  return `wss://${rawBase}`;
}

interface SocketHandlers {
  onConnect?: () => void;
  onDisconnect?: () => void;
  onMessage?: (data: WebSocketEvent) => void;
  onError?: (err: Event) => void;
}

interface ManagedSocket {
  close: () => void;
  send: (data: any) => void;
}

/**
 * Creates a managed resilient WebSocket connection with heartbeat and auto-reconnect
 */
function createManagedSocket(path: string, handlers: SocketHandlers): ManagedSocket {
  const wsUrl = `${getWebSocketBaseUrl()}${path}`;
  let ws: WebSocket | null = null;
  let pingTimer: any = null;
  let reconnectTimer: any = null;
  let isClosedManually = false;
  let retryCount = 0;

  function connect() {
    if (isClosedManually) return;

    try {
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        retryCount = 0;
        handlers.onConnect?.();
        // Start ping heartbeat every 15s to keep connection alive
        clearInterval(pingTimer);
        pingTimer = setInterval(() => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send("ping");
          }
        }, 15000);
      };

      ws.onmessage = (event) => {
        if (event.data === "pong") return;
        try {
          const parsed = JSON.parse(event.data);
          handlers.onMessage?.(parsed as WebSocketEvent);
        } catch {
          // If non-JSON text message
          handlers.onMessage?.({ event: "MESSAGE", raw: event.data });
        }
      };

      ws.onerror = (err) => {
        handlers.onError?.(err);
      };

      ws.onclose = () => {
        clearInterval(pingTimer);
        handlers.onDisconnect?.();
        if (!isClosedManually) {
          // Exponential backoff reconnect: 1s, 2s, 4s, capped at 8s
          const delay = Math.min(8000, 1000 * Math.pow(1.5, retryCount++));
          clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(connect, delay);
        }
      };
    } catch (e) {
      console.warn(`[HumSafar WS] Connection setup failed for ${path}:`, e);
      if (!isClosedManually) {
        reconnectTimer = setTimeout(connect, 3000);
      }
    }
  }

  connect();

  return {
    close: () => {
      isClosedManually = true;
      clearInterval(pingTimer);
      clearTimeout(reconnectTimer);
      if (ws) {
        ws.close();
      }
    },
    send: (data: any) => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        const payload = typeof data === "string" ? data : JSON.stringify(data);
        ws.send(payload);
      }
    },
  };
}

/**
 * Connect to ride room /ws/rides/{ride_id}
 */
export function connectRideWebSocket(rideId: number, handlers: SocketHandlers): ManagedSocket {
  return createManagedSocket(`/ws/rides/${rideId}`, handlers);
}

/**
 * Connect to global dispatch /ws/rides
 */
export function connectGlobalWebSocket(handlers: SocketHandlers): ManagedSocket {
  return createManagedSocket(`/ws/rides`, handlers);
}

/**
 * React Hook: Subscribe to live updates for a specific ride
 */
export function useRideWebSocket(
  rideId: number | null | undefined,
  onEvent: (event: WebSocketEvent) => void
) {
  const [isConnected, setIsConnected] = useState(false);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!rideId) {
      setIsConnected(false);
      return;
    }

    const socket = connectRideWebSocket(rideId, {
      onConnect: () => {
        console.log(`[HumSafar WS] Connected to Ride #${rideId}`);
        setIsConnected(true);
      },
      onDisconnect: () => {
        setIsConnected(false);
      },
      onMessage: (event) => {
        onEventRef.current(event);
      },
    });

    return () => {
      socket.close();
      setIsConnected(false);
    };
  }, [rideId]);

  return { isConnected };
}

/**
 * React Hook: Subscribe to global driver dispatch feed
 */
export function useGlobalRidesWebSocket(
  enabled: boolean,
  onEvent: (event: WebSocketEvent) => void
) {
  const [isConnected, setIsConnected] = useState(false);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!enabled) {
      setIsConnected(false);
      return;
    }

    const socket = connectGlobalWebSocket({
      onConnect: () => {
        console.log("[HumSafar WS] Connected to Global Dispatch feed");
        setIsConnected(true);
      },
      onDisconnect: () => {
        setIsConnected(false);
      },
      onMessage: (event) => {
        onEventRef.current(event);
      },
    });

    return () => {
      socket.close();
      setIsConnected(false);
    };
  }, [enabled]);

  return { isConnected };
}
