export type LobbySeat = { playerId: string; displayName: string };
type RetainedSeat = LobbySeat & {
  joinOrder: number;
  connected: boolean;
  seatUntil: number | null;
};
export type LobbyCheckpoint = {
  version: 2;
  roomId: string;
  hostPlayerId: string | null;
  revision: number;
  players: RetainedSeat[];
  nextJoinOrder: number;
  hostUntil: number | null;
  emptyUntil: number | null;
  closed: boolean;
};
const SEAT_GRACE_MS = 30_000;
const EMPTY_GRACE_MS = 300_000;

export class LobbyError extends Error {
  constructor(
    public readonly code:
      | 'ROOM_FULL'
      | 'UNAUTHORIZED'
      | 'INVALID_INPUT'
      | 'LOBBY_RECOVERING'
      | 'ROOM_CLOSED',
  ) {
    super(code);
  }
}

export class Lobby {
  private readonly state: LobbyCheckpoint;
  constructor(roomId: string, checkpoint?: LobbyCheckpoint) {
    this.state = checkpoint
      ? {
          ...checkpoint,
          players: checkpoint.players.map((seat) => ({ ...seat })),
        }
      : {
          version: 2,
          roomId,
          hostPlayerId: null,
          revision: 0,
          players: [],
          nextJoinOrder: 1,
          hostUntil: null,
          emptyUntil: null,
          closed: false,
        };
  }

  static restore(input: unknown): Lobby {
    const record = (value: unknown): value is Record<string, unknown> =>
      typeof value === 'object' && value !== null;
    const integer = (value: unknown): value is number =>
      typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
    const deadline = (value: unknown): value is number | null =>
      value === null || integer(value);
    if (
      !record(input) ||
      input.version !== 2 ||
      typeof input.roomId !== 'string' ||
      !(
        input.hostPlayerId === null || typeof input.hostPlayerId === 'string'
      ) ||
      !integer(input.revision) ||
      !integer(input.nextJoinOrder) ||
      !deadline(input.hostUntil) ||
      !deadline(input.emptyUntil) ||
      typeof input.closed !== 'boolean' ||
      !Array.isArray(input.players) ||
      input.players.length > 6
    )
      throw new Error('Invalid Lobby checkpoint');
    const players = input.players.map((value: unknown) => {
      if (
        !record(value) ||
        typeof value.playerId !== 'string' ||
        typeof value.displayName !== 'string' ||
        !integer(value.joinOrder) ||
        typeof value.connected !== 'boolean' ||
        !deadline(value.seatUntil)
      )
        throw new Error('Invalid Lobby seat checkpoint');
      return {
        playerId: value.playerId,
        displayName: value.displayName,
        joinOrder: value.joinOrder,
        connected: value.connected,
        seatUntil: value.seatUntil,
      };
    });
    return new Lobby(input.roomId, {
      version: 2,
      roomId: input.roomId,
      hostPlayerId: input.hostPlayerId,
      revision: input.revision,
      nextJoinOrder: input.nextJoinOrder,
      hostUntil: input.hostUntil,
      emptyUntil: input.emptyUntil,
      closed: input.closed,
      players,
    });
  }

  join(seat: LobbySeat, at: number): void {
    this.advanceTo(at);
    this.requireOpen();
    if (this.state.emptyUntil !== null)
      throw new LobbyError('LOBBY_RECOVERING');
    if (this.state.players.some((player) => player.playerId === seat.playerId))
      throw new LobbyError('INVALID_INPUT');
    if (this.state.players.length >= 6) throw new LobbyError('ROOM_FULL');
    this.state.players.push({
      ...seat,
      joinOrder: this.state.nextJoinOrder++,
      connected: false,
      seatUntil: this.connected().length ? at + SEAT_GRACE_MS : null,
    });
    this.state.hostPlayerId ??= seat.playerId;
    this.state.revision++;
  }

  connect(playerId: string, at: number): void {
    this.advanceTo(at);
    this.requireOpen();
    const seat = this.requireSeat(playerId);
    if (seat.connected) return;
    if (this.state.emptyUntil !== null) {
      this.state.emptyUntil = null;
      for (const player of this.state.players)
        if (!player.connected) player.seatUntil = at + SEAT_GRACE_MS;
    }
    seat.connected = true;
    seat.seatUntil = null;
    if (this.state.hostPlayerId === null) this.state.hostPlayerId = playerId;
    if (this.state.hostPlayerId === playerId) this.state.hostUntil = null;
    this.state.revision++;
  }

