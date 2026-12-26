import { afterEach, expect, it, vi } from 'vitest';
import { GameClient } from './game-client';
import type { ClientState } from './game-client';
import type {
  RoomTransport,
  SocketHandlers,
} from '../transport/room-transport';
import { PRESETS } from '@brush-and-seek/protocol';
import type { Seat, LobbyAction, Picture } from '@brush-and-seek/protocol';

class TestTransport implements RoomTransport {
  connections: SocketHandlers[] = [];
  actions: LobbyAction[] = [];
  async leave(): Promise<void> {}
  async uploadPicture(): Promise<Picture> {
    throw new Error('Not used in socket tests');
  }
  async setPreset(): Promise<Picture> {
    throw new Error('Not used in socket tests');
  }
  create(): Promise<Seat> {
    throw new Error('Not used by resume');
  }
  join(): Promise<Seat> {
    throw new Error('Not used by resume');
  }
  connect(_roomId: string, handlers: SocketHandlers) {
    this.connections.push(handlers);
    return {
      close: () => {},
      send: (action: LobbyAction) => {
        this.actions.push(action);
        return true;
      },
    };
  }
  deliver(index: number, data: unknown): void {
    this.connections[index]?.message(JSON.stringify(data));
  }
}
function snapshot(revision: number, selfId = 'p1') {
  return {
    type: 'state.snapshot',
    revision,
    matchId: null,
    serverAt: 1000,
    data: {
      room: {
        roomId: 'TESTROOM',
        selfId,
        hostPlayerId: 'p1',
        players: [{ playerId: 'p1', displayName: 'Nok', connected: true }],
        seekerSlots: 1,
        hiderSlots: 1,
        phase: 'lobby',
        matchId: null,
        revision,
      },
      assignments: [],
      pickerId: null,
      pictures: [],
      deadlineAt: null,
      searchStartedAt: null,
      graceUntil: null,
      readyIds: [],
      caughtIds: [],
      hiders: [],
      self: { nextSeq: null, viewedSlot: null, cooldownUntil: null },
      winner: null,
    },
  };
}
afterEach(() => vi.useRealTimers());

function hidingSnapshot(revision = 1) {
  const base = snapshot(revision);
  return {
    ...base,
    matchId: 'm1',
    data: {
      ...base.data,
      room: { ...base.data.room, phase: 'hiding', matchId: 'm1' },
      assignments: [{ playerId: 'p1', role: 'seeker' }],
      pictures: PRESETS.map((p, index) => ({
        slot: index + 1,
        kind: 'preset',
        url: p.url,
        width: p.width,
        height: p.height,
      })),
      deadlineAt: 91_000,
      uvMapVersion: 'v1',
    },
  };
}
const decodedImage = () =>
  ({ naturalWidth: 960, naturalHeight: 540 }) as HTMLImageElement;

