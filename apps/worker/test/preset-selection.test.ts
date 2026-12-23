import {
  SELF,
  runDurableObjectAlarm,
  evictDurableObject,
} from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, expect, it, vi } from 'vitest';
import {
  seatSchema,
  roomViewSchema,
  viewSchema,
  PRESETS,
} from '@brush-and-seek/protocol';
import type { LobbyAction } from '@brush-and-seek/protocol';
import { origin, createGuest, joinGuest, connect } from './guests';
import type { Guest } from './guests';

const at = 1_910_000_000_000;
afterEach(() => vi.restoreAllMocks());
async function fixture(count = 2) {
  const guests: Guest[] = [await createGuest()];
  const connections = [await connect(guests[0]!)];
  await connections[0]?.next('session.status');
  for (let index = 1; index < count; index++) {
    const response = await joinGuest(guests[0]!.seat.roomId, `Guest ${index}`);
    const cookie = response.headers.get('Set-Cookie')?.split(';')[0];
    if (!cookie) throw new Error('Guest cookie missing');
    const guest = { seat: seatSchema.parse(await response.json()), cookie };
    guests.push(guest);
    const connection = await connect(guest);
    connections.push(connection);
    await connection.next('session.status');
  }
  return { guests, connections, host: guests[0]!, first: connections[0]! };
}
async function roster(guest: Guest) {
  return roomViewSchema.parse(
    await (
      await SELF.fetch(`${origin}/api/v1/rooms/${guest.seat.roomId}`, {
        headers: { Cookie: guest.cookie },
      })
    ).json(),
  );
}
async function sync(
  connection: Awaited<ReturnType<typeof connect>>,
  id: string,
) {
  connection.socket.send(
    JSON.stringify({ type: 'state.sync', id, matchId: 'old', data: {} }),
  );
  return viewSchema.parse((await connection.next('state.snapshot', id)).data);
}
async function command(
  connection: Awaited<ReturnType<typeof connect>>,
  action: LobbyAction,
  type: 'action.ack' | 'error' = 'action.ack',
) {
  connection.socket.send(JSON.stringify(action));
  return connection.next(type, action.id);
}
async function put(
  guest: Guest,
  matchId: string,
  slot: number,
  presetId: string,
) {
  const response = await SELF.fetch(
    `${origin}/api/v1/rooms/${guest.seat.roomId}/matches/${matchId}/pictures/${slot}`,
    {
      method: 'PUT',
      headers: {
        Origin: origin,
        Cookie: guest.cookie,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ presetId }),
    },
  );
  // Finish the HTTP exchange before forcing the owner Durable Object to hibernate.
  const data: unknown = await response.json();
  return { status: response.status, headers: response.headers, data };
}

it('03: configures six seats, draws roles once and replays a start safely', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(at);
  const { guests, connections, host, first } = await fixture(6);
  await command(first, {
    type: 'lobby.configure',
    id: 'teams',
    matchId: null,
    data: { seekerSlots: 2, hiderSlots: 4 },
  });
  expect(await roster(guests[1]!)).toMatchObject({
    seekerSlots: 2,
    hiderSlots: 4,
  });
  expect(
    await command(
      connections[1]!,
      {
        type: 'lobby.configure',
        id: 'forbidden',
        matchId: null,
        data: { seekerSlots: 1, hiderSlots: 1 },
      },
      'error',
    ),
  ).toMatchObject({ data: { code: 'FORBIDDEN' } });
  const start: LobbyAction = {
    type: 'match.start',
    id: 'start-once',
    matchId: null,
    data: { expectedRevision: (await roster(host)).revision },
  };
  await command(first, start);
  const before = await sync(first, 'before-retry');
  expect(
    before.assignments.filter((player) => player.role === 'seeker'),
  ).toHaveLength(2);
  expect(
    before.assignments.filter((player) => player.role === 'hider'),
  ).toHaveLength(4);
  first.socket.send(JSON.stringify(start));
  const after = await sync(first, 'after-retry');
  expect(after.assignments).toEqual(before.assignments);
  expect(after.room.matchId === before.room.matchId).toBe(true);
  expect((await joinGuest(host.seat.roomId, 'Late guest')).status).toBe(409);
});

