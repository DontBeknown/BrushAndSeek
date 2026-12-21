import { afterEach, expect, it, vi } from 'vitest';
import { GameClient } from './game-client';
import type { ClientState } from './game-client';
import type {
  RoomTransport,
  SocketHandlers,
} from '../transport/room-transport';
import type { Seat, LobbyAction, Picture } from '@brush-and-seek/protocol';

class TestTransport implements RoomTransport {
  connections: SocketHandlers[] = [];
  actions: LobbyAction[] = [];
  async leave(): Promise<void> {}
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