it('09: paints the pending source Pose, discards stale gestures at completion and waits for fresh movement', () => {
  vi.useFakeTimers();
  const transport = new TestTransport(),
    client = new GameClient(transport, async () => decodedImage());
  const base = hidingSnapshot();
  const body = {
    playerId: 'p1',
    slot: 1,
    x: 0.5,
    y: 0.5,
    z: 0,
    pose: 'standing',
    poseRevision: 0,
    pendingPose: null,
    facing: 'right',
    spinAngle: 0,
    strokes: [],
    pendingSwitch: null,
  };
  const frame = {
    ...base,
    data: {
      ...base.data,
      assignments: [{ playerId: 'p1', role: 'hider' }],
      hiders: [body],
      self: { nextSeq: 1, viewedSlot: null, cooldownUntil: null },
    },
  };
  client.resume('TESTROOM');
  transport.deliver(0, frame);
  client.move([1, 0]);
  transport.deliver(0, {
    ...frame,
    revision: 2,
    data: {
      ...frame.data,
      hiders: [
        { ...body, pendingPose: { toPose: 'crouching', completesAt: 3000 } },
      ],
    },
  });
  expect(client.canMove()).toBe(false);
  expect(client.canPaint()).toBe(true);
  const stroke = {
    strokeId: 's',
    begin: true,
    end: false,
    color: '#123456',
    opacity: 1,
    size: 0.1,
    points: [[0.5, 0.5]] as [number, number][],
  };
  client.paint(stroke);
  vi.advanceTimersByTime(50);
  expect(
    transport.actions.filter((a) => a.type === 'hider.update').at(-1),
  ).toMatchObject({
    data: { move: [0, 0], poseRevision: 0, strokes: [stroke] },
  });
  client.paint({ ...stroke, begin: false });
  transport.deliver(0, {
    ...frame,
    revision: 3,
    data: {
      ...frame.data,
      hiders: [{ ...body, pose: 'crouching', poseRevision: 1 }],
      self: { ...frame.data.self, nextSeq: 2 },
    },
  });
  expect(client.paintHistory('p1')).toEqual([]);
  vi.advanceTimersByTime(500);
  expect(
    transport.actions.filter((a) => a.type === 'hider.update'),
  ).toHaveLength(1);
  expect(client.canMove()).toBe(true);
  client.disconnect();
});

it('08: predicts paint, combines it with movement, removes echoed marks and discards reconnect input', () => {
  vi.useFakeTimers();
  const transport = new TestTransport(),
    client = new GameClient(transport, async () => decodedImage());
  client.resume('TESTROOM');
  const base = hidingSnapshot();
  const body = {
    playerId: 'p1',
    slot: 1,
    x: 0.5,
    y: 0.5,
    z: 0,
    pose: 'standing',
    facing: 'right',
    spinAngle: 0,
    strokes: [],
    pendingSwitch: null,
  };
  const frame = {
    ...base,
    data: {
      ...base.data,
      assignments: [{ playerId: 'p1', role: 'hider' }],
      hiders: [body],
      self: { nextSeq: 1, viewedSlot: null, cooldownUntil: null },
    },
  };
  transport.deliver(0, frame);
  const stroke = {
    strokeId: 's',
    begin: true,
    end: true,
    color: '#123456',
    opacity: 0.5,
    size: 0.1,
    points: [[0.5, 0.5]] as [number, number][],
  };
  client.move([1, 0]);
  client.paint(stroke);
  expect(client.paintHistory('p1')).toHaveLength(1);
  vi.advanceTimersByTime(50);
  expect(
    transport.actions.filter((a) => a.type === 'hider.update'),
  ).toMatchObject([{ data: { seq: 1, move: [1, 0], strokes: [stroke] } }]);
  transport.deliver(0, {
    ...frame,
    revision: 2,
    data: {
      ...frame.data,
      hiders: [{ ...body, strokes: [{ ...stroke, drawingPose: 'standing' }] }],
      self: { ...frame.data.self, nextSeq: 2 },
    },
  });
  expect(client.paintHistory('p1')).toHaveLength(1);
  client.move([0, 0]);
  vi.advanceTimersByTime(500);
  expect(
    transport.actions.filter((a) => a.type === 'hider.update'),
  ).toHaveLength(2);
  client.paint({ ...stroke, strokeId: 'discard' });
  client.resume('TESTROOM');
  vi.advanceTimersByTime(500);
  expect(
    transport.actions.filter((a) => a.type === 'hider.update'),
  ).toHaveLength(2);
  client.disconnect();
});

