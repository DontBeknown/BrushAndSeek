import {
  SELF,
  runDurableObjectAlarm,
  evictDurableObject,
  runInDurableObject,
} from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { RoomStore } from '../src/storage/room-store';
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

async function startSelection(count = 2) {
  const f = await fixture(count);
  if (count === 6)
    await command(f.first, {
      type: 'lobby.configure',
      id: 'teams-13',
      matchId: null,
      data: { seekerSlots: 2, hiderSlots: 4 },
    });
  await command(f.first, {
    type: 'match.start',
    id: 'start-13',
    matchId: null,
    data: { expectedRevision: (await roster(f.host)).revision },
  });
  const view = await sync(f.first, 'roles-13');
  const seekerIndices = f.guests.flatMap((g, i) =>
    view.assignments.some(
      (p) => p.playerId === g.seat.playerId && p.role === 'seeker',
    )
      ? [i]
      : [],
  );
  const observerIndex = f.guests.findIndex((g) =>
    view.assignments.some(
      (p) => p.playerId === g.seat.playerId && p.role === 'hider',
    ),
  );
  return {
    ...f,
    matchId: view.room.matchId!,
    seekerIndices,
    observer: f.connections[observerIndex]!,
    stub: env.ROOMS.getByName(f.host.seat.roomId),
  };
}
async function closeSelection(
  f: Awaited<ReturnType<typeof startSelection>>,
  index: number,
) {
  f.connections[index]!.socket.close(1000);
  await expect
    .poll(
      async () =>
        (await sync(f.observer, crypto.randomUUID())).room.players[index]
          ?.connected,
    )
    .toBe(false);
}

it.each([-1, 0, 1])(
  '13/I04: first appointment return at expiry offset %i wins once or cannot revive abandonment',
  async (offset) => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(at),
      f = await startSelection(6);
    for (const index of f.seekerIndices) await closeSelection(f, index);
    clock.mockReturnValue(at + 15000);
    await runDurableObjectAlarm(f.stub);
    expect(await sync(f.observer, 'appointment-wait')).toMatchObject({
      room: { phase: 'appointment_wait' },
      pickerId: null,
      deadlineAt: at + 45000,
    });
    clock.mockReturnValue(at + 45000 + offset);
    const [first, second] = await Promise.all(
      f.seekerIndices.map((i) => connect(f.guests[i]!)),
    );
    const views = await Promise.all([
      sync(first!, 'first-return'),
      sync(second!, 'second-return'),
    ]);
    expect(views[0]!.room.phase).toBe(offset < 0 ? 'selection' : 'lobby');
    expect(views[0]!.pickerId).toBe(views[1]!.pickerId);
    if (offset < 0) {
      expect(f.seekerIndices.map((i) => f.guests[i]!.seat.playerId)).toContain(
        views[0]!.pickerId,
      );
      expect(views[0]!.deadlineAt).toBe(at + 45000 + offset + 120000);
    } else {
      expect(views[0]!.room.matchId).toBeNull();
      await runInDurableObject(f.stub, (_instance, state) => {
        expect(
          new RoomStore(state.storage, () => 0.5, PRESETS)
            .load()!
            .checkpoint()
            .players.every((p) => !p.completedMatches),
        ).toBe(true);
      });
    }
  },
);

it.each([135000, 140000])(
  '13/I04: sole picker return at %i keeps locked pictures or receives Lobby',
  async (returnAt) => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(at),
      f = await startSelection();
    const index = f.seekerIndices[0]!;
    await put(f.guests[index]!, f.matchId, 2, 'shrine');
    clock.mockReturnValue(at + 110000);
    await closeSelection(f, index);
    expect((await sync(f.observer, 'grace-13')).graceUntil).toBe(at + 140000);
    clock.mockReturnValue(at + 120000);
    await runDurableObjectAlarm(f.stub);
    expect(await sync(f.observer, 'locked-13')).toMatchObject({
      room: { phase: 'selection_wait' },
      filledSlots: [1, 2, 3, 4],
      deadlineAt: at + 140000,
    });
    clock.mockReturnValue(at + returnAt);
    const returned = await connect(f.guests[index]!);
    const view = await sync(returned, 'picker-return-13');
    expect(view.room.phase).toBe(returnAt < 140000 ? 'hiding' : 'lobby');
    if (returnAt < 140000) {
      expect(view.deadlineAt).toBe(at + 225000);
      expect(view.pictures[1]!.url).toBe('/presets/v2/shrine.png');
    } else {
      expect(view.room.matchId).toBeNull();
      expect(view.hiders).toEqual([]);
      await runInDurableObject(f.stub, (_instance, state) => {
        expect(
          new RoomStore(state.storage, () => 0.5, PRESETS)
            .load()!
            .checkpoint()
            .players.every((p) => !p.completedMatches),
        ).toBe(true);
      });
    }
  },
);

it('13: Host and picker transfer independently without extending selection or restoring former picker authority', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(at),
    f = await startSelection(6);
  const picker = f.seekerIndices.includes(0) ? 0 : f.seekerIndices[0]!;
  await command(f.first, {
    type: 'pictures.appoint',
    id: 'appoint-13',
    matchId: f.matchId,
    data: { playerId: f.guests[picker]!.seat.playerId },
  });
  await put(f.guests[picker]!, f.matchId, 2, 'shrine');
  clock.mockReturnValue(at + 80000);
  // Observer may be the Host; choose another connected Hider for the close barrier.
  f.observer =
    f.connections[
      f.guests.findIndex((g, i) => i !== 0 && !f.seekerIndices.includes(i))
    ]!;
  await closeSelection(f, picker);
  if (picker !== 0) await closeSelection(f, 0);
  clock.mockReturnValue(at + 110000);
  await runDurableObjectAlarm(f.stub);
  const view = await sync(f.observer, 'transfers-13');
  const expectedHost = f.guests.find((_, i) => i !== picker && i !== 0)!.seat
    .playerId;
  expect(view.room.hostPlayerId).toBe(expectedHost);
  expect(view.pickerId).toBe(
    f.guests[f.seekerIndices.find((i) => i !== picker)!]!.seat.playerId,
  );
  expect(view.deadlineAt).toBe(at + 120000);
  const returned = await connect(f.guests[picker]!);
  expect(
    await command(
      returned,
      {
        type: 'pictures.confirm',
        id: 'former-picker',
        matchId: f.matchId,
        data: {},
      },
      'error',
    ),
  ).toMatchObject({ data: { code: 'FORBIDDEN' } });
  const replacement =
    f.connections[f.seekerIndices.find((i) => i !== picker)!]!;
  expect((await sync(replacement, 'preserved-slots')).pictures[0]!.url).toBe(
    '/presets/v2/shrine.png',
  );
});
