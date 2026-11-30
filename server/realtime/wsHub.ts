import type { Server as HttpServer } from 'http';
import { WebSocket, WebSocketServer } from 'ws';

export type RealtimeEventType =
  | 'folder:created'
  | 'folder:updated'
  | 'folder:deleted'
  | 'file:uploaded'
  | 'file:updated'
  | 'file:deleted'
  | 'bulk:moved'
  | 'bulk:copied'
  | 'bulk:deleted'
  | 'trash:restored'
  | 'trash:purged'
  | 'trash:emptied'
  | 'favorite:toggled'
  | 'share:created'
  | 'share:revoked';

export interface RealtimeEvent {
  type: RealtimeEventType;
  workspaceId: string;
  folderIds?: (string | null)[];
  itemId?: string;
  shareToken?: string;
  timestamp: number;
}

interface TrackedSocket extends WebSocket {
  isAlive?: boolean;
  shareToken?: string | null;
}

let wss: WebSocketServer | null = null;

export function attachWebSocketServer(httpServer: HttpServer): WebSocketServer {
  if (wss) return wss;

  const server = new WebSocketServer({ noServer: true });
  wss = server;

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const parsed = new URL(request.url || '/', 'http://localhost');
      if (parsed.pathname !== '/ws') {
        return;
      }

      const shareToken = parsed.searchParams.get('shareToken')?.trim() || null;

      server.handleUpgrade(request, socket, head, (ws) => {
        const client = ws as TrackedSocket;
        client.isAlive = true;
        client.shareToken = shareToken;

        client.on('pong', () => {
          client.isAlive = true;
        });

        client.on('message', (raw) => {
          try {
            const msg = JSON.parse(raw.toString()) as { type?: string };
            if (msg?.type === 'ping') {
              client.send(JSON.stringify({ event: 'pong', timestamp: Date.now() }));
            }
          } catch {
            // Ignore malformed client messages
          }
        });

        client.send(
          JSON.stringify({
            event: 'connected',
            timestamp: Date.now(),
          })
        );
      });
    } catch {
      socket.destroy();
    }
  });

  const heartbeat = setInterval(() => {
    for (const rawClient of server.clients) {
      const client = rawClient as TrackedSocket;
      if (client.isAlive === false) {
        client.terminate();
        continue;
      }
      client.isAlive = false;
      try {
        client.ping();
      } catch {
        client.terminate();
      }
    }
  }, 30_000);

  server.on('close', () => {
    clearInterval(heartbeat);
  });

  return server;
}

export function broadcastRealtimeEvent(
  event: Omit<RealtimeEvent, 'timestamp'>
): void {
  if (!wss) return;

  const payload = JSON.stringify({
    event: 'workspace:changed',
    data: {
      ...event,
      timestamp: Date.now(),
    },
  });

  for (const rawClient of wss.clients) {
    const client = rawClient as TrackedSocket;
    if (client.readyState !== WebSocket.OPEN) continue;

    // Public share viewers receive share-relevant or workspace updates
    if (client.shareToken && event.shareToken && client.shareToken !== event.shareToken) {
      continue;
    }

    try {
      client.send(payload);
    } catch {
      // Ignore send errors on closing sockets
    }
  }
}