it('07: batches movement every 50 ms, flushes a final stop and stays silent', () => {
  vi.useFakeTimers();
  const transport = new TestTransport(),
    client = new GameClient(transport, async () => decodedImage());
  client.resume('TESTROOM');
  const base = hidingSnapshot();
  transport.deliver(0, {
    ...base,
    data: {
      ...base.data,
      assignments: [{ playerId: 'p1', role: 'hider' }],
      self: { nextSeq: 1, viewedSlot: null, cooldownUntil: null },
    },
  });
  client.move([1, 0]);
  vi.advanceTimersByTime(49);
  expect(
    transport.actions.filter((a) => a.type === 'hider.update'),
  ).toHaveLength(0);
  vi.advanceTimersByTime(1);
  client.move([0, 0]);
  vi.advanceTimersByTime(50);
  const sent = transport.actions.filter((a) => a.type === 'hider.update');
  expect(sent).toMatchObject([
    { data: { seq: 1, move: [1, 0], strokes: [] } },
    { data: { seq: 2, move: [0, 0], strokes: [] } },
  ]);
  vi.advanceTimersByTime(500);
  expect(
    transport.actions.filter((a) => a.type === 'hider.update'),
  ).toHaveLength(2);
  client.disconnect();
});

it('07: a sequence gap syncs then flushes a fresh stop at the expected sequence', () => {
  vi.useFakeTimers();
  const transport = new TestTransport(),
    client = new GameClient(transport, async () => decodedImage());
  const base = hidingSnapshot();
  const frame = {
    ...base,
    data: {
      ...base.data,
      assignments: [{ playerId: 'p1', role: 'hider' }],
      self: { nextSeq: 1, viewedSlot: null, cooldownUntil: null },
    },
  };
  client.resume('TESTROOM');
  transport.deliver(0, frame);
  client.move([1, 0]);
  vi.advanceTimersByTime(50);
  const input = transport.actions.find((a) => a.type === 'hider.update')!;
  transport.deliver(0, {
    type: 'error',
    replyTo: input.id,
    matchId: 'm1',
    revision: 1,
    serverAt: 1050,
    data: { code: 'SEQ_GAP', expectedSeq: 1, message: 'Sync' },
  });
  expect(transport.actions.at(-1)?.type).toBe('state.sync');
  expect(client.canMove()).toBe(false);
  transport.deliver(0, frame);
  vi.advanceTimersByTime(50);
  expect(
    transport.actions.filter((a) => a.type === 'hider.update').at(-1),
  ).toMatchObject({ data: { seq: 1, move: [0, 0] } });
  client.resume('TESTROOM');
  vi.advanceTimersByTime(500);
  expect(
    transport.actions.filter((a) => a.type === 'hider.update'),
  ).toHaveLength(2);
  client.disconnect();
});

it('U07: remote movement interpolates positions, keeps z discrete and holds the last sample', () => {
  vi.useFakeTimers();
  const transport = new TestTransport(),
    client = new GameClient(transport, async () => decodedImage());
  client.resume('TESTROOM');
  const base = hidingSnapshot();
  const body = {
    playerId: 'p2',
    slot: 1,
    x: 0.5,
    y: 0.5,
    z: 0,
    pose: 'standing',
    facing: 'right',
    spinAngle: 0,
    strokes: [],
    pendingSwitch: null,
  };
  transport.deliver(0, {
    ...base,
    serverAt: 1000,
    data: { ...base.data, hiders: [body] },
  });
  transport.deliver(0, {
    ...base,
    revision: 2,
    serverAt: 1050,
    data: { ...base.data, hiders: [{ ...body, x: 0.52, z: 1 }] },
  });
  vi.advanceTimersByTime(25);
  expect(client.renderedHiders()[0]).toMatchObject({ x: 0.51, z: 0 });
  vi.advanceTimersByTime(1000);
  expect(client.renderedHiders()[0]).toMatchObject({ x: 0.52, z: 1 });
  client.disconnect();
});

