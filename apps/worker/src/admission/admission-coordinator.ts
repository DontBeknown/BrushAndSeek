import { DurableObject } from 'cloudflare:workers';
import { z } from 'zod';

const positive = z.coerce.number().finite().positive();
const config = z.object({
  PLAYER_CAP: positive.int().max(90),
  DAILY_REQUESTS: positive,
  DAILY_DURATION: positive,
  DAILY_WRITES: positive,
  ROOM_CREATION_LIMIT: positive.int(),
  SOURCE_ATTEMPT_LIMIT: positive.int(),
  STARTS_ENABLED: z.enum(['true', 'false']),
});
const id = z.string().min(1).max(128);
const costSchema = z.object({
  requests: z.number().finite().nonnegative(),
  duration: z.number().finite().nonnegative(),
  writes: z.number().finite().nonnegative(),
});
export type Usage = z.infer<typeof costSchema>;
export type Admission =
  | { ok: true }
  | {
      ok: false;
      code: 'CAPACITY_LIMIT' | 'RATE_LIMITED' | 'UNAVAILABLE';
      message: string;
      retryAfterMs: number;
    };
const reserveSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('seat'),
    roomId: id,
    key: id,
    revision: z.number().int().nonnegative(),
  }),
  z.object({
    kind: z.literal('match'),
    roomId: id,
    key: id,
    revision: z.number().int().nonnegative(),
    cost: costSchema,
  }),
]);
const syncSchema = z.object({
  roomId: id,
  revision: z.number().int().nonnegative(),
  seats: z.array(id).max(6),
  matchId: id.nullable(),
  epoch: id,
  totals: costSchema,
});
const zero = (): Usage => ({ requests: 0, duration: 0, writes: 0 });

export function completionCost(
  seats: number,
  hiders: number,
  activeMs = 210000,
): Usage {
  const activeSeconds = Math.ceil(activeMs / 1000);
  const reservedSeconds = 420 + Math.max(0, activeSeconds - 210);
  const ticks = activeSeconds * 20;
  // Each input saves room + seat, plus up to three writes to seal and retire a page.
  // Reserve two more per tick for movement and alarm scheduling.
  const movementWrites = ticks * (5 * hiders + 2);
  return {
    requests: seats * reservedSeconds + ticks + 200,
    duration: reservedSeconds / 8,
    // One additional control per seat per second, plus setup, metering and cleanup.
    writes: movementWrites + activeSeconds * 6 * seats + 2000,
  };
}

