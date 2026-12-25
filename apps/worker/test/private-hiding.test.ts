import {
  SELF,
  runDurableObjectAlarm,
  evictDurableObject,
  runInDurableObject,
} from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, expect, it, vi } from 'vitest';
import { PRESETS, seatSchema, viewSchema } from '@brush-and-seek/protocol';
import type { LobbyAction } from '@brush-and-seek/protocol';
import { origin, createGuest, joinGuest, connect } from './guests';
import { RoomStore } from '../src/storage/room-store';

it.each([92000, 180000])(
  '13/I04: two Seekers losing readiness at %i resolve grace once and keep Search settlement priority',
  async (lossAt) => {
    vi.spyOn(Date, 'now').mockReturnValue(at);
    const f = await fixture(6),
      hider = f.connections[f.hider]!;
    for (const i of f.seekers)
      await command(f.connections[i]!, {
        type: 'pictures.ready',
        id: 'both-ready-13',
        matchId: f.matchId,
        data: {},
      });
    vi.spyOn(Date, 'now').mockReturnValue(at + 90000);
    await runDurableObjectAlarm(f.stub);
    vi.spyOn(Date, 'now').mockReturnValue(at + lossAt);
    await closeAndObserve(
      f.connections[f.seekers[0]!]!,
      hider,
      f.guests[f.seekers[0]!]!.seat.playerId,
    );
    expect((await sync(hider)).graceUntil).toBeNull();
    await closeAndObserve(
      f.connections[f.seekers[1]!]!,
      hider,
      f.guests[f.seekers[1]!]!.seat.playerId,
    );
    const expiry = at + lossAt + 30000;
    expect((await sync(hider)).graceUntil).toBe(expiry);
    vi.spyOn(Date, 'now').mockReturnValue(expiry);
    await runDurableObjectAlarm(f.stub);
    expect((await sync(hider)).room.phase).toBe(
      lossAt === 180000 ? 'settling' : 'reveal',
    );
    if (lossAt === 180000) {
      vi.spyOn(Date, 'now').mockReturnValue(expiry + 150);
      await runDurableObjectAlarm(f.stub);
      expect((await sync(hider)).room.phase).toBe('settling');
      vi.spyOn(Date, 'now').mockReturnValue(expiry + 151);
      await runDurableObjectAlarm(f.stub);
    }
    await runDurableObjectAlarm(f.stub);
    expect((await sync(hider)).winner).toBe('hiders');
    await runInDurableObject(f.stub, (_instance, state) => {
      const lobby = new RoomStore(state.storage, () => 0.5, PRESETS).load()!;
      expect(
        lobby.checkpoint().players.every((p) => p.completedMatches === 1),
      ).toBe(true);
      expect(
        state.storage.sql.exec('SELECT * FROM match_results').toArray(),
      ).toHaveLength(1);
      expect(lobby.checkpoint().match?.endedAt).toBe(
        expiry + (lossAt === 180000 ? 150 : 0),
      );
    });
  },
);

async function closeAndObserve(
  connection: Awaited<ReturnType<typeof connect>>,
  observer: Awaited<ReturnType<typeof connect>>,
  playerId: string,
) {
  connection.socket.close(1000);
  await expect
    .poll(
      async () =>
        (await sync(observer)).room.players.find((p) => p.playerId === playerId)
          ?.connected,
    )
    .toBe(false);
}

it.each([-1, 0, 1])(
  '13/I04: ready return at Search grace offset %i preserves the original clock or receives Reveal',
  async (offset) => {
    vi.spyOn(Date, 'now').mockReturnValue(at);
    const f = await fixture(),
      seekerIndex = f.seekers[0]!,
      hider = f.connections[f.hider]!;
    await command(f.connections[seekerIndex]!, {
      type: 'pictures.ready',
      id: 'ready-before',
      matchId: f.matchId,
      data: {},
    });
    vi.spyOn(Date, 'now').mockReturnValue(at + 90000);
    await runDurableObjectAlarm(f.stub);
    vi.spyOn(Date, 'now').mockReturnValue(at + 91000);
    await closeAndObserve(
      f.connections[seekerIndex]!,
      hider,
      f.guests[seekerIndex]!.seat.playerId,
    );
    expect((await sync(hider)).graceUntil).toBe(at + 121000);
    vi.spyOn(Date, 'now').mockReturnValue(at + 121000 + offset);
    const returned = await connect(f.guests[seekerIndex]!);
    const beforeReady = await sync(returned);
    expect(beforeReady.deadlineAt).toBe(at + (offset < 0 ? 210000 : 131000));
    if (offset < 0) {
      expect(beforeReady.hiders).toEqual([]);
      await command(returned, {
        type: 'pictures.ready',
        id: 'ready-before',
        matchId: f.matchId,
        data: {},
      });
      expect((await sync(returned)).graceUntil).toBe(at + 121000);
      expect((await sync(returned)).hiders).toEqual([]);
    }
    await command(
      returned,
      {
        type: 'pictures.ready',
        id: 'ready-return',
        matchId: f.matchId,
        data: {},
      },
      offset < 0 ? 'action.ack' : 'error',
    );
    const after = await sync(returned);
    expect(after.room.phase).toBe(offset < 0 ? 'search' : 'reveal');
    expect(after.graceUntil).toBeNull();
    expect(after.hiders).toHaveLength(1);
    expect(after.winner).toBe(offset < 0 ? null : 'hiders');
  },
);

it('13/I04: an offline Hider stays catchable and returns without gameplay authority', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(at);
  const f = await fixture(6),
    seeker = f.connections[f.seekers[0]!]!;
  for (const index of f.seekers)
    await command(f.connections[index]!, {
      type: 'pictures.ready',
      id: 'ready-offline',
      matchId: f.matchId,
      data: {},
    });
  vi.spyOn(Date, 'now').mockReturnValue(at + 90000);
  await runDurableObjectAlarm(f.stub);
  const id = f.guests[f.hider]!.seat.playerId,
    target = (await sync(seeker)).hiders.find((h) => h.playerId === id)!;
  await closeAndObserve(f.connections[f.hider]!, seeker, id);
  expect((await sync(seeker)).hiders.find((h) => h.playerId === id)).toEqual(
    target,
  );
  await command(seeker, {
    type: 'seeker.view',
    id: 'offline-view',
    matchId: f.matchId,
    data: { slot: target.slot },
  });
  seeker.socket.send(
    JSON.stringify({
      type: 'seeker.guess',
      id: 'offline-find',
      matchId: f.matchId,
      data: { slot: target.slot, x: target.x, y: target.y },
    }),
  );
  expect(await seeker.next('guess.result', 'offline-find')).toMatchObject({
    data: { outcome: 'find', caughtId: id },
  });
  const returned = await connect(f.guests[f.hider]!);
  expect((await sync(returned)).caughtIds).toContain(id);
  expect((await sync(returned)).hiders.some((h) => h.playerId === id)).toBe(
    false,
  );
  expect(
    await command(
      returned,
      { type: 'hider.flip', id: 'caught-flip', matchId: f.matchId, data: {} },
      'error',
    ),
  ).toMatchObject({ data: { code: 'FORBIDDEN' } });
  const replacement = await connect(f.guests[f.seekers[0]!]!);
  expect((await sync(replacement)).hiders).toEqual([]);
  expect((await sync(replacement)).caughtIds).toEqual([]);
  await command(replacement, {
    type: 'pictures.ready',
    id: 'decode-return',
    matchId: f.matchId,
    data: {},
  });
  expect((await sync(replacement)).caughtIds).toContain(id);
  expect((await sync(replacement)).deadlineAt).toBe(at + 210000);
});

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