it('03: rejects a disconnected start, keeps the rejected retry, then accepts a fresh request', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(at);
  const { host, first, guests, connections } = await fixture();
  connections[1]!.socket.close();
  await vi.waitFor(async () => {
    expect((await roster(host)).players[1]?.connected).toBe(false);
  });
  const request: LobbyAction = {
    type: 'match.start',
    id: 'not-ready',
    matchId: null,
    data: { expectedRevision: (await roster(host)).revision },
  };
  expect(await command(first, request, 'error')).toMatchObject({
    data: { code: 'ROSTER_NOT_READY' },
  });
  await connect(guests[1]!);
  first.socket.send(JSON.stringify(request));
  const view = await sync(first, 'after-reject-retry');
  expect(view.room.phase).toBe('lobby');
  await command(first, {
    type: 'match.start',
    id: 'fresh-start',
    matchId: null,
    data: { expectedRevision: view.room.revision },
  });
  expect((await sync(first, 'fresh-view')).room.phase).toBe('selection');
});

it('03: accepts only the picker, conceals previews, locks four presets and restores the same manifest', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(at);
  const { host, first, guests, connections } = await fixture();
  await command(first, {
    type: 'match.start',
    id: 'start',
    matchId: null,
    data: { expectedRevision: (await roster(host)).revision },
  });
  const view = await sync(first, 'roles');
  const pickerIndex = guests.findIndex(
    (guest) => guest.seat.playerId === view.pickerId,
  );
  const picker = guests[pickerIndex]!,
    pickerConnection = connections[pickerIndex]!;
  const hider = guests[1 - pickerIndex]!,
    hiderConnection = connections[1 - pickerIndex]!;
  const matchId = view.room.matchId!;
  expect((await put(hider, matchId, 1, 'meadow')).status).toBe(403);
  expect((await put(picker, 'old-match', 1, 'meadow')).status).toBe(409);
  for (const [index, preset] of PRESETS.entries())
    expect((await put(picker, matchId, index + 1, preset.id)).status).toBe(200);
  const hidden = await sync(hiderConnection, 'no-preview');
  expect(hidden.pictures).toEqual([]);
  expect(hidden.filledSlots).toEqual([1, 2, 3, 4]);
  await command(pickerConnection, {
    type: 'pictures.confirm',
    id: 'lock',
    matchId,
    data: {},
  });
  const locked = await sync(hiderConnection, 'locked');
  expect(locked.room.phase).toBe('hiding');
  expect(locked.pictures.map((picture) => picture.url)).toEqual(
    PRESETS.map((preset) => preset.url),
  );
  expect((await put(picker, matchId, 1, 'harbor')).status).toBe(409);
  await evictDurableObject(env.ROOMS.getByName(host.seat.roomId));
  expect((await sync(hiderConnection, 'restored')).pictures).toEqual(
    locked.pictures,
  );
});

it.each([-1, 0, 1])(
  '03: auto-fills only empty slots at selection expiry offset %i',
  async (offset) => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(at);
    const { host, first, guests } = await fixture();
    await command(first, {
      type: 'match.start',
      id: 'start',
      matchId: null,
      data: { expectedRevision: (await roster(host)).revision },
    });
    const view = await sync(first, 'initial');
    const picker = guests.find(
      (guest) => guest.seat.playerId === view.pickerId,
    )!;
    await put(picker, view.room.matchId!, 2, 'shrine');
    clock.mockReturnValue(at + 120_000 + offset);
    await runDurableObjectAlarm(env.ROOMS.getByName(host.seat.roomId));
    const result = await sync(first, 'after-timeout');
    expect(result.room.phase).toBe(offset < 0 ? 'selection' : 'hiding');
    if (offset >= 0) {
      expect(result.deadlineAt).toBe(at + 210_000);
      expect(result.pictures.find((picture) => picture.slot === 2)?.url).toBe(
        '/presets/v2/shrine.png',
      );
      expect(new Set(result.pictures.map((picture) => picture.url)).size).toBe(
        4,
      );
    }
  },
);

