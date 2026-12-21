import { afterEach, expect, it, vi } from 'vitest';
import { GameClient } from './game-client';
import type { ClientState } from './game-client';
import type {
  RoomTransport,
  SocketHandlers,
} from '../transport/room-transport';
import type { Seat } from '@brush-and-seek/protocol';

class TestTransport implements RoomTransport {
  connections: SocketHandlers[] = [];
  create(): Promise<Seat> {
    throw new Error('Not used by resume');
  }
  join(): Promise<Seat> {
    throw new Error('Not used by resume');
  }
  connect(_roomId: string, handlers: SocketHandlers): () => void {
    this.connections.push(handlers);
    return () => {};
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