  disconnect(playerId: string, at: number): void {
    this.advanceTo(at);
    const seat = this.state.players.find(
      (player) => player.playerId === playerId,
    );
    if (!seat?.connected || this.state.closed) return;
    seat.connected = false;
    seat.seatUntil = at + SEAT_GRACE_MS;
    if (this.state.hostPlayerId === playerId)
      this.state.hostUntil = at + SEAT_GRACE_MS;
    this.retainEmpty(at);
    this.state.revision++;
  }

  expireSession(playerId: string, at: number): void {
    this.disconnect(playerId, at);
    const seat = this.state.players.find(
      (player) => player.playerId === playerId,
    );
    if (!seat || this.state.closed) return;
    if (seat.seatUntil === null && this.connected().length) {
      seat.seatUntil = at + SEAT_GRACE_MS;
      this.state.revision++;
    }
    if (this.connected().length === 0 && this.state.emptyUntil === null) {
      this.retainEmpty(at);
      this.state.revision++;
    }
  }

  leave(playerId: string, at: number): void {
    this.advanceTo(at);
    this.requireOpen();
    this.requireSeat(playerId);
    this.state.players = this.state.players.filter(
      (player) => player.playerId !== playerId,
    );
    if (this.state.hostPlayerId === playerId) {
      this.state.hostPlayerId = this.connected()[0]?.playerId ?? null;
      this.state.hostUntil = null;
    }
    if (!this.state.players.length) this.close();
    else this.retainEmpty(at);
    this.state.revision++;
  }

  advanceTo(at: number): void {
    if (this.state.closed) return;
    if (this.state.emptyUntil !== null && at >= this.state.emptyUntil) {
      this.close();
      this.state.revision++;
      return;
    }
    let changed = false;
    if (this.state.hostUntil !== null && at >= this.state.hostUntil) {
      this.state.hostPlayerId = this.connected()[0]?.playerId ?? null;
      this.state.hostUntil = null;
      changed = true;
    }
    if (this.state.emptyUntil === null) {
      const expired = this.state.players.filter(
        (player) =>
          !player.connected &&
          player.seatUntil !== null &&
          at >= player.seatUntil,
      );
      if (expired.length) {
        this.state.players = this.state.players.filter(
          (player) => !expired.includes(player),
        );
        if (
          expired.some((player) => player.playerId === this.state.hostPlayerId)
        ) {
          this.state.hostPlayerId = this.connected()[0]?.playerId ?? null;
          this.state.hostUntil = null;
        }
        if (!this.state.players.length) this.close();
        changed = true;
      }
    }
    if (changed) this.state.revision++;
  }

  nextDeadline(): number | null {
    if (this.state.closed) return null;
    const values = [
      this.state.hostUntil,
      this.state.emptyUntil,
      ...(this.state.emptyUntil === null
        ? this.state.players.map((player) => player.seatUntil)
        : []),
    ].filter((value): value is number => value !== null);
    return values.length ? Math.min(...values) : null;
  }

  viewFor(playerId: string) {
    this.requireOpen();
    this.requireSeat(playerId);
    return {
      roomId: this.state.roomId,
      selfId: playerId,
      hostPlayerId: this.state.hostPlayerId,
      players: this.state.players.map(
        ({ playerId: id, displayName, connected }) => ({
          playerId: id,
          displayName,
          connected,
        }),
      ),
      seekerSlots: 1,
      hiderSlots: 1,
      phase: 'lobby' as const,
      matchId: null,
      revision: this.state.revision,
    };
  }

  checkpoint(): LobbyCheckpoint {
    return {
      ...this.state,
      players: this.state.players.map((player) => ({ ...player })),
    };
  }
  private connected(): RetainedSeat[] {
    return this.state.players
      .filter((player) => player.connected)
      .sort((a, b) => a.joinOrder - b.joinOrder);
  }
  private requireOpen(): void {
    if (this.state.closed) throw new LobbyError('ROOM_CLOSED');
  }
  private requireSeat(playerId: string): RetainedSeat {
    const seat = this.state.players.find(
      (player) => player.playerId === playerId,
    );
    if (!seat) throw new LobbyError('UNAUTHORIZED');
    return seat;
  }
  private retainEmpty(at: number): void {
    if (this.connected().length === 0) {
      this.state.emptyUntil ??= at + EMPTY_GRACE_MS;
      for (const player of this.state.players) player.seatUntil = null;
    }
  }
  private close(): void {
    this.state.closed = true;
    this.state.players = [];
    this.state.hostPlayerId = null;
    this.state.hostUntil = null;
    this.state.emptyUntil = null;
  }
}
