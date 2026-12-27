import { Lobby } from '@brush-and-seek/match';
import type { LobbyCheckpoint, Preset } from '@brush-and-seek/match';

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
export type StoredActionReply = {
  player_id: string;
  scope: string;
  action_id: string;
  request_json: string;
  reply_json: string;
};
// Keep replay payloads out of session reads and socket attachments.
const seatColumns = `player_id, display_name, join_order, token_digest,
  idle_expires_at, absolute_expires_at, generation, idle_warning_for,
  absolute_warning_for, expired`;
export type StoredUpload = {
  match_id: string;
  slot: number;
  version: string;
  width: number;
  height: number;
  bytes: ArrayBuffer;
};
type StoredRoom = {
  room_id: string;
  host_player_id: string | null;
  revision: number;
  checkpoint: string | null;
};

export class RoomSaveError extends Error {
  constructor(cause: unknown) {
    super(
      cause instanceof Error && cause.message === 'Stale room save'
        ? 'Stale room save'
        : 'Could not commit room state',
      { cause },
    );
  }
}

export class RoomStore {
  private writtenRows = 0;
  constructor(
    private readonly storage: DurableObjectStorage,
    private readonly random?: () => number,
    private readonly presets: readonly Preset[] = [],
  ) {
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
    storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS admission_intents (room_id TEXT NOT NULL, key TEXT PRIMARY KEY, kind TEXT NOT NULL, revision INTEGER NOT NULL)',
    );
    // Additive migration preserves ticket 01 sessions and their original deadlines.
    this.addColumn('room', 'checkpoint', 'TEXT');
    this.addColumn('room', 'checkpoint_at', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumn('room', 'closure_released', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumn('seats', 'idle_warning_for', 'INTEGER');
    this.addColumn('seats', 'absolute_warning_for', 'INTEGER');
    this.addColumn('seats', 'expired', 'INTEGER NOT NULL DEFAULT 0');
    this.addColumn('seats', 'input_page', "TEXT NOT NULL DEFAULT '[]'");
    storage.sql.exec(`CREATE TABLE IF NOT EXISTS input_pages (
      player_id TEXT NOT NULL, scope TEXT NOT NULL, ids TEXT NOT NULL, entries TEXT NOT NULL
    )`);
    storage.sql.exec(`CREATE TABLE IF NOT EXISTS confirmations (
      player_id TEXT NOT NULL, action_id TEXT NOT NULL, idle_expires_at INTEGER NOT NULL,
      absolute_expires_at INTEGER NOT NULL, PRIMARY KEY(player_id, action_id)
    )`);
    storage.sql.exec(`CREATE TABLE IF NOT EXISTS action_replies (
      player_id TEXT NOT NULL, scope TEXT NOT NULL, action_id TEXT NOT NULL,
      request_json TEXT NOT NULL, reply_json TEXT NOT NULL, PRIMARY KEY(player_id, scope, action_id)
    )`);
    storage.sql.exec(`CREATE TABLE IF NOT EXISTS match_results (
      match_id TEXT PRIMARY KEY, winner TEXT NOT NULL, ended_at INTEGER NOT NULL,
      assignments_json TEXT NOT NULL
    )`);
    storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS uploads (match_id TEXT NOT NULL, slot INTEGER NOT NULL, version TEXT NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY(match_id, slot))',
    );
  }

  private addColumn(table: string, name: string, type: string): void {
    const columns = this.exec<{ name: string }>(
      `PRAGMA table_info(${table})`,
    ).toArray();
    if (!columns.some((column) => column.name === name))
      this.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
  }