it('06: sends a view change and guess immediately in socket order, confirms feedback once and discards reconnect input', () => {
  const transport = new TestTransport(),
    client = new GameClient(transport, async () => decodedImage());
  let current: ClientState | undefined;
  client.subscribe((state) => {
    current = state;
  });
  client.resume('TESTROOM');
  const base = hidingSnapshot();
  transport.deliver(0, {
    ...base,
    data: {
      ...base.data,
      room: { ...base.data.room, phase: 'search' },
      readyIds: ['p1'],
      self: { nextSeq: null, viewedSlot: 1, cooldownUntil: null },
    },
  });
  client.viewPicture(2);
  client.guess(2, 0.4, 0.6, 300);
  const actions = transport.actions.filter(
    (a) => a.type === 'seeker.view' || a.type === 'seeker.guess',
  );
  expect(actions.map((a) => a.type)).toEqual(['seeker.view', 'seeker.guess']);
  expect(actions[1]).toMatchObject({
    data: { slot: 2, x: 0.4, y: 0.6, touch: { displayShortCssPx: 300 } },
  });
  const reply = {
    type: 'guess.result',
    matchId: 'm1',
    revision: 2,
    serverAt: 1000,
    replyTo: actions[1]!.id,
    data: { outcome: 'miss', caughtId: null, cooldownUntil: 2000 },
  };
  transport.deliver(0, reply);
  expect(current?.view?.self.cooldownUntil).toBe(2000);
  const feedback = current?.guessFeedback;
  transport.deliver(0, reply);
  expect(current?.guessFeedback).toBe(feedback);
  client.guess(2, 0.4, 0.6);
  expect(
    transport.actions.filter((a) => a.type === 'seeker.guess'),
  ).toHaveLength(1);
  client.resume('TESTROOM');
  transport.deliver(0, reply);
  expect(current?.guessFeedback).toBeNull();
  expect(
    transport.actions.filter((a) => a.type === 'seeker.guess'),
  ).toHaveLength(1);
  client.disconnect();
});

it('07: sustained movement snapshots share clock probes until the next connection', () => {
  vi.useFakeTimers();
  const transport = new TestTransport();
  const client = new GameClient(transport);
  const probes = () => transport.actions.filter((a) => a.type === 'clock.ping');
  client.resume('TESTROOM');
  for (let i = 1; i <= 100; i++) {
    transport.deliver(0, hidingSnapshot(i));
    vi.advanceTimersByTime(50);
  }
  expect(probes()).toHaveLength(1);
  transport.deliver(0, hidingSnapshot(101));
  expect(probes()).toHaveLength(2);
  client.resume('TESTROOM');
  transport.deliver(1, hidingSnapshot(102));
  expect(probes()).toHaveLength(3);
  client.disconnect();
});

it('06: echoes a server timing challenge without sending a client timestamp', () => {
  const transport = new TestTransport(),
    client = new GameClient(transport);
  client.resume('TESTROOM');
  transport.deliver(0, snapshot(1));
  transport.deliver(0, {
    type: 'clock.pong',
    matchId: null,
    revision: 1,
    serverAt: 1000,
    data: { probeId: 'server-probe' },
  });
  expect(
    transport.actions.find((a) => a.type === 'clock.observed'),
  ).toMatchObject({ data: { probeId: 'server-probe' } });
  client.disconnect();
});
it('06: freezes guess input one millisecond before, at and after the local Search deadline', () => {
  vi.useFakeTimers();
  const transport = new TestTransport(),
    client = new GameClient(transport, async () => decodedImage());
  client.resume('TESTROOM');
  const base = hidingSnapshot();
  transport.deliver(0, {
    ...base,
    serverAt: 119_999,
    data: {
      ...base.data,
      room: { ...base.data.room, phase: 'search' },
      deadlineAt: 120_000,
      readyIds: ['p1'],
      self: { nextSeq: null, viewedSlot: 1, cooldownUntil: null },
    },
  });
  client.guess(1, 0, 0);
  expect(
    transport.actions.filter((a) => a.type === 'seeker.guess'),
  ).toHaveLength(1);
  vi.advanceTimersByTime(1);
  client.guess(1, 0, 0);
  client.viewPicture(2);
  vi.advanceTimersByTime(1);
  client.guess(1, 0, 0);
  expect(
    transport.actions.filter((a) => a.type === 'seeker.guess'),
  ).toHaveLength(1);
  expect(transport.actions.some((a) => a.type === 'seeker.view')).toBe(false);
  client.disconnect();
});

