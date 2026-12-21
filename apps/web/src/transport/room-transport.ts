import {
  httpErrorSchema,
  seatSchema,
  SOCKET_PROTOCOL,
} from '@brush-and-seek/protocol';
import type { Seat } from '@brush-and-seek/protocol';

export type SocketHandlers = {
  message: (data: unknown) => void;
  close: (code: number) => void;
};
export interface RoomTransport {
  create(displayName: string): Promise<Seat>;
  join(roomId: string, displayName: string): Promise<Seat>;
  connect(roomId: string, handlers: SocketHandlers): () => void;
}

export class HttpRoomTransport implements RoomTransport {
  create(displayName: string): Promise<Seat> {
    return this.post('/api/v1/rooms', displayName);
  }

  join(roomId: string, displayName: string): Promise<Seat> {
    return this.post(
      `/api/v1/rooms/${encodeURIComponent(roomId)}/join`,
      displayName,
    );
  }

  private async post(path: string, displayName: string): Promise<Seat> {
    const response = await fetch(path, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName }),
    });
    const body: unknown = await response.json();
    if (!response.ok) {
      const parsed = httpErrorSchema.safeParse(body);
      throw new Error(
        parsed.success
          ? parsed.data.error.message
          : 'Could not reach the room. Try again.',
      );
    }
    return seatSchema.parse(body);
  }

  connect(roomId: string, handlers: SocketHandlers): () => void {
    const url = new URL(
      `/api/v1/rooms/${encodeURIComponent(roomId)}/socket`,
      location.origin,
    );
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(url, SOCKET_PROTOCOL);
    let disposed = false;
    socket.addEventListener('message', (event: MessageEvent<unknown>) => {
      if (!disposed) handlers.message(event.data);
    });
    socket.addEventListener('close', (event) => {
      void (async () => {
        if (disposed) return;
        let code = event.code;
        // Browsers mask failed upgrades as 1006. An authenticated read separates expiry from a network interruption.
        if (code === 1006) {
          try {
            const response = await fetch(
              `/api/v1/rooms/${encodeURIComponent(roomId)}`,
              { credentials: 'same-origin', cache: 'no-store' },
            );
            if ([401, 403, 404].includes(response.status)) code = 4001;
          } catch {
            /* Retry a transient network failure. */
          }
        }
        if (!disposed) handlers.close(code);
      })();
    });
    return () => {
      disposed = true;
      socket.close(1000, 'Leaving this view');
    };
  }
}
