import { useEffect, useRef } from 'react';
import { getApiBaseUrl } from '../utils/capacitorBridge';

export function buildWebSocketUrl(shareToken?: string): string | null {
  if (typeof window === 'undefined') return null;

  const base = getApiBaseUrl();
  let wsBase = '';

  if (base) {
    try {
      const parsed = new URL(base);
      const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      wsBase = `${wsProtocol}//${parsed.host}`;
    } catch {
      return null;
    }
  } else {
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    wsBase = `${wsProtocol}//${window.location.host}`;
  }

  const query = shareToken ? `?shareToken=${encodeURIComponent(shareToken)}` : '';
  return `${wsBase}/ws${query}`;
}

interface UseRealtimeSyncOptions {
  enabled?: boolean;
  shareToken?: string;
  onUpdate: () => void;
}

export function useRealtimeSync({
  enabled = true,
  shareToken,
  onUpdate,
}: UseRealtimeSyncOptions): void {
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  useEffect(() => {
    if (!enabled) return;

    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let heartbeatTimer: number | null = null;
    let debounceTimer: number | null = null;
    let disposed = false;
    let reconnectAttempt = 0;
    let hasConnectedOnce = false;
    let hadDisconnected = false;

    const scheduleUpdate = (delayMs = 120) => {
      if (disposed) return;
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        if (!disposed) {
          onUpdateRef.current();
        }
      }, delayMs);
    };

    const clearTimers = () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (heartbeatTimer !== null) {
        window.clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
    };

    const connect = () => {
      if (disposed) return;
      const url = buildWebSocketUrl(shareToken);
      if (!url) return;

      if (
        socket &&
        (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }

      clearTimers();

      try {
        const ws = new WebSocket(url);
        socket = ws;

        ws.onopen = () => {
          if (disposed) {
            ws.close();
            return;
          }
          reconnectAttempt = 0;

          if (hasConnectedOnce && hadDisconnected) {
            hadDisconnected = false;
            scheduleUpdate(50);
          }
          hasConnectedOnce = true;

          heartbeatTimer = window.setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              try {
                ws.send(JSON.stringify({ type: 'ping' }));
              } catch {
                // Ignore send failures on closing socket
              }
            }
          }, 25_000);
        };

        ws.onmessage = (event) => {
          if (disposed) return;
          try {
            const payload = JSON.parse(String(event.data)) as { event?: string };
            if (payload?.event === 'workspace:changed') {
              scheduleUpdate(120);
            }
          } catch {
            // Ignore malformed socket frames
          }
        };

        ws.onclose = () => {
          if (socket === ws) {
            socket = null;
          }
          clearTimers();
          if (disposed) return;

          if (hasConnectedOnce) {
            hadDisconnected = true;
          }

          const delay = Math.min(15_000, 1000 * Math.pow(2, reconnectAttempt));
          reconnectAttempt = Math.min(reconnectAttempt + 1, 5);
          reconnectTimer = window.setTimeout(connect, delay);
        };

        ws.onerror = () => {
          // Close will handle reconnection
        };
      } catch {
        const delay = Math.min(15_000, 1000 * Math.pow(2, reconnectAttempt));
        reconnectAttempt = Math.min(reconnectAttempt + 1, 5);
        reconnectTimer = window.setTimeout(connect, delay);
      }
    };

    const handleVisibilityOrOnline = () => {
      if (disposed) return;
      if (document.visibilityState === 'visible') {
        scheduleUpdate(80);
        if (!socket || socket.readyState === WebSocket.CLOSED || socket.readyState === WebSocket.CLOSING) {
          reconnectAttempt = 0;
          connect();
        }
      }
    };

    const handleOnline = () => {
      if (disposed) return;
      scheduleUpdate(80);
      if (!socket || socket.readyState === WebSocket.CLOSED || socket.readyState === WebSocket.CLOSING) {
        reconnectAttempt = 0;
        connect();
      }
    };

    connect();
    document.addEventListener('visibilitychange', handleVisibilityOrOnline);
    window.addEventListener('online', handleOnline);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibilityOrOnline);
      window.removeEventListener('online', handleOnline);
      clearTimers();
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      if (socket) {
        try {
          socket.close();
        } catch {
          // Ignore close errors
        }
        socket = null;
      }
    };
  }, [enabled, shareToken]);
}
