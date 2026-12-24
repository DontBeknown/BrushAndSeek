import { afterEach, expect, it, vi } from 'vitest';
import { evictDurableObject, runDurableObjectAlarm } from 'cloudflare:test';
import { fixture, at, command, sync } from './match-fixture';
import { connect } from './guests';
afterEach(() => vi.restoreAllMocks());
for (const count of [2, 6])
  for (const offset of [60000, 90000])
    for (const delta of [-1, 0, 1])
      it(
        '12/I04: ' +
          count +
          ' seats cue at ' +
          offset +
          ' with arrival offset ' +
          delta,
        async () => {
          const f = await fixture(count),
            ownerIndex = f.guests.findIndex((_, i) => !f.seekers.includes(i)),
            owner = f.connections[ownerIndex]!,
            id = f.guests[ownerIndex]!.seat.playerId,
            seeker = f.connections[f.seekers[0]!]!;
          const initial = (await sync(owner)).hiders.find(
            (h) => h.playerId === id,
          )!;
          vi.spyOn(Date, 'now').mockReturnValue(at + 1000);
          if (initial.slot !== 1)
            await command(owner, {
              type: 'hider.switch',
              id: 'source',
              matchId: f.matchId,
              data: { slot: 1 },
            });
          vi.spyOn(Date, 'now').mockReturnValue(at + 90000);
          await command(seeker, {
            type: 'seeker.view',
            id: 'view1',
            matchId: f.matchId,
            data: { slot: 1 },
          });
          if (count === 6)
            await command(f.connections[f.seekers[1]!]!, {
              type: 'seeker.view',
              id: 'view2',
              matchId: f.matchId,
              data: { slot: 2 },
            });
          const before = (await sync(owner)).hiders,
            sourceCount = before.filter((h) => h.slot === 1).length,
            targetCount = before.filter((h) => h.slot === 2).length,
            time = at + 90000 + offset;
          vi.spyOn(Date, 'now').mockReturnValue(time - 2000 + delta);
          await command(owner, {
            type: 'hider.switch',
            id: 'pursuit',
            matchId: f.matchId,
            data: { slot: 2 },
          });
          vi.spyOn(Date, 'now').mockReturnValue(time - 500);
          owner.socket.close();
          await sync(seeker);
          vi.spyOn(Date, 'now').mockReturnValue(time);
          await runDurableObjectAlarm(f.stub);
          // A same-time view change follows cue sampling and cannot redirect that cue.
          await command(seeker, {
            type: 'seeker.view',
            id: 'same-time',
            matchId: f.matchId,
            data: { slot: 2 },
          });
          const cues = seeker.frames.filter(
            (frame) => frame.type === 'sound.cue' && frame.serverAt === time,
          );
          const expected = sourceCount - (delta <= 0 ? 1 : 0);
          expect(cues.length).toBe(expected ? 1 : 0);
          if (expected) {
            const data = cues[0]!.data as { slot: number; sources: unknown[] };
            expect(data.slot).toBe(1);
            expect(data.sources.length).toBe(expected);
          }
          if (count === 6) {
            const frames = f.connections[f.seekers[1]!]!.frames.filter(
                (frame) =>
                  frame.type === 'sound.cue' && frame.serverAt === time,
              ),
              expected = targetCount + (delta <= 0 ? 1 : 0);
            expect(frames.length).toBe(expected ? 1 : 0);
            if (expected)
              expect(
                (frames[0]!.data as { sources: unknown[] }).sources.length,
              ).toBe(expected);
          }
          for (const i of f.connections.keys())
            if (!f.seekers.includes(i))
              expect(
                f.connections[i]!.frames.some(
                  (frame) => frame.type === 'sound.cue',
                ),
              ).toBe(false);
          vi.spyOn(Date, 'now').mockReturnValue(time + 1);
          await sync(seeker);
          expect(
            seeker.frames.filter(
              (frame) => frame.type === 'sound.cue' && frame.serverAt === time,
            ).length,
          ).toBe(expected ? 1 : 0);
          for (const c of f.connections) c.socket.close();
        },
      );
it('12/I04: returning ready Seekers and an evicted room never replay a committed cue', async () => {
  const f = await fixture(),
    ownerIndex = f.guests.findIndex((_, i) => !f.seekers.includes(i)),
    owner = f.connections[ownerIndex]!,
    seeker = f.connections[f.seekers[0]!]!,
    index = f.seekers[0]!;
  vi.spyOn(Date, 'now').mockReturnValue(at + 1000);
  const h = (await sync(owner)).hiders[0]!;
  if (h.slot !== 1)
    await command(owner, {
      type: 'hider.switch',
      id: 'source',
      matchId: f.matchId,
      data: { slot: 1 },
    });
  vi.spyOn(Date, 'now').mockReturnValue(at + 150000);
  await runDurableObjectAlarm(f.stub);
  expect(
    seeker.frames.filter((frame) => frame.type === 'sound.cue').length,
  ).toBe(1);
  await evictDurableObject(f.stub);
  vi.spyOn(Date, 'now').mockReturnValue(at + 150100);
  const replacement = await connect(f.guests[index]!);
  await command(replacement, {
    type: 'pictures.ready',
    id: 'return',
    matchId: f.matchId,
    data: {},
  });
  await sync(replacement);
  expect(replacement.frames.some((frame) => frame.type === 'sound.cue')).toBe(
    false,
  );
  for (const c of [...f.connections, replacement]) c.socket.close();
});
