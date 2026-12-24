import { afterEach, expect, it, vi } from 'vitest';
import { evictDurableObject } from 'cloudflare:test';
import { at, fixture, command, sync } from './match-fixture';
import { connect } from './guests';
afterEach(() => vi.restoreAllMocks());
it.each([2, 6])(
  '10: %i seats persist flip cooldown and angle, deduplicate and keep Hiding frames private',
  async (count) => {
    const f = await fixture(count),
      index = f.guests.findIndex((_, i) => !f.seekers.includes(i)),
      owner = f.connections[index]!,
      seeker = f.connections[f.seekers[0]!]!;
    const id = f.guests[index]!.seat.playerId;
    vi.spyOn(Date, 'now').mockReturnValue(at + 1000);
    await command(owner, {
      type: 'hider.update',
      id: 'center',
      matchId: f.matchId,
      data: { seq: 1, move: [0, 0], dragTarget: [0.5, 0.5], strokes: [] },
    });
    vi.spyOn(Date, 'now').mockReturnValue(at + 6000);
    await command(owner, {
      type: 'hider.update',
      id: 'turn',
      matchId: f.matchId,
      data: { seq: 2, move: [0, 0], turn: 360, turnDegrees: 30, strokes: [] },
    });
    vi.spyOn(Date, 'now').mockReturnValue(at + 6100);
    const turned = (await sync(owner)).hiders.find((h) => h.playerId === id)!;
    expect(turned.spinAngle).toBeCloseTo(30);
    const flip = {
      type: 'hider.flip' as const,
      id: 'flip',
      matchId: f.matchId,
      data: {},
    };
    await command(owner, flip);
    await command(owner, flip);
    const flipped = (await sync(owner)).hiders.find((h) => h.playerId === id)!;
    expect(flipped.facing).not.toBe(turned.facing);
    expect(flipped.spinAngle).toBeCloseTo(30);
    for (const frame of seeker.frames)
      expect(JSON.stringify(frame)).not.toContain('spinAngle');
    vi.spyOn(Date, 'now').mockReturnValue(at + 90000);
    await command(owner, { ...flip, id: 'search-flip' });
    vi.spyOn(Date, 'now').mockReturnValue(at + 90499);
    expect(
      await command(owner, { ...flip, id: 'early' }, 'error'),
    ).toMatchObject({ data: { code: 'COOLDOWN' } });
    await evictDurableObject(f.stub);
    const replacement = await connect(f.guests[index]!);
    const restored = (await sync(replacement)).hiders.find(
      (h) => h.playerId === id,
    )!;
    expect(restored).toMatchObject({
      spinAngle: 30,
      flipUntil: at + 90500,
      facing: turned.facing,
    });
    vi.spyOn(Date, 'now').mockReturnValue(at + 90500);
    await command(replacement, { ...flip, id: 'legal' });
    expect(
      (await sync(seeker)).hiders.find((h) => h.playerId === id)!.facing,
    ).toBe(flipped.facing);
    for (const c of [...f.connections, replacement]) c.socket.close();
  },
);