it('05: delayed background decoding after victory cannot send readiness; completion clears pictures', async () => {
  const transport = new TestTransport();
  const pending: Array<(image: HTMLImageElement) => void> = [];
  const client = new GameClient(
    transport,
    () =>
      new Promise((resolve) => {
        pending.push(resolve);
      }),
  );
  let current: ClientState | undefined;
  client.subscribe((state) => {
    current = state;
  });
  client.resume('TESTROOM');
  const hiding = hidingSnapshot();
  transport.deliver(0, hiding);
  const reveal = {
    ...hiding,
    type: 'match.ended',
    revision: 2,
    data: {
      ...hiding.data,
      room: { ...hiding.data.room, phase: 'reveal', revision: 2 },
      winner: 'hiders',
    },
  };
  transport.deliver(0, reveal);
  for (const resolve of pending) resolve(decodedImage());
  await vi.waitFor(() => expect(client.background(1)).toBeDefined());
  expect(current?.view?.winner).toBe('hiders');
  expect(transport.actions.some((a) => a.type === 'pictures.ready')).toBe(
    false,
  );
  transport.deliver(0, {
    ...reveal,
    type: 'phase.changed',
    revision: 3,
    data: {
      ...reveal.data,
      room: { ...reveal.data.room, phase: 'complete', revision: 3 },
      pictures: [],
    },
  });
  expect(client.background(1)).toBeUndefined();
  const rematch = client.rematch();
  const action = transport.actions.find((a) => a.type === 'match.rematch')!;
  expect(action).toMatchObject({
    matchId: 'm1',
    data: { expectedRevision: 3 },
  });
  transport.deliver(0, {
    type: 'action.ack',
    matchId: 'm2',
    revision: 4,
    serverAt: 2000,
    replyTo: action.id,
    data: {},
  });
  expect(await rematch).toBe(true);
  client.disconnect();
});

it('I04: confirms readiness once after all four decodes and rechecks on a new connection', async () => {
  const transport = new TestTransport();
  const completions: Array<(image: HTMLImageElement) => void> = [];
  const client = new GameClient(
    transport,
    () =>
      new Promise((resolve) => {
        completions.push(resolve);
      }),
  );
  client.resume('TESTROOM');
  transport.deliver(0, hidingSnapshot());
  expect(completions).toHaveLength(4);
  for (const resolve of completions.slice(0, 3)) resolve(decodedImage());
  await Promise.resolve();
  await Promise.resolve();
  expect(
    transport.actions.filter((a) => a.type === 'pictures.ready'),
  ).toHaveLength(0);
  completions[3]!(decodedImage());
  await vi.waitFor(() =>
    expect(
      transport.actions.filter((a) => a.type === 'pictures.ready'),
    ).toHaveLength(1),
  );
  transport.deliver(0, hidingSnapshot(2));
  expect(completions).toHaveLength(4);
  client.resume('TESTROOM');
  transport.deliver(1, hidingSnapshot(3));
  expect(completions).toHaveLength(8);
  for (const resolve of completions.slice(4)) resolve(decodedImage());
  await vi.waitFor(() =>
    expect(
      transport.actions.filter((a) => a.type === 'pictures.ready'),
    ).toHaveLength(2),
  );
  client.disconnect();
  expect(client.background(1)).toBeUndefined();
});

