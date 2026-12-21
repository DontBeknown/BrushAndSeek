import { serverEventSchema } from '@brush-and-seek/protocol';
import type { RoomView, Seat } from '@brush-and-seek/protocol';
import type { RoomTransport } from '../transport/room-transport';
import { GameStore } from './game-store';

export type ClientState = {
  room: RoomView | null;
  connection:
    | 'idle'
    | 'connecting'
    | 'connected'
    | 'reconnecting'
    | 'offline'
    | 'replaced'
    | 'expired';
  error: string | null;
};
export class GameClient {
  private readonly store = new GameStore();
  private stopSocket: (() => void) | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private generation = 0;
  private revision = -1;
  private attempt = 0;

  constructor(private readonly transport: RoomTransport) {}

  subscribe(listener: (state: ClientState) => void): () => void {
    return this.store.subscribe(listener);
  }

  async createLobby(displayName: string): Promise<Seat | null> {
    return this.takeSeat(() => this.transport.create(displayName));
  }

  async joinLobby(roomId: string, displayName: string): Promise<Seat | null> {
    return this.takeSeat(() => this.transport.join(roomId, displayName));
  }

  private async takeSeat(request: () => Promise<Seat>): Promise<Seat | null> {
    this.store.update({ error: null, connection: 'connecting' });
    try {
      const seat = await request();
      this.resume(seat.roomId);
      return seat;
    } catch (error: unknown) {
      this.store.update({
        connection: 'idle',
        error:
          error instanceof Error
            ? error.message
            : 'Could not reach the room. Try again.',
      });
      return null;
    }
  }

  resume(roomId: string): void {
    this.disconnect();
    this.attempt = 0;
    this.store.update({ room: null, connection: 'connecting', error: null });
    this.open(roomId);
  }

  private open(roomId: string): void {
    const generation = ++this.generation;
    this.revision = -1;
    this.stopSocket = this.transport.connect(roomId, {
      message: (data) => {
        if (generation !== this.generation) return;
        let input: unknown;
        try {
          input = typeof data === 'string' ? JSON.parse(data) : null;
        } catch {
          return;
        }
        const parsed = serverEventSchema.safeParse(input);
        if (!parsed.success) return;
        const event = parsed.data;
        switch (event.type) {
          case 'state.snapshot':
            if (
              event.data.room.roomId !== roomId ||
              event.revision < this.revision
            )
              return;
            this.revision = event.revision;
            this.attempt = 0;
            this.store.update({
              room: event.data.room,
              connection: 'connected',
              error: null,
            });
            break;
          case 'lobby.updated':
            if (
              !this.store.current.room ||
              this.revision < 0 ||
              event.revision <= this.revision ||
              event.data.roomId !== roomId
            )
              return;
            this.revision = event.revision;
            this.store.update({ room: event.data });
            break;
          case 'error':
            this.store.update({ error: event.data.message });
            break;
          case 'session.status':
          case 'clock.pong':
            break;
          default: {
            const exhaustive: never = event;
            return exhaustive;
          }
        }
      },
      close: (code) => {
        if (generation !== this.generation) return;
        if (code === 4009 || code === 4001) {
          this.store.update({
            room: null,
            connection: code === 4009 ? 'replaced' : 'expired',
            error:
              code === 4009
                ? 'This game is open in another tab.'
                : 'Your guest session has expired or this room is no longer available.',
          });
          return;
        }
        if (code === 1000) {
          this.store.update({ connection: 'offline' });
          return;
        }
        this.store.update({ connection: 'reconnecting' });
        const delayMs = Math.min(
          10_000,
          500 * 2 ** Math.min(this.attempt++, 5) * (1 + Math.random() * 0.5),
        );
        this.retryTimer = setTimeout(() => {
          if (generation === this.generation) this.open(roomId);
        }, delayMs);
      },
    });
  }

  disconnect(): void {
    this.generation++;
    clearTimeout(this.retryTimer);
    this.stopSocket?.();
    this.stopSocket = null;
  }
}