  load(): Lobby | null {
    const row = this.exec<StoredRoom>(
      'SELECT * FROM room WHERE singleton = 1',
    ).toArray()[0];
    if (!row) return null;
    if (row.checkpoint !== null) {
      const checkpoint: unknown = JSON.parse(row.checkpoint);
      return Lobby.restore(checkpoint, this.random, this.presets);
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
    return new Lobby(row.room_id, checkpoint, this.random, this.presets);
  }

  seats(): StoredSeat[] {
    return this.exec<StoredSeat>(
      `SELECT ${seatColumns} FROM seats ORDER BY join_order`,
    ).toArray();
  }
  upload(matchId: string, slot: number): StoredUpload | null {
    return (
      this.exec<StoredUpload>(
        'SELECT * FROM uploads WHERE match_id = ? AND slot = ?',
        matchId,
        slot,
      ).toArray()[0] ?? null
    );
  }
  deleteUploads(matchId: string): void {
    this.exec('DELETE FROM uploads WHERE match_id = ?', matchId);
  }
  checkpointAt(): number {
    return (
      this.exec<{ checkpoint_at: number }>(
        'SELECT checkpoint_at FROM room WHERE singleton = 1',
      ).toArray()[0]?.checkpoint_at ?? 0
    );
  }
  closureReleased(): boolean {
    return (
      this.exec<{ closure_released: number }>(
        'SELECT closure_released FROM room WHERE singleton = 1',
      ).toArray()[0]?.closure_released === 1
    );
  }
  finishClosure(lobby: Lobby): void {
    const state = lobby.checkpoint();
    if (!state.closed) throw new Error('Room is still open');
    this.transaction(() => {
      this.exec('DELETE FROM match_results');
      this.exec(
        'UPDATE room SET revision = ?, checkpoint = ?, closure_released = 1 WHERE singleton = 1',
        state.revision + 1,
        JSON.stringify({
          ...state,
          revision: state.revision + 1,
          players: [],
          match: null,
        }),
      );
    });
  }
  seatByDigest(digest: string): StoredSeat | null {
    return (
      this.exec<StoredSeat>(
        `SELECT ${seatColumns} FROM seats WHERE token_digest = ?`,
        digest,
      ).toArray()[0] ?? null
    );
  }
  seatById(playerId: string): StoredSeat | null {
    return (
      this.exec<StoredSeat>(
        `SELECT ${seatColumns} FROM seats WHERE player_id = ?`,
        playerId,
      ).toArray()[0] ?? null
    );
  }
  confirmation(playerId: string, actionId: string): StoredConfirmation | null {
    return (
      this.exec<StoredConfirmation>(
        'SELECT * FROM confirmations WHERE player_id = ? AND action_id = ?',
        playerId,
        actionId,
      ).toArray()[0] ?? null
    );
  }

  actionReply(
    playerId: string,
    scope: string,
    actionId: string,
  ): StoredActionReply | null {
    return (
      this.exec<StoredActionReply>(
        'SELECT * FROM action_replies WHERE player_id = ? AND scope = ? AND action_id = ?',
        playerId,
        scope,
        actionId,
      ).toArray()[0] ??
      this.exec<StoredActionReply>(
        `SELECT value ->> '$.player_id' AS player_id, value ->> '$.scope' AS scope,
          value ->> '$.action_id' AS action_id, value ->> '$.request_json' AS request_json,
          value ->> '$.reply_json' AS reply_json
        FROM (
          SELECT input_page AS entries FROM seats WHERE player_id = ? AND instr(input_page, ?)
          UNION ALL
          SELECT entries FROM input_pages WHERE player_id = ? AND scope = ? AND instr(ids, ?)
        ), json_each(entries)
        WHERE value ->> '$.scope' = ? AND value -> '$.action_id' = ? LIMIT 1`,
        playerId,
        JSON.stringify(actionId),
        playerId,
        scope,
        JSON.stringify(actionId),
        scope,
        JSON.stringify(actionId),
      ).toArray()[0] ??
      null
    );
  }

  commit(
    lobby: Lobby,
    seats: StoredSeat[],
    effects: {
      confirmation?: StoredConfirmation;
      reply?: StoredActionReply;
      movement?: boolean;
      upload?: StoredUpload;
    } = {},
  ): void {
    const state = lobby.checkpoint();
    this.transaction(() => {
      const previous = this.exec<{ revision: number }>(
        'SELECT revision FROM room WHERE singleton = 1',
      ).toArray()[0];
      if (previous && previous.revision > state.revision)
        throw new Error('Stale room save');
      // The result, history in the checkpoint, and action reply share this transaction.
      const match = state.match;
      if (match?.winner && match.endedAt !== null) {
        if (!match.historyRecorded) throw new Error('Outcome history missing');
        this.exec(
          'INSERT INTO match_results VALUES (?, ?, ?, ?) ON CONFLICT(match_id) DO NOTHING',
          match.matchId,
          match.winner,
          match.endedAt,
          JSON.stringify(
            match.players.map(({ playerId, role }) => ({ playerId, role })),
          ),
        );
      }
      this.exec(
        'INSERT INTO room (singleton, room_id, host_player_id, revision, checkpoint, checkpoint_at) VALUES (1, ?, ?, ?, ?, ?) ON CONFLICT(singleton) DO UPDATE SET host_player_id = excluded.host_player_id, revision = excluded.revision, checkpoint = excluded.checkpoint, checkpoint_at = excluded.checkpoint_at',
        state.roomId,
        state.hostPlayerId,
        state.revision,
        JSON.stringify(state),
        Date.now(),
      );
      if (effects.upload) {
        const u = effects.upload;
        this.exec(
          'INSERT INTO uploads VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(match_id, slot) DO UPDATE SET version = excluded.version, width = excluded.width, height = excluded.height, bytes = excluded.bytes',
          u.match_id,
          u.slot,
          u.version,
          u.width,
          u.height,
          u.bytes,
        );
      }
      for (const u of this.exec<
        Pick<StoredUpload, 'match_id' | 'slot' | 'version'>
      >('SELECT match_id, slot, version FROM uploads').toArray()) {
        const retained =
          !state.closed &&
          state.match &&
          !['complete', 'abandoned'].includes(state.match.phase) &&
          state.match.matchId === u.match_id &&
          state.match.pictures.some(
            (p) => p.slot === u.slot && p.presetId === u.version,
          );
        if (!retained)
          this.exec(
            'DELETE FROM uploads WHERE match_id = ? AND slot = ? AND version = ?',
            u.match_id,
            u.slot,
            u.version,
          );
      }
      if (state.closed) {
        this.exec('DELETE FROM seats');
        this.exec('DELETE FROM input_pages');
        this.exec('DELETE FROM confirmations');
        this.exec('DELETE FROM action_replies');
        return;
      }
      if (!state.match || state.match.phase === 'selection') {
        const scope = state.match?.matchId ?? '';
        this.exec('DELETE FROM input_pages WHERE scope <> ?', scope);
        this.exec(
          "UPDATE seats SET input_page = '[]' WHERE input_page <> '[]' AND json_extract(input_page, '$[0].scope') <> ?",
          scope,
        );
      }
      const retained = new Set(state.players.map((player) => player.playerId));
      for (const old of this.seats())
        if (!retained.has(old.player_id)) {
          this.exec(
            'DELETE FROM confirmations WHERE player_id = ?',
            old.player_id,
          );
          this.exec(
            'DELETE FROM action_replies WHERE player_id = ?',
            old.player_id,
          );
          this.exec('DELETE FROM seats WHERE player_id = ?', old.player_id);
          this.exec(
            'DELETE FROM input_pages WHERE player_id = ?',
            old.player_id,
          );
        }
      const movement = effects.movement ? effects.reply : undefined;
      for (const seat of seats)
        if (retained.has(seat.player_id)) {
          if (movement?.player_id === seat.player_id) {
            // Append the reply in the same row write as the idle deadline.
            const page = this.exec<{ bytes: number }>(
              `UPDATE seats SET idle_expires_at = ?, idle_warning_for = ?,
                input_page = json_insert(input_page, '$[#]', json(?))
               WHERE player_id = ? RETURNING length(CAST(input_page AS BLOB)) AS bytes`,
              seat.idle_expires_at,
              seat.idle_warning_for,
              JSON.stringify(movement),
              seat.player_id,
            ).one();
            if (page.bytes >= 32768) {
              this.exec(
                `INSERT INTO input_pages SELECT player_id, ?,
                (SELECT json_group_array(value -> '$.action_id') FROM json_each(input_page)),
                input_page FROM seats WHERE player_id = ?`,
                movement.scope,
                seat.player_id,
              );
              this.exec(
                "UPDATE seats SET input_page = '[]' WHERE player_id = ?",
                seat.player_id,
              );
            }
            continue;
          }
          this.exec(
            `INSERT INTO seats
      (player_id, display_name, join_order, token_digest, idle_expires_at, absolute_expires_at, generation, idle_warning_for, absolute_warning_for, expired)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(player_id) DO UPDATE SET
      generation = excluded.generation, idle_expires_at = excluded.idle_expires_at,
      idle_warning_for = excluded.idle_warning_for, absolute_warning_for = excluded.absolute_warning_for, expired = excluded.expired
      WHERE (generation, idle_expires_at, idle_warning_for, absolute_warning_for, expired)
        IS NOT (excluded.generation, excluded.idle_expires_at, excluded.idle_warning_for, excluded.absolute_warning_for, excluded.expired)`,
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
        }
      const confirmation = effects.confirmation;
      if (confirmation)
        this.exec(
          'INSERT INTO confirmations VALUES (?, ?, ?, ?)',
          confirmation.player_id,
          confirmation.action_id,
          confirmation.idle_expires_at,
          confirmation.absolute_expires_at,
        );
      if (effects.reply && !movement) {
        const reply = effects.reply;
        this.exec(
          'INSERT INTO action_replies VALUES (?, ?, ?, ?, ?)',
          reply.player_id,
          reply.scope,
          reply.action_id,
          reply.request_json,
          reply.reply_json,
        );
      }
    });
  }
  private exec<
    T extends Record<string, SqlStorageValue> = Record<string, SqlStorageValue>,
  >(query: string, ...bindings: SqlStorageValue[]): SqlStorageCursor<T> {
    const cursor = this.storage.sql.exec<T>(query, ...bindings);
    this.writtenRows += cursor.rowsWritten;
    return cursor;
  }
  written(): number {
    return this.writtenRows;
  }
  admissionIntents() {
    return this.exec<{
      room_id: string;
      key: string;
      kind: string;
      revision: number;
    }>('SELECT * FROM admission_intents').toArray();
  }
  reserveIntent(
    roomId: string,
    key: string,
    kind: 'seat' | 'match',
    revision: number,
  ): void {
    this.exec(
      'INSERT INTO admission_intents VALUES (?, ?, ?, ?)',
      roomId,
      key,
      kind,
      revision,
    );
  }
  clearIntent(key: string): void {
    this.exec('DELETE FROM admission_intents WHERE key = ?', key);
  }
  private transaction(operation: () => void): void {
    try {
      this.storage.transactionSync(operation);
    } catch (error: unknown) {
      throw new RoomSaveError(error);
    }
  }
}
