import {
  httpErrorSchema,
  seatSchema,
  SOCKET_PROTOCOL,
  pictureSchema,
} from '@brush-and-seek/protocol';
import type {
  Seat,
  LobbyAction,
  Picture,
  PresetId,
} from '@brush-and-seek/protocol';

export type SocketHandlers = {
  message: (data: unknown) => void;
  close: (code: number) => void;
};
export interface RoomTransport {
  uploadPicture(
    roomId: string,
    matchId: string,
    slot: number,
    bytes: Blob,
    signal?: AbortSignal,
  ): Promise<Picture>;
  create(displayName: string): Promise<Seat>;
  join(roomId: string, displayName: string): Promise<Seat>;
  leave(roomId: string): Promise<void>;
  setPreset(
    roomId: string,
    matchId: string,
    slot: number,
    presetId: PresetId,
    signal?: AbortSignal,
  ): Promise<Picture>;
  connect(roomId: string, handlers: SocketHandlers): RoomConnection;
}
export type RoomConnection = {
  close: () => void;
  send: (action: LobbyAction) => boolean;
};

export class HttpRoomTransport implements RoomTransport {
  async uploadPicture(
    roomId: string,
    matchId: string,
    slot: number,
    bytes: Blob,
    signal?: AbortSignal,
  ): Promise<Picture> {
    const response = await fetch(
      `/api/v1/rooms/${encodeURIComponent(roomId)}/matches/${encodeURIComponent(matchId)}/pictures/${slot}`,
      {
        method: 'PUT',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'image/webp' },
        body: bytes,
        ...(signal ? { signal } : {}),
      },
    );
    return pictureSchema.parse(await this.readResponse(response));
  }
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
    return seatSchema.parse(await this.readResponse(response));
  }

  private async readResponse(response: Response): Promise<unknown> {
    const body: unknown = await response.json();
    if (!response.ok) {
      const parsed = httpErrorSchema.safeParse(body);
      throw new Error(
        parsed.success
          ? parsed.data.error.message +
              (parsed.data.error.retryAfterMs
                ? ` Try again in ${Math.ceil(parsed.data.error.retryAfterMs / 1000)} seconds.`
                : '')
          : 'Could not reach the room. Try again.',
      );
    }
    return body;
  }

  async setPreset(
    roomId: string,
    matchId: string,
    slot: number,
    presetId: PresetId,
    signal?: AbortSignal,
  ): Promise<Picture> {
    const response = await fetch(
      `/api/v1/rooms/${encodeURIComponent(roomId)}/matches/${encodeURIComponent(matchId)}/pictures/${slot}`,
      {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ presetId }),
        ...(signal ? { signal } : {}),
      },
    );
    return pictureSchema.parse(await this.readResponse(response));
  }

  async leave(roomId: string): Promise<void> {
    const response = await fetch(
      `/api/v1/rooms/${encodeURIComponent(roomId)}/leave`,
      {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      },
    );
    if (!response.ok) throw new Error('Could not leave the Lobby. Try again.');
  }

  connect(roomId: string, handlers: SocketHandlers): RoomConnection {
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
    return {
      close: () => {
        disposed = true;
        socket.close(1000, 'Leaving this view');
      },
      send: (action) => {
        if (disposed || socket.readyState !== WebSocket.OPEN) return false;
        socket.send(JSON.stringify(action));
        return true;
      },
    };
  }
}
