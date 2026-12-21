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
};
type StoredRoom = {
  room_id: string;
  host_player_id: string | null;
  revision: number;
};

export class RoomStore {
  constructor(private readonly storage: DurableObjectStorage) {
    storage.sql.exec(`CREATE TABLE IF NOT EXISTS room (
      singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
      room_id TEXT NOT NULL, host_player_id TEXT, revision INTEGER NOT NULL
    )`);
    storage.sql.exec(`CREATE TABLE IF NOT EXISTS seats (
      player_id TEXT PRIMARY KEY, display_name TEXT NOT NULL, join_order INTEGER NOT NULL UNIQUE,
      token_digest TEXT NOT NULL UNIQUE, idle_expires_at INTEGER NOT NULL,
      absolute_expires_at INTEGER NOT NULL, generation TEXT
    )`);
  }

  load(): Lobby | null {
    const room = this.storage.sql
      .exec<StoredRoom>(
        'SELECT room_id, host_player_id, revision FROM room WHERE singleton = 1',
      )
      .toArray()[0];
    if (!room) return null;
    const checkpoint: LobbyCheckpoint = {
      roomId: room.room_id,
      hostPlayerId: room.host_player_id,
      revision: room.revision,
      players: this.seats().map((seat) => ({
        playerId: seat.player_id,
        displayName: seat.display_name,
      })),
    };
    return new Lobby(room.room_id, checkpoint);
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

  addSeat(lobby: Lobby, seat: StoredSeat): void {
    this.storage.transactionSync(() => {
      this.storage.sql.exec(
        'INSERT INTO seats VALUES (?, ?, ?, ?, ?, ?, ?)',
        seat.player_id,
        seat.display_name,
        seat.join_order,
        seat.token_digest,
        seat.idle_expires_at,
        seat.absolute_expires_at,
        seat.generation,
      );
      this.saveLobby(lobby);
    });
  }

  savePresence(
    lobby: Lobby,
    playerId: string,
    generation: string | null,
  ): void {
    this.storage.transactionSync(() => {
      this.storage.sql.exec(
        'UPDATE seats SET generation = ? WHERE player_id = ?',
        generation,
        playerId,
      );
      this.saveLobby(lobby);
    });
  }

  private saveLobby(lobby: Lobby): void {
    const { roomId, hostPlayerId, revision } = lobby.checkpoint();
    this.storage.sql.exec(
      'INSERT INTO room (singleton, room_id, host_player_id, revision) VALUES (1, ?, ?, ?) ON CONFLICT(singleton) DO UPDATE SET host_player_id = excluded.host_player_id, revision = excluded.revision WHERE excluded.revision > room.revision',
      roomId,
      hostPlayerId,
      revision,
    );
  }
}
