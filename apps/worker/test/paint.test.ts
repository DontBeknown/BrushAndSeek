import { afterEach, expect, it, vi } from 'vitest';
import { evictDurableObject } from 'cloudflare:test';
import { at, fixture, command, sync } from './match-fixture';
import { connect } from './guests';

afterEach(() => vi.restoreAllMocks());
it.each([2, 6])(
  'I03: %i seats persist an open mixed stroke once and keep paint out of Seeker frames until ready Search',
  async (count) => {
    const f = await fixture(count);
    const index = f.guests.findIndex((_, i) => !f.seekers.includes(i));
    const owner = f.connections[index]!,
      seeker = f.connections[f.seekers[0]!]!;
    const before = await sync(owner),
      body = before.hiders.find((h) => h.playerId === before.room.selfId)!;
    vi.spyOn(Date, 'now').mockReturnValue(at + 1000);
    const stroke = {
      strokeId: 'paint',
      begin: true,
      end: false,
      color: '#547A39',
      size: 0.1,
      opacity: 0.5,
      points: [[0.5, 0.5]] as [number, number][],
    };
    const action = {
      type: 'hider.update' as const,
      id: 'mixed',
      matchId: f.matchId,
      data: {
        seq: 1,
        move: [0, 0] as [number, number],
        dragTarget: [body.x < 0.5 ? 0.8 : 0.2, body.y] as [number, number],
        strokes: [stroke],
      },
    };
    await command(owner, action);
    await command(owner, { ...action, id: 'same-sequence' });
    expect(
      (await sync(owner)).hiders.find((h) => h.playerId === body.playerId)!
        .strokes,
    ).toEqual([{ ...stroke, drawingPose: body.pose }]);
    await command(
      owner,
      {
        ...action,
        id: 'invalid-continuation',
        data: {
          ...action.data,
          seq: 2,
          strokes: [{ ...stroke, begin: false, opacity: 0.6 }],
        },
      },
      'error',
    );
    expect((await sync(owner)).self.nextSeq).toBe(2);
    expect((await sync(seeker)).hiders).toEqual([]);
    for (const frame of seeker.frames)
      expect(JSON.stringify(frame)).not.toContain('strokeId');
    await evictDurableObject(f.stub);
    const replacement = await connect(f.guests[index]!);
    const restored = await sync(replacement);
    expect(restored.uvMapVersion).toBe('v1');
    expect(
      restored.hiders.find((h) => h.playerId === body.playerId)!.strokes,
    ).toEqual([{ ...stroke, drawingPose: body.pose }]);
    vi.spyOn(Date, 'now').mockReturnValue(at + 1100);
    await command(replacement, {
      ...action,
      id: 'end',
      data: {
        seq: 2,
        move: [0, 0],
        strokes: [{ ...stroke, begin: false, end: true, points: [] }],
      },
    });
    vi.spyOn(Date, 'now').mockReturnValue(at + 90_000);
    const search = await sync(seeker);
    expect(search.room.phase).toBe('search');
    expect(
      search.hiders.find((h) => h.playerId === body.playerId)!.strokes,
    ).toHaveLength(2);
    expect(JSON.stringify(search)).not.toContain('motion');
  },
);
