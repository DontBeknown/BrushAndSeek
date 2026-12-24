import { afterEach, expect, it, vi } from 'vitest';
import { evictDurableObject, runDurableObjectAlarm } from 'cloudflare:test';
import { at, fixture, command, sync } from './match-fixture';
import { connect } from './guests';
afterEach(() => vi.restoreAllMocks());
it.each([2, 6])(
  '11/I03/I04: %i seats persist source paint and the original arrival across eviction',
  async (count) => {
    const f = await fixture(count),
      index = f.guests.findIndex((_, i) => !f.seekers.includes(i)),
      owner = f.connections[index]!,
      seeker = f.connections[f.seekers[0]!]!,
      id = f.guests[index]!.seat.playerId;
    const initial = (await sync(owner)).hiders.find((h) => h.playerId === id)!,
      target = (initial.slot % 4) + 1;
    vi.spyOn(Date, 'now').mockReturnValue(at + 1000);
    await command(owner, {
      type: 'hider.switch',
      id: 'instant',
      matchId: f.matchId,
      data: { slot: target },
    });
    const source = (await sync(owner)).hiders.find((h) => h.playerId === id)!;
    expect(source.slot).toBe(target);
    expect(source.switchRevision).toBe(1);
    for (const frame of seeker.frames)
      expect(JSON.stringify(frame)).not.toContain('pendingSwitch');
    vi.spyOn(Date, 'now').mockReturnValue(at + 90000);
    const action = {
      type: 'hider.switch' as const,
      id: 'delayed',
      matchId: f.matchId,
      data: { slot: initial.slot },
    };
    await command(owner, action);
    await command(owner, action);
    expect(
      (await sync(seeker)).hiders.find((h) => h.playerId === id)!.pendingSwitch,
    ).toEqual({ toSlot: initial.slot, completesAt: at + 92000 });
    await command(owner, {
      type: 'hider.update',
      id: 'paint',
      matchId: f.matchId,
      data: {
        seq: 1,
        switchRevision: 1,
        move: [1, 0],
        turn: 360,
        strokes: [
          {
            strokeId: 's',
            begin: true,
            end: false,
            color: '#FF0000',
            size: 0.1,
            opacity: 0.5,
            points: [[0.5, 0.5]],
          },
        ],
      },
    });
    expect(
      await command(
        owner,
        { type: 'hider.flip', id: 'locked', matchId: f.matchId, data: {} },
        'error',
      ),
    ).toMatchObject({ data: { code: 'TRANSITION_PENDING' } });
    await evictDurableObject(f.stub);
    vi.spyOn(Date, 'now').mockReturnValue(at + 91000);
    const replacement = await connect(f.guests[index]!);
    expect(
      (await sync(replacement)).hiders.find((h) => h.playerId === id),
    ).toMatchObject({
      slot: target,
      x: source.x,
      y: source.y,
      pendingSwitch: { completesAt: at + 92000 },
    });
    vi.spyOn(Date, 'now').mockReturnValue(at + 92000);
    await runDurableObjectAlarm(f.stub);
    const arrived = (await sync(replacement)).hiders.find(
      (h) => h.playerId === id,
    )!;
    expect(arrived).toMatchObject({
      slot: initial.slot,
      switchRevision: 2,
      pendingSwitch: null,
    });
    expect(arrived.strokes).toHaveLength(2);
    await command(replacement, action);
    expect(
      (await sync(replacement)).hiders.find((h) => h.playerId === id),
    ).toEqual(arrived);
    vi.spyOn(Date, 'now').mockReturnValue(at + 92100);
    expect(
      await command(
        replacement,
        {
          type: 'hider.update',
          id: 'stale',
          matchId: f.matchId,
          data: { seq: 2, switchRevision: 1, move: [1, 0], strokes: [] },
        },
        'error',
      ),
    ).toMatchObject({ data: { code: 'STALE_SWITCH' } });
    vi.spyOn(Date, 'now').mockReturnValue(at + 92200);
    expect(
      (await sync(replacement)).hiders.find((h) => h.playerId === id)!.x,
    ).toBe(arrived.x);
    for (const c of [...f.connections, replacement]) c.socket.close();
  },
);