it('I04: a failed or stale decode cannot send readiness or install old match resources', async () => {
  const transport = new TestTransport();
  const decode = vi
    .fn(async () => decodedImage())
    .mockRejectedValueOnce(new Error('decode failed'));
  const client = new GameClient(transport, decode);
  let current: ClientState | undefined;
  client.subscribe((state) => {
    current = state;
  });
  client.resume('TESTROOM');
  transport.deliver(0, hidingSnapshot());
  await vi.waitFor(() =>
    expect(current?.error).toContain('Retry picture loading'),
  );
  expect(
    transport.actions.filter((a) => a.type === 'pictures.ready'),
  ).toHaveLength(0);
  client.retryBackgrounds();
  await vi.waitFor(() =>
    expect(
      transport.actions.filter((a) => a.type === 'pictures.ready'),
    ).toHaveLength(1),
  );
  client.disconnect();
  const pending: Array<(image: HTMLImageElement) => void> = [];
  const stale = new GameClient(
    transport,
    () =>
      new Promise((resolve) => {
        pending.push(resolve);
      }),
  );
  stale.resume('TESTROOM');
  transport.deliver(1, hidingSnapshot());
  transport.deliver(1, snapshot(4));
  for (const resolve of pending) resolve(decodedImage());
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  expect(stale.background(1)).toBeUndefined();
  expect(
    transport.actions.filter((a) => a.type === 'pictures.ready'),
  ).toHaveLength(1);
  stale.disconnect();
});

it('installs one confirmed view for all subscribers and ignores older roster deltas', () => {
  const transport = new TestTransport();
  const client = new GameClient(transport);
  let current: ClientState | undefined;
  let other: ClientState | undefined;
  client.subscribe((state) => {
    current = state;
  });
  client.subscribe((state) => {
    other = state;
  });
  client.resume('TESTROOM');
  expect(current?.connection).toBe('connecting');
  transport.deliver(0, snapshot(10));
  expect(current?.connection).toBe('connected');
  expect(current?.room?.revision).toBe(10);
  transport.deliver(0, {
    type: 'lobby.updated',
    matchId: null,
    revision: 9,
    serverAt: 900,
    data: snapshot(9).data.room,
  });
  expect(current?.room?.revision).toBe(10);
  expect(other?.room).toBe(current?.room);
  client.disconnect();
});

it('confirms only a current server warning once and ignores older retried statuses', () => {
  const transport = new TestTransport();
  const client = new GameClient(transport);
  client.resume('TESTROOM');
  transport.deliver(0, snapshot(1));
  client.confirmPresence();
  expect(
    transport.actions.filter((action) => action.type === 'session.stay'),
  ).toHaveLength(0);
  transport.deliver(0, {
    type: 'session.status',
    revision: 1,
    matchId: null,
    serverAt: 1000,
    data: { idleExpiresAt: 121_000, absoluteExpiresAt: 1_000_000 },
  });
  client.confirmPresence();
  client.confirmPresence();
  const stays = transport.actions.filter(
    (action) => action.type === 'session.stay',
  );
  expect(stays).toHaveLength(1);
  transport.deliver(0, {
    type: 'session.status',
    revision: 1,
    matchId: null,
    serverAt: 2000,
    replyTo: stays[0]?.id,
    data: { idleExpiresAt: 1_802_000, absoluteExpiresAt: 1_000_000 },
  });
  transport.deliver(0, {
    type: 'session.status',
    revision: 1,
    matchId: null,
    serverAt: 3000,
    data: { idleExpiresAt: 121_000, absoluteExpiresAt: 1_000_000 },
  });
  client.confirmPresence();
  expect(
    transport.actions.filter((action) => action.type === 'session.stay'),
  ).toHaveLength(1);
  client.disconnect();
});

it('discards old callbacks and resets the revision baseline when a new connection restores an older checkpoint', () => {
  const transport = new TestTransport();
  const client = new GameClient(transport);
  let current: ClientState | undefined;
  client.subscribe((state) => {
    current = state;
  });
  client.resume('TESTROOM');
  transport.deliver(0, snapshot(10));
  client.resume('TESTROOM');
  transport.deliver(1, snapshot(4));
  transport.deliver(0, snapshot(15, 'old-socket'));
  transport.connections[0]?.close(4001);
  expect(current?.room?.revision).toBe(4);
  expect(current?.room?.selfId).toBe('p1');
  expect(current?.connection).toBe('connected');
  client.disconnect();
});

