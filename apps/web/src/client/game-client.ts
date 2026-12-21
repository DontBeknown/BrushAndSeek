import { serverEventSchema } from '@brush-and-seek/protocol';
import type { RoomView, Seat } from '@brush-and-seek/protocol';
import type {
  RoomTransport,
  RoomConnection,
} from '../transport/room-transport';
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
  session: {
    idleExpiresAt: number;
    absoluteExpiresAt: number;
    serverAt: number;
    idleWarning: boolean;
    absoluteWarning: boolean;
  } | null;
  confirmationPending: boolean;
};
export class GameClient {
  private readonly store = new GameStore();
  private socket: RoomConnection | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private generation = 0;
  private revision = -1;
  private attempt = 0;
  private clockReference: { serverAt: number; receivedAtMs: number } | null =
    null;
  private readonly pings = new Map<string, number>();
  private pendingConfirmation: string | null = null;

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
    this.store.update({
      room: null,
      session: null,
      confirmationPending: false,
      connection: 'connecting',
      error: null,
    });
    this.open(roomId);
  }

  private open(roomId: string): void {
    const generation = ++this.generation;
    this.revision = -1;
    this.socket = this.transport.connect(roomId, {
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
            this.clockReference = {
              serverAt: event.serverAt,
              receivedAtMs: performance.now(),
            };
            this.store.update({
              room: event.data.room,
              connection: 'connected',
              error: null,
            });
            this.syncClock();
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
            if (event.replyTo === this.pendingConfirmation)
              this.pendingConfirmation = null;
            this.store.update({
              error: event.data.message,
              confirmationPending: this.pendingConfirmation !== null,
            });
            break;
          case 'session.status': {
            const current = this.store.current.session;
            if (
              current &&
              (event.serverAt < current.serverAt ||
                event.data.idleExpiresAt < current.idleExpiresAt)
            )
              return;
            if (event.replyTo === this.pendingConfirmation)
              this.pendingConfirmation = null;
            this.clockReference = {
              serverAt: event.serverAt,
              receivedAtMs: performance.now(),
            };
            this.store.update({
              session: {
                ...event.data,
                serverAt: event.serverAt,
                idleWarning:
                  event.data.idleExpiresAt < event.data.absoluteExpiresAt &&
                  event.serverAt >= event.data.idleExpiresAt - 120_000,
                absoluteWarning:
                  event.serverAt >= event.data.absoluteExpiresAt - 600_000,
              },
              confirmationPending: this.pendingConfirmation !== null,
            });
            break;
          }
          case 'clock.pong': {
            const sentAtMs = event.replyTo && this.pings.get(event.replyTo);
            if (typeof sentAtMs === 'number') {
              const receivedAtMs = performance.now();
              this.clockReference = {
                serverAt: event.serverAt + (receivedAtMs - sentAtMs) / 2,
                receivedAtMs,
              };
              this.pings.delete(event.replyTo ?? '');
            }
            break;
          }
          default: {
            const exhaustive: never = event;
            return exhaustive;
          }
        }
      },
      close: (code) => {
        if (generation !== this.generation) return;
        this.pendingConfirmation = null;
        this.pings.clear();
        this.store.update({ session: null, confirmationPending: false });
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
    this.socket?.close();
    this.socket = null;
    this.pendingConfirmation = null;
    this.pings.clear();
    this.clockReference = null;
  }

  syncClock(): void {
    if (this.store.current.connection !== 'connected') return;
    const id = crypto.randomUUID();
    this.pings.clear();
    this.pings.set(id, performance.now());
    if (!this.socket?.send({ type: 'clock.ping', id, matchId: null, data: {} }))
      this.pings.delete(id);
  }

  sessionDisplay() {
    const state = this.store.current;
    const session = state.session;
    if (
      !session ||
      state.connection !== 'connected' ||
      (!session.idleWarning && !session.absoluteWarning)
    )
      return null;
    const now = this.clockReference
      ? this.clockReference.serverAt +
        performance.now() -
        this.clockReference.receivedAtMs
      : session.serverAt;
    const expiryAt = Math.min(session.idleExpiresAt, session.absoluteExpiresAt);
    return {
      idleWarning: session.idleWarning,
      absoluteWarning: session.absoluteWarning,
      secondsLeft: Math.max(0, Math.ceil((expiryAt - now) / 1000)),
      absoluteSecondsLeft: Math.max(
        0,
        Math.ceil((session.absoluteExpiresAt - now) / 1000),
      ),
      canConfirm:
        session.idleWarning && now < expiryAt && !state.confirmationPending,
      key: `${session.idleWarning}:${session.absoluteWarning}:${session.idleExpiresAt}:${session.absoluteExpiresAt}`,
    };
  }

  confirmPresence(): void {
    if (!this.sessionDisplay()?.canConfirm) return;
    const id = crypto.randomUUID();
    this.pendingConfirmation = id;
    this.store.update({ confirmationPending: true, error: null });
    if (
      !this.socket?.send({ type: 'session.stay', id, matchId: null, data: {} })
    ) {
      this.pendingConfirmation = null;
      this.store.update({
        confirmationPending: false,
        error: 'Reconnect before confirming your presence.',
      });
    }
  }

  async leaveLobby(): Promise<boolean> {
    const roomId = this.store.current.room?.roomId;
    if (!roomId) return false;
    try {
      await this.transport.leave(roomId);
      this.disconnect();
      this.store.update({
        room: null,
        session: null,
        confirmationPending: false,
        connection: 'idle',
        error: null,
      });
      return true;
    } catch {
      this.store.update({ error: 'Could not leave the Lobby. Try again.' });
      return false;
    }
  }
}
