import { Lobby } from '@brush-and-seek/match';
import type { LobbyCheckpoint } from '@brush-and-seek/match';

export type StoredSeat = {
  player_id: string;
  display_name: string;
  join_order: number;
  token_digest: string;
  idle_expires_at: number;
  absolute_expires_at: number;
  generation: string | null;
  idle_warning_for: number | null;
  absolute_warning_for: number | null;
  expired: number;
};
export type StoredConfirmation = {
  player_id: string;
  action_id: string;
  idle_expires_at: number;
  absolute_expires_at: number;
};
type StoredRoom = {
  room_id: string;
  host_player_id: string | null;
  revision: number;
  checkpoint: string | null;
};

export class RoomStore {
  constructor(private readonly storage: DurableObjectStorage) {
    storage.sql.exec(`CREATE TABLE IF NOT EXISTS room (
      singleton INTEGER PRIMARY KEY CHECK (singleton = 1), room_id TEXT NOT NULL,
      host_player_id TEXT, revision INTEGER NOT NULL, checkpoint TEXT
    )`);
    storage.sql.exec(`CREATE TABLE IF NOT EXISTS seats (
      player_id TEXT PRIMARY KEY, display_name TEXT NOT NULL, join_order INTEGER NOT NULL UNIQUE,
      token_digest TEXT NOT NULL UNIQUE, idle_expires_at INTEGER NOT NULL,
      absolute_expires_at INTEGER NOT NULL, generation TEXT, idle_warning_for INTEGER,
      absolute_warning_for INTEGER, expired INTEGER NOT NULL DEFAULT 0
    )`);
    // Additive migration preserves ticket 01 sessions and their original deadlines.
    this.addColumn('room', 'checkpoint', 'TEXT');
    this.addColumn('seats', 'idle_warning_for', 'INTEGER');
    this.addColumn('seats', 'absolute_warning_for', 'INTEGER');
    this.addColumn('seats', 'expired', 'INTEGER NOT NULL DEFAULT 0');
    storage.sql.exec(`CREATE TABLE IF NOT EXISTS confirmations (
      player_id TEXT NOT NULL, action_id TEXT NOT NULL, idle_expires_at INTEGER NOT NULL,
      absolute_expires_at INTEGER NOT NULL, PRIMARY KEY(player_id, action_id)
    )`);
  }

  private addColumn(table: string, name: string, type: string): void {
    const columns = this.storage.sql
      .exec<{ name: string }>(`PRAGMA table_info(${table})`)
      .toArray();
    if (!columns.some((column) => column.name === name))
      this.storage.sql.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
  }

  load(): Lobby | null {
    const row = this.storage.sql
      .exec<StoredRoom>('SELECT * FROM room WHERE singleton = 1')
      .toArray()[0];
    if (!row) return null;
    if (row.checkpoint !== null) {
      const checkpoint: unknown = JSON.parse(row.checkpoint);
      return Lobby.restore(checkpoint);
    }
    const seats = this.seats();
    const checkpoint: LobbyCheckpoint = {
      version: 2,
      roomId: row.room_id,
      hostPlayerId: row.host_player_id,
      revision: row.revision,
      players: seats.map((seat) => ({
        playerId: seat.player_id,
        displayName: seat.display_name,
        joinOrder: seat.join_order,
        connected: seat.generation !== null,
        seatUntil: null,
      })),
      nextJoinOrder: Math.max(0, ...seats.map((seat) => seat.join_order)) + 1,
      hostUntil: null,
      emptyUntil: null,
      closed: false,
    };
    return new Lobby(row.room_id, checkpoint);
  }

  seats(): StoredSeat[] {
    return this.storage.sql
      .exec<StoredSeat>('SELECT * FROM seats ORDER BY join_order')
      .toArray();
  }
  seatByDigest(digest: string): StoredSeat | null {
    return (
      this.storage.sql
        .exec<StoredSeat>('SELECT * FROM seats WHERE token_digest = ?', digest)
        .toArray()[0] ?? null
    );
  }
  seatById(playerId: string): StoredSeat | null {
    return (
      this.storage.sql
        .exec<StoredSeat>('SELECT * FROM seats WHERE player_id = ?', playerId)
        .toArray()[0] ?? null
    );
  }
  confirmation(playerId: string, actionId: string): StoredConfirmation | null {
    return (
      this.storage.sql
        .exec<StoredConfirmation>(
          'SELECT * FROM confirmations WHERE player_id = ? AND action_id = ?',
          playerId,
          actionId,
        )
        .toArray()[0] ?? null
    );
  }

  commit(
    lobby: Lobby,
    seats: StoredSeat[],
    confirmation?: StoredConfirmation,
  ): void {
    const state = lobby.checkpoint();
    this.storage.transactionSync(() => {
      const previous = this.storage.sql
        .exec<{ revision: number }>(
          'SELECT revision FROM room WHERE singleton = 1',
        )
        .toArray()[0];
      if (previous && previous.revision > state.revision)
        throw new Error('Stale room save');
      this.storage.sql.exec(
        'INSERT INTO room (singleton, room_id, host_player_id, revision, checkpoint) VALUES (1, ?, ?, ?, ?) ON CONFLICT(singleton) DO UPDATE SET host_player_id = excluded.host_player_id, revision = excluded.revision, checkpoint = excluded.checkpoint',
        state.roomId,
        state.hostPlayerId,
        state.revision,
        JSON.stringify(state),
      );
      const retained = new Set(state.players.map((player) => player.playerId));
      for (const old of this.seats())
        if (!retained.has(old.player_id)) {
          this.storage.sql.exec(
            'DELETE FROM confirmations WHERE player_id = ?',
            old.player_id,
          );
          this.storage.sql.exec(
            'DELETE FROM seats WHERE player_id = ?',
            old.player_id,
          );
        }
      for (const seat of seats)
        if (retained.has(seat.player_id))
          this.storage.sql.exec(
            `INSERT INTO seats
        (player_id, display_name, join_order, token_digest, idle_expires_at, absolute_expires_at, generation, idle_warning_for, absolute_warning_for, expired)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(player_id) DO UPDATE SET
        generation = excluded.generation, idle_expires_at = excluded.idle_expires_at,
        idle_warning_for = excluded.idle_warning_for, absolute_warning_for = excluded.absolute_warning_for, expired = excluded.expired`,
            seat.player_id,
            seat.display_name,
            seat.join_order,
            seat.token_digest,
            seat.idle_expires_at,
            seat.absolute_expires_at,
            seat.generation,
            seat.idle_warning_for,
            seat.absolute_warning_for,
            seat.expired,
          );
      if (confirmation)
        this.storage.sql.exec(
          'INSERT INTO confirmations VALUES (?, ?, ?, ?)',
          confirmation.player_id,
          confirmation.action_id,
          confirmation.idle_expires_at,
          confirmation.absolute_expires_at,
        );
    });
  }
}
