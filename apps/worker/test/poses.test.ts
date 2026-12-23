import { afterEach, expect, it, vi } from 'vitest';
import { evictDurableObject, runDurableObjectAlarm } from 'cloudflare:test';
import { at, fixture, command, sync } from './match-fixture';
import { connect } from './guests';
afterEach(() => vi.restoreAllMocks());
it.each([2, 6])(
  'U04/I04: %i seats persist pending Poses, preserve privacy and complete on the original alarm',
  async (count) => {
    const f = await fixture(count);
    const index = f.guests.findIndex((_, i) => !f.seekers.includes(i));
    const owner = f.connections[index]!,
      seeker = f.connections[f.seekers[0]!]!;
    const body = (await sync(owner)).hiders.find(
      (h) => h.playerId === f.guests[index]!.seat.playerId,
    )!;
    const target = body.pose === 'crouching' ? 'sitting' : 'crouching';
    const action = {
      type: 'hider.pose' as const,
      id: 'pose',
      matchId: f.matchId,
      data: {
        pose: target as 'crouching' | 'sitting',
        expectedPoseRevision: 0,
      },
    };
    vi.spyOn(Date, 'now').mockReturnValue(at + 1000);
    await command(owner, {
      type: 'hider.update',
      id: 'center',
      matchId: f.matchId,
      data: { seq: 1, move: [0, 0], dragTarget: [0.5, 0.5], strokes: [] },
    });
    vi.spyOn(Date, 'now').mockReturnValue(at + 6000);
    await command(owner, action);
    expect(
      (await sync(owner)).hiders.find((h) => h.playerId === body.playerId)!
        .pose,
    ).toBe(target);
    expect((await sync(seeker)).hiders).toEqual([]);
    for (const frame of seeker.frames)
      expect(JSON.stringify(frame)).not.toContain('pendingPose');
    vi.spyOn(Date, 'now').mockReturnValue(at + 90000);
    await sync(owner);
    await command(owner, {
      ...action,
      id: 'delayed',
      data: { pose: body.pose, expectedPoseRevision: 1 },
    });
    const pending = (await sync(owner)).hiders.find(
      (h) => h.playerId === body.playerId,
    )!;
    expect(pending).toMatchObject({
      pose: target,
      pendingPose: { toPose: body.pose, completesAt: at + 92000 },
    });
    vi.spyOn(Date, 'now').mockReturnValue(at + 90050);
    await command(owner, {
      type: 'hider.update',
      id: 'paint-while-locked',
      matchId: f.matchId,
      data: {
        seq: 2,
        poseRevision: 1,
        move: [1, 0],
        strokes: [
          {
            strokeId: 'wrist',
            begin: true,
            end: false,
            color: '#547A39',
            size: 0.1,
            opacity: 0.5,
            points: [[0.5, 0.5]],
          },
        ],
      },
    });
    const waiting = (await sync(seeker)).hiders.find(
      (h) => h.playerId === body.playerId,
    )!;
    expect(waiting.pose).toBe(target);
    expect(waiting.strokes[0]!.drawingPose).toBe(target);
    expect(
      await command(
        owner,
        {
          ...action,
          id: 'second',
          data: { pose: body.pose, expectedPoseRevision: 1 },
        },
        'error',
      ),
    ).toMatchObject({ data: { code: 'TRANSITION_PENDING' } });
    await evictDurableObject(f.stub);
    vi.spyOn(Date, 'now').mockReturnValue(at + 91000);
    const replacement = await connect(f.guests[index]!);
    expect(
      (await sync(replacement)).hiders.find(
        (h) => h.playerId === body.playerId,
      )!.pendingPose?.completesAt,
    ).toBe(at + 92000);
    vi.spyOn(Date, 'now').mockReturnValue(at + 92000);
    await runDurableObjectAlarm(f.stub);
    expect(
      (await sync(replacement)).hiders.find(
        (h) => h.playerId === body.playerId,
      ),
    ).toMatchObject({ pose: body.pose, poseRevision: 2, pendingPose: null });
    const completed = (await sync(replacement)).hiders.find(
      (h) => h.playerId === body.playerId,
    )!;
    expect(completed.x).toBe(pending.x);
    expect(completed.strokes.at(-1)).toMatchObject({
      drawingPose: target,
      end: true,
      points: [],
    });
    // Same action ID cannot reapply a completed transition or reset its clock.
    await command(replacement, {
      ...action,
      id: 'delayed',
      data: { pose: body.pose, expectedPoseRevision: 1 },
    });
    expect(
      (await sync(replacement)).hiders.find(
        (h) => h.playerId === body.playerId,
      )!.poseRevision,
    ).toBe(2);
  },
);