export class AdmissionCoordinator extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    config.parse(env);
    ctx.storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS holds (key TEXT PRIMARY KEY, room_id TEXT NOT NULL, kind TEXT NOT NULL, revision INTEGER NOT NULL, cost TEXT NOT NULL)',
    );
    ctx.storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS usage (day TEXT PRIMARY KEY, counters TEXT NOT NULL)',
    );
    ctx.storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS meters (epoch TEXT PRIMARY KEY, totals TEXT NOT NULL, updated_at INTEGER NOT NULL)',
    );
    ctx.storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS closed_rooms (room_id TEXT PRIMARY KEY)',
    );
    ctx.storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS revisions (room_id TEXT PRIMARY KEY, revision INTEGER NOT NULL)',
    );
    ctx.storage.sql.exec(
      'CREATE TABLE IF NOT EXISTS sources (source TEXT NOT NULL, kind TEXT NOT NULL, until_at INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(source, kind))',
    );
  }
  private day(): string {
    return new Date(Date.now()).toISOString().slice(0, 10);
  }
  private usage(): Usage {
    const row = this.ctx.storage.sql
      .exec<{ counters: string }>(
        'SELECT counters FROM usage WHERE day = ?',
        this.day(),
      )
      .toArray()[0];
    return row ? costSchema.parse(JSON.parse(row.counters)) : zero();
  }
  private add(delta: Usage): void {
    const total = this.usage();
    for (const k of ['requests', 'duration', 'writes'] as const)
      total[k] += delta[k];
    this.ctx.storage.sql.exec(
      'INSERT INTO usage VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET counters = excluded.counters',
      this.day(),
      JSON.stringify(total),
    );
  }
  reserve(input: unknown): Admission {
    const request = reserveSchema.parse(input),
      limits = config.parse(this.env);
    this.add({ requests: 1, duration: 0, writes: 3 });
    if (
      this.ctx.storage.sql
        .exec(
          'SELECT room_id FROM closed_rooms WHERE room_id = ?',
          request.roomId,
        )
        .toArray().length
    )
      return {
        ok: false,
        code: 'UNAVAILABLE',
        message: 'This room has closed.',
        retryAfterMs: 1000,
      };
    const existing = this.ctx.storage.sql
      .exec<{ room_id: string; kind: string }>(
        'SELECT room_id, kind FROM holds WHERE key = ?',
        request.key,
      )
      .toArray()[0];
    if (existing)
      return existing.room_id === request.roomId &&
        existing.kind === request.kind
        ? { ok: true }
        : {
            ok: false,
            code: 'UNAVAILABLE',
            message: 'Reservation conflict.',
            retryAfterMs: 1000,
          };
    if (request.kind === 'seat') {
      const count = this.ctx.storage.sql
        .exec<{ n: number }>(
          "SELECT COUNT(*) AS n FROM holds WHERE kind = 'seat'",
        )
        .one().n;
      if (count >= limits.PLAYER_CAP)
        return {
          ok: false,
          code: 'CAPACITY_LIMIT',
          message:
            'The player limit is reached. Existing players can reconnect.',
          retryAfterMs: 30000,
        };
    } else {
      const used = this.usage(),
        projected = { ...used };
      for (const row of this.ctx.storage.sql
        .exec<{ cost: string }>("SELECT cost FROM holds WHERE kind = 'match'")
        .toArray()) {
        const cost = costSchema.parse(JSON.parse(row.cost));
        for (const k of ['requests', 'duration', 'writes'] as const)
          projected[k] += cost[k];
      }
      const maximum = {
        requests: limits.DAILY_REQUESTS,
        duration: limits.DAILY_DURATION,
        writes: limits.DAILY_WRITES,
      };
      if (
        limits.STARTS_ENABLED !== 'true' ||
        (['requests', 'duration', 'writes'] as const).some(
          (k) =>
            used[k] >= maximum[k] * 0.9 ||
            projected[k] + request.cost[k] >= maximum[k] * 0.9,
        )
      )
        return {
          ok: false,
          code: 'UNAVAILABLE',
          message:
            'Daily budget cannot safely finish another match. Active games and reconnects continue.',
          retryAfterMs: Math.max(
            1000,
            Date.parse(this.day() + 'T00:00:00Z') + 86400000 - Date.now(),
          ),
        };
    }
    this.ctx.storage.sql.exec(
      'INSERT INTO holds VALUES (?, ?, ?, ?, ?)',
      request.key,
      request.roomId,
      request.kind,
      request.revision,
      JSON.stringify(request.kind === 'match' ? request.cost : zero()),
    );
    return { ok: true };
  }
  sync(input: unknown): void {
    const data = syncSchema.parse(input);
    this.ctx.storage.transactionSync(() => {
      const previous = this.ctx.storage.sql
        .exec<{ totals: string }>(
          'SELECT totals FROM meters WHERE epoch = ?',
          data.epoch,
        )
        .toArray()[0];
      const old = previous
          ? costSchema.parse(JSON.parse(previous.totals))
          : zero(),
        delta = zero();
      for (const k of ['requests', 'duration', 'writes'] as const)
        delta[k] = Math.max(0, data.totals[k] - old[k]);
      this.add({
        ...delta,
        requests: delta.requests + 1,
        writes: delta.writes + 4,
      });
      const high = { ...data.totals };
      for (const k of ['requests', 'duration', 'writes'] as const)
        high[k] = Math.max(old[k], high[k]);
      this.ctx.storage.sql.exec(
        'INSERT INTO meters VALUES (?, ?, ?) ON CONFLICT(epoch) DO UPDATE SET totals = excluded.totals, updated_at = excluded.updated_at',
        data.epoch,
        JSON.stringify(high),
        Date.now(),
      );
      const revision =
        this.ctx.storage.sql
          .exec<{ revision: number }>(
            'SELECT revision FROM revisions WHERE room_id = ?',
            data.roomId,
          )
          .toArray()[0]?.revision ?? -1;
      if (data.revision >= revision) {
        for (const hold of this.ctx.storage.sql
          .exec<{ key: string; kind: string; revision: number }>(
            'SELECT key, kind, revision FROM holds WHERE room_id = ?',
            data.roomId,
          )
          .toArray()) {
          if (
            hold.revision <= data.revision &&
            (hold.kind === 'seat'
              ? !data.seats.includes(hold.key)
              : hold.key !== data.matchId)
          )
            this.ctx.storage.sql.exec(
              'DELETE FROM holds WHERE key = ?',
              hold.key,
            );
        }
        this.ctx.storage.sql.exec(
          'INSERT INTO revisions VALUES (?, ?) ON CONFLICT(room_id) DO UPDATE SET revision = excluded.revision',
          data.roomId,
          data.revision,
        );
      }
      this.ctx.storage.sql.exec('DELETE FROM usage WHERE day < ?', this.day());
      this.ctx.storage.sql.exec(
        'DELETE FROM meters WHERE updated_at < ?',
        Date.now() - 86400000,
      );
    });
  }
  release(roomId: unknown, key?: unknown): void {
    const room = id.parse(roomId);
    this.ctx.storage.transactionSync(() => {
      if (key === undefined)
        this.ctx.storage.sql.exec(
          'INSERT OR IGNORE INTO closed_rooms VALUES (?)',
          room,
        );
      const deleted =
        key !== undefined
          ? this.ctx.storage.sql.exec(
              'DELETE FROM holds WHERE room_id = ? AND key = ?',
              room,
              id.parse(key),
            )
          : this.ctx.storage.sql.exec(
              'DELETE FROM holds WHERE room_id = ?',
              room,
            );
      this.add({ requests: 1, duration: 0, writes: deleted.rowsWritten + 2 });
    });
  }
  async allowSource(input: unknown): Promise<Admission> {
    const { source, kind } = z
      .object({
        source: z.string().min(1).max(128),
        kind: z.enum(['create', 'attempt']),
      })
      .parse(input);
    const limits = config.parse(this.env),
      limit =
        kind === 'create'
          ? limits.ROOM_CREATION_LIMIT
          : limits.SOURCE_ATTEMPT_LIMIT;
    this.add({ requests: 1, duration: 0, writes: 3 });
    this.ctx.storage.sql.exec(
      'DELETE FROM sources WHERE until_at <= ?',
      Date.now(),
    );
    const row = this.ctx.storage.sql
      .exec<{ count: number; until_at: number }>(
        'SELECT count, until_at FROM sources WHERE source = ? AND kind = ?',
        source,
        kind,
      )
      .toArray()[0];
    const until = row?.until_at ?? Date.now() + 60000;
    this.ctx.storage.sql.exec(
      'INSERT INTO sources VALUES (?, ?, ?, ?) ON CONFLICT(source, kind) DO UPDATE SET count = excluded.count',
      source,
      kind,
      until,
      (row?.count ?? 0) + 1,
    );
    await this.ctx.storage.setAlarm(until);
    return (row?.count ?? 0) >= limit
      ? {
          ok: false,
          code: 'RATE_LIMITED',
          message: 'Too many attempts. Wait before trying again.',
          retryAfterMs: Math.max(1, until - Date.now()),
        }
      : { ok: true };
  }
  override async alarm(): Promise<void> {
    this.ctx.storage.sql.exec(
      'DELETE FROM sources WHERE until_at <= ?',
      Date.now(),
    );
    const next = this.ctx.storage.sql
      .exec<{ at: number | null }>('SELECT MIN(until_at) AS at FROM sources')
      .one().at;
    if (next !== null) await this.ctx.storage.setAlarm(next);
  }
}
