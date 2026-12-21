import {
  SELF,
  runDurableObjectAlarm,
  evictDurableObject,
} from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, expect, it, vi } from 'vitest';
import { PRESETS, seatSchema, viewSchema } from '@brush-and-seek/protocol';
import type { LobbyAction } from '@brush-and-seek/protocol';
import { origin, createGuest, joinGuest, connect } from './guests';

const at = 1_910_000_000_000;
afterEach(() => vi.restoreAllMocks());
type Connection = Awaited<ReturnType<typeof connect>>;
async function command(
  connection: Connection,
  action: LobbyAction,
  type: 'action.ack' | 'error' = 'action.ack',
) {
  connection.socket.send(JSON.stringify(action));
  return connection.next(type, action.id);
}
async function sync(connection: Connection) {
  const id = crypto.randomUUID();
  connection.socket.send(
    JSON.stringify({ type: 'state.sync', id, matchId: null, data: {} }),
  );
  return viewSchema.parse((await connection.next('state.snapshot', id)).data);
}
async function fixture(count = 2) {
  const host = await createGuest();
  const guests = [host],
    connections = [await connect(host)];
  for (let index = 1; index < count; index++) {
    const response = await joinGuest(host.seat.roomId, `Guest ${index}`);
    const cookie = response.headers.get('Set-Cookie')!.split(';')[0]!;
    const guest = { seat: seatSchema.parse(await response.json()), cookie };
    guests.push(guest);
    connections.push(await connect(guest));
  }
  const first = connections[0]!;
  if (count === 6)
    await command(first, {
      type: 'lobby.configure',
      id: 'teams',
      matchId: null,
      data: { seekerSlots: 2, hiderSlots: 4 },
    });
  await command(first, {
    type: 'match.start',
    id: 'start',
    matchId: null,
    data: { expectedRevision: (await sync(first)).room.revision },
  });
  let view = await sync(first);
  const seekers = view.assignments
    .filter((p) => p.role === 'seeker')
    .map((p) => guests.findIndex((g) => g.seat.playerId === p.playerId));
  const hider = guests.findIndex((g) =>
    view.assignments.some(
      (p) => p.playerId === g.seat.playerId && p.role === 'hider',
    ),
  );
  const picker = seekers[0]!;
  const matchId = view.room.matchId!;
  if (count === 6)
    await command(first, {
      type: 'pictures.appoint',
      id: 'appoint',
      matchId,
      data: { playerId: guests[picker]!.seat.playerId },
    });
  for (const [index, preset] of PRESETS.entries()) {
    const response = await SELF.fetch(
      `${origin}/api/v1/rooms/${host.seat.roomId}/matches/${matchId}/pictures/${index + 1}`,
      {
        method: 'PUT',
        headers: {
          Origin: origin,
          Cookie: guests[picker]!.cookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ presetId: preset.id }),
      },
    );
    expect(response.status).toBe(200);
    await response.json();
  }
  await command(connections[picker]!, {
    type: 'pictures.confirm',
    id: 'confirm',
    matchId,
    data: {},
  });
  view = await sync(first);
  return {
    guests,
    connections,
    seekers,
    hider,
    matchId,
    view,
    stub: env.ROOMS.get(env.ROOMS.idFromName(host.seat.roomId)),
  };
}