it.each([4001, 4009])(
  'stops automatic reconnect after terminal close code %i',
  (code) => {
    vi.useFakeTimers();
    const transport = new TestTransport();
    const client = new GameClient(transport);
    let current: ClientState | undefined;
    client.subscribe((state) => {
      current = state;
    });
    client.resume('TESTROOM');
    transport.connections[0]?.close(code);
    vi.advanceTimersByTime(20_000);
    expect(transport.connections).toHaveLength(1);
    expect(current?.connection).toBe(code === 4001 ? 'expired' : 'replaced');
    expect(current?.room).toBeNull();
    client.disconnect();
  },
);

it('03: sends revision-scoped intentions and preserves Match data through roster updates', async () => {
  const transport = new TestTransport();
  const client = new GameClient(transport);
  let current: ClientState | undefined;
  client.subscribe((state) => {
    current = state;
  });
  client.resume('TESTROOM');
  transport.deliver(0, snapshot(5));
  const configuring = client.configureTeams(2, 4);
  const configuration = transport.actions.find(
    (action) => action.type === 'lobby.configure',
  );
  expect(configuration).toMatchObject({
    matchId: null,
    data: { seekerSlots: 2, hiderSlots: 4 },
  });
  transport.deliver(0, {
    type: 'action.ack',
    replyTo: configuration?.id,
    revision: 6,
    matchId: null,
    serverAt: 1000,
    data: {},
  });
  await expect(configuring).resolves.toBe(true);
  const started = snapshot(7);
  const matchRoom = { ...started.data.room, phase: 'selection', matchId: 'm1' };
  transport.deliver(0, {
    type: 'match.started',
    revision: 7,
    matchId: 'm1',
    serverAt: 1000,
    data: {
      ...started.data,
      room: matchRoom,
      pickerId: 'p1',
      deadlineAt: 121_000,
      assignments: [{ playerId: 'p1', role: 'seeker' }],
    },
  });
  transport.deliver(0, {
    type: 'lobby.updated',
    revision: 8,
    matchId: 'm1',
    serverAt: 1000,
    data: { ...matchRoom, revision: 8 },
  });
  expect(current).toMatchObject({
    view: { assignments: [{ playerId: 'p1', role: 'seeker' }], pickerId: 'p1' },
  });
  const confirming = client.confirmPictures();
  expect(
    transport.actions.find((action) => action.type === 'pictures.confirm'),
  ).toMatchObject({ matchId: 'm1' });
  client.resume('TESTROOM');
  await expect(confirming).resolves.toBe(false);
  client.disconnect();
});

it('10: combines turn and movement in one stream and flushes a final stop then silence', async () => {
  vi.useFakeTimers();
  const transport = new TestTransport(),
    client = new GameClient(transport, async () => ({}) as HTMLImageElement);
  client.resume('TESTROOM');
  const event = hidingSnapshot();
  event.data.assignments = [{ playerId: 'p1', role: 'hider' }];
  transport.deliver(0, event);
  client.move([1, 0]);
  client.turn(360);
  await vi.advanceTimersByTimeAsync(50);
  expect(
    transport.actions.filter((a) => a.type === 'hider.update'),
  ).toMatchObject([{ data: { seq: 1, move: [1, 0], turn: 360 } }]);
  client.move([0, 0]);
  client.turn(0);
  await vi.advanceTimersByTimeAsync(50);
  expect(
    transport.actions.filter((a) => a.type === 'hider.update').at(-1),
  ).toMatchObject({ data: { seq: 2, move: [0, 0], turn: 0 } });
  const count = transport.actions.filter(
    (a) => a.type === 'hider.update',
  ).length;
  await vi.advanceTimersByTimeAsync(500);
  expect(
    transport.actions.filter((a) => a.type === 'hider.update'),
  ).toHaveLength(count);
  client.disconnect();
});