it('03: automatic appointment wins the exact-deadline race without resetting selection', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(at);
  const { host, first } = await fixture(6);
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
    data: { expectedRevision: (await roster(host)).revision },
  });
  const initial = await sync(first, 'pending-appointment');
  expect(initial.pickerId).toBeNull();
  const target = initial.assignments.find(
    (player) => player.role === 'seeker',
  )!.playerId;
  clock.mockReturnValue(at + 15_000);
  expect(
    await command(
      first,
      {
        type: 'pictures.appoint',
        id: 'late-appointment',
        matchId: initial.room.matchId,
        data: { playerId: target },
      },
      'error',
    ),
  ).toMatchObject({ data: { code: 'WRONG_PHASE' } });
  const appointed = await sync(first, 'auto-appointed');
  expect(
    appointed.assignments.some(
      (player) =>
        player.role === 'seeker' && player.playerId === appointed.pickerId,
    ),
  ).toBe(true);
  expect(appointed.deadlineAt).toBe(at + 135_000);
});

it('03: a pending preset body cannot replace a picture after the selection deadline', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(at);
  const { host, first, guests } = await fixture();
  await command(first, {
    type: 'match.start',
    id: 'start',
    matchId: null,
    data: { expectedRevision: (await roster(host)).revision },
  });
  const view = await sync(first, 'initial');
  const picker = guests.find((guest) => guest.seat.playerId === view.pickerId)!;
  await put(picker, view.room.matchId!, 1, 'harbor');
  let controller: ReadableStreamDefaultController<Uint8Array>;
  let requested!: () => void, release!: () => void;
  const bodyRequested = new Promise<void>((resolve) => {
    requested = resolve;
  });
  const bodyReleased = new Promise<void>((resolve) => {
    release = resolve;
  });
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>(
    {
      start(stream) {
        controller = stream;
        stream.enqueue(encoder.encode('{"presetId":'));
      },
      pull() {
        requested();
        return bodyReleased;
      },
    },
    { highWaterMark: 0 },
  );
  const pending = SELF.fetch(
    `${origin}/api/v1/rooms/${host.seat.roomId}/matches/${view.room.matchId}/pictures/1`,
    {
      method: 'PUT',
      headers: {
        Origin: origin,
        Cookie: picker.cookie,
        'Content-Type': 'application/json',
      },
      body,
    },
  );
  await bodyRequested;
  // An independent completed HTTP exchange lets the first request reach its owner without a real sleep.
  await createGuest('Barrier');
  clock.mockReturnValue(at + 120_000);
  controller!.enqueue(encoder.encode('"meadow"}'));
  controller!.close();
  release();
  const response = await pending;
  expect(response.status).toBe(409);
  await response.arrayBuffer();
  const locked = await sync(first, 'locked-after-body');
  expect(locked.room.phase).toBe('hiding');
  expect(locked.pictures.find((picture) => picture.slot === 1)?.url).toBe(
    '/presets/v2/harbor.png',
  );
});

it('UI03: picker can clear a saved choice with private, durable and idempotent replies', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(at);
  const { host, first, guests, connections } = await fixture();
  await command(first, {
    type: 'match.start',
    id: 'start-clear',
    matchId: null,
    data: { expectedRevision: (await roster(host)).revision },
  });
  const view = await sync(first, 'clear-roles');
  const index = guests.findIndex((g) => g.seat.playerId === view.pickerId);
  const picker = connections[index]!,
    other = connections[1 - index]!;
  const matchId = view.room.matchId!;
  await put(guests[index]!, matchId, 1, 'meadow');
  const action: LobbyAction = {
    type: 'pictures.clear',
    id: 'clear-choice',
    matchId,
    data: { slot: 1 },
  };
  expect(
    await command(other, { ...action, id: 'forbidden-clear' }, 'error'),
  ).toMatchObject({ data: { code: 'FORBIDDEN' } });
  await command(picker, action);
  expect((await sync(other, 'cleared-private')).pictures).toEqual([]);
  expect((await sync(other, 'cleared-slots')).filledSlots).toEqual([]);
  await put(guests[index]!, matchId, 1, 'harbor');
  await command(picker, action);
  expect((await sync(picker, 'clear-retry')).filledSlots).toEqual([1]);
  await evictDurableObject(env.ROOMS.getByName(host.seat.roomId));
  expect((await sync(picker, 'clear-restored')).pictures[0]?.url).toBe(
    PRESETS[1].url,
  );
});