it.each([2, 6])(
  'I04: %i guests keep committed placement private through loading and late readiness',
  async (count) => {
    vi.spyOn(Date, 'now').mockReturnValue(at);
    const f = await fixture(count),
      seeker = f.connections[f.seekers[0]!]!,
      hider = f.connections[f.hider]!;
    const original = await sync(hider);
    expect(original.hiders).toHaveLength(count === 6 ? 4 : 1);
    const raw: string[] = [];
    seeker.socket.addEventListener('message', (event) => {
      raw.push(String(event.data));
    });
    const hiding = await sync(seeker);
    expect(hiding.hiders).toEqual([]);
    expect(hiding.pictures).toHaveLength(4);
    expect(
      await command(
        hider,
        {
          type: 'pictures.ready',
          id: 'wrong-role',
          matchId: f.matchId,
          data: {},
        },
        'error',
      ),
    ).toMatchObject({ data: { code: 'FORBIDDEN' } });
    vi.spyOn(Date, 'now').mockReturnValue(at + 90_000);
    await runDurableObjectAlarm(f.stub);
    expect((await sync(seeker)).room.phase).toBe('loading');
    expect((await sync(hider)).hiders).toEqual(original.hiders);
    // Inspect raw JSON before schema parsing can strip an accidental private field.
    for (const frame of raw) {
      const value = JSON.parse(frame) as { data: Record<string, unknown> };
      if ('hiders' in value.data) {
        expect(value.data.hiders).toEqual([]);
        expect(
          Object.keys(value.data).every(
            (key) =>
              key === 'reason' ||
              viewSchema
                .keyof()
                .options.includes(key as keyof typeof viewSchema.shape),
          ),
        ).toBe(true);
      }
      expect(frame.includes('catalogue')).toBe(false);
      expect(frame.includes('checkpoint')).toBe(false);
    }
    await command(seeker, {
      type: 'pictures.ready',
      id: 'ready',
      matchId: f.matchId,
      data: {},
    });
    if (count === 6) {
      vi.spyOn(Date, 'now').mockReturnValue(at + 100_000);
      await runDurableObjectAlarm(f.stub);
      const late = f.connections[f.seekers[1]!]!;
      expect((await sync(late)).hiders).toEqual([]);
      await command(late, {
        type: 'pictures.ready',
        id: 'late-ready',
        matchId: f.matchId,
        data: {},
      });
      expect((await sync(late)).deadlineAt).toBe(at + 220_000);
    }
    const search = await sync(seeker);
    expect(search.room.phase).toBe('search');
    expect(search.hiders).toEqual(original.hiders);
    const replacement = await connect(f.guests[f.seekers[0]!]!);
    expect((await sync(replacement)).hiders).toEqual([]);
    await command(replacement, {
      type: 'pictures.ready',
      id: 'replacement-ready',
      matchId: f.matchId,
      data: {},
    });
    expect((await sync(replacement)).hiders).toEqual(original.hiders);
    await evictDurableObject(f.stub);
    const restored = await connect(f.guests[f.hider]!);
    expect((await sync(restored)).hiders).toEqual(original.hiders);
  },
);

it.each([-1, 0, 1])(
  'I04: first readiness at loading deadline offset %i respects abandonment and leaves history unchanged',
  async (offset) => {
    vi.spyOn(Date, 'now').mockReturnValue(at);
    const f = await fixture(),
      seeker = f.connections[f.seekers[0]!]!;
    // Deliberately skip alarms: receipt must resolve both overdue transitions.
    vi.spyOn(Date, 'now').mockReturnValue(at + 100_000 + offset);
    await command(
      seeker,
      { type: 'pictures.ready', id: 'boundary', matchId: f.matchId, data: {} },
      offset < 0 ? 'action.ack' : 'error',
    );
    const view = await sync(seeker);
    expect(view.room.phase).toBe(offset < 0 ? 'search' : 'lobby');
    if (offset >= 0) {
      expect(view.room.matchId).toBeNull();
      expect(view.pictures).toEqual([]);
      expect(view.hiders).toEqual([]);
      expect(
        seeker.frames.some(
          (event) =>
            event.type === 'phase.changed' &&
            event.data.reason === 'NO_READY_SEEKER',
        ),
      ).toBe(true);
      expect(
        await command(
          seeker,
          { type: 'pictures.ready', id: 'old', matchId: f.matchId, data: {} },
          'error',
        ),
      ).toMatchObject({ data: { code: 'STALE_MATCH' } });
    }
  },
);