it('11: requests a switch, paints the source during transit and discards stale input at arrival', async () => {
  vi.useFakeTimers();
  const transport = new TestTransport(),
    client = new GameClient(transport, async () => decodedImage());
  client.resume('TESTROOM');
  const base = hidingSnapshot(),
    body = {
      playerId: 'p1',
      slot: 1,
      x: 0.5,
      y: 0.5,
      z: 0,
      pose: 'standing',
      facing: 'right',
      spinAngle: 0,
      strokes: [],
      pendingSwitch: null,
      switchRevision: 0,
    };
  const frame = {
    ...base,
    data: {
      ...base.data,
      assignments: [{ playerId: 'p1', role: 'hider' }],
      hiders: [body],
      self: { nextSeq: 1, viewedSlot: null, cooldownUntil: null },
    },
  };
  transport.deliver(0, frame);
  void client.switchPicture(2);
  expect(transport.actions.at(-1)).toMatchObject({
    type: 'hider.switch',
    data: { slot: 2 },
  });
  transport.deliver(0, {
    ...frame,
    revision: 2,
    data: {
      ...frame.data,
      hiders: [{ ...body, pendingSwitch: { toSlot: 2, completesAt: 3000 } }],
    },
  });
  expect(client.canMove()).toBe(false);
  expect(client.canPaint()).toBe(true);
  client.paint({
    strokeId: 's',
    begin: true,
    end: false,
    color: '#FF0000',
    opacity: 1,
    size: 0.1,
    points: [[0.5, 0.5]],
  });
  await vi.advanceTimersByTimeAsync(50);
  expect(
    transport.actions.filter((a) => a.type === 'hider.update').at(-1),
  ).toMatchObject({
    data: { move: [0, 0], switchRevision: 0, strokes: [{ strokeId: 's' }] },
  });
  const epoch = client.movementEpoch;
  transport.deliver(0, {
    ...frame,
    revision: 3,
    data: {
      ...frame.data,
      hiders: [{ ...body, slot: 2, switchRevision: 1 }],
      self: { nextSeq: 2, viewedSlot: null, cooldownUntil: null },
    },
  });
  expect(client.movementEpoch).toBe(epoch + 1);
  expect(client.paintHistory('p1')).toEqual([]);
  const count = transport.actions.filter(
    (a) => a.type === 'hider.update',
  ).length;
  await vi.advanceTimersByTimeAsync(200);
  expect(
    transport.actions.filter((a) => a.type === 'hider.update'),
  ).toHaveLength(count);
  client.disconnect();
});

it('12: delivers only fresh live cues once, without replaying on reconnect or filtering a prior authoritative view', () => {
  vi.useFakeTimers();
  const t = new TestTransport(),
    c = new GameClient(t, async () => decodedImage());
  c.resume('TESTROOM');
  const frame = hidingSnapshot();
  const view = {
    ...frame.data,
    room: { ...frame.data.room, phase: 'search' },
    searchStartedAt: 1000,
    deadlineAt: 121000,
    readyIds: ['p1'],
    self: { nextSeq: null, viewedSlot: 2, cooldownUntil: null },
  };
  t.deliver(0, { ...frame, serverAt: 61000, data: view });
  const heard: unknown[] = [];
  c.onSoundCue((cue) => heard.push(cue));
  const cue = {
    type: 'sound.cue',
    matchId: 'm1',
    revision: 2,
    serverAt: 61000,
    data: { slot: 1, sources: [{ x: 0.4 }] },
  };
  t.deliver(0, cue);
  t.deliver(0, cue);
  expect(heard).toHaveLength(1);
  t.deliver(0, { ...cue, matchId: 'old' });
  expect(heard).toHaveLength(1);
  c.disconnect();
  t.deliver(0, { ...cue, serverAt: 91000 });
  expect(heard).toHaveLength(1);
});
