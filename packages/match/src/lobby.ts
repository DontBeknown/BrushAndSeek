export type LobbySeat = { playerId: string; displayName: string };
export type LobbyCheckpoint = {
  roomId: string;
  hostPlayerId: string | null;
  revision: number;
  players: LobbySeat[];
};

export class LobbyError extends Error {
  constructor(
    public readonly code: 'ROOM_FULL' | 'UNAUTHORIZED' | 'INVALID_INPUT',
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
      : { roomId, hostPlayerId: null, revision: 0, players: [] };
  }

  join(seat: LobbySeat): void {
    if (this.state.players.some((player) => player.playerId === seat.playerId))
      throw new LobbyError('INVALID_INPUT');
    if (this.state.players.length >= 6) throw new LobbyError('ROOM_FULL');
    this.state.players.push({ ...seat });
    this.state.hostPlayerId ??= seat.playerId;
    this.state.revision++;
  }

  presenceChanged(): void {
    this.state.revision++;
  }

  viewFor(playerId: string, connectedIds: readonly string[] = []) {
    if (!this.state.players.some((player) => player.playerId === playerId))
      throw new LobbyError('UNAUTHORIZED');
    return {
      roomId: this.state.roomId,
      selfId: playerId,
      hostPlayerId: this.state.hostPlayerId,
      players: this.state.players.map((player) => ({
        ...player,
        connected: connectedIds.includes(player.playerId),
      })),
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
}
