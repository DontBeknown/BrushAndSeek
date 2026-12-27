import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { completionCost } from '../src/admission/admission-coordinator';
import { afterEach, expect, it, vi } from 'vitest';
import { at, command, fixture, sync } from './match-fixture';

afterEach(() => vi.restoreAllMocks());

declare const FULL_WRITE_RUN: boolean;

it.each(
  [2, 6].flatMap((count) =>
    [60, 210, 360].map((seconds) => ({ count, seconds })),
  ),
)(
  '20: $count seats finish and clean up a $seconds second round within the reservation',
  async ({ count, seconds }) => {
    let coordinator = 0;
    await runInDurableObject(env.ADMISSION.getByName('global'), (_, state) => {
      const sql = state.storage.sql;
      const exec = sql.exec.bind(sql);
      vi.spyOn(sql, 'exec').mockImplementation((query, ...bindings) => {
        const cursor = exec(query, ...bindings);
        coordinator += cursor.rowsWritten;
        return cursor;
      });
    });
    const hidingMs = seconds === 210 ? 90000 : seconds * 500;
    const f = await fixture(count, true, {
      hidingMs,
      searchMs: seconds * 1000 - hidingMs,
    });
    const hiders = f.connections.filter((_, i) => !f.seekers.includes(i));
    const clock = vi.mocked(Date.now);
    let seq = 0;
    let alarms = 0;
    for (let ms = 0; ms < seconds * 1000; ms += 50) {
      const active = FULL_WRITE_RUN || ms % 30000 < 1000;
      clock.mockReturnValue(at + ms);
      if (ms && (active || ms % 5000 === 0 || ms % 30000 === 1000)) {
        await runDurableObjectAlarm(f.stub);
        alarms++;
      }
      if (!active) continue;
      if (ms === hidingMs) {
        for (const i of f.seekers) {
          const seeker = f.connections[i]!;
          await command(seeker, {
            type: 'seeker.view',
            matchId: f.matchId,
            id: 'view',
            data: { slot: 1 },
          });
          seeker.socket.send(
            JSON.stringify({
              type: 'seeker.guess',
              matchId: f.matchId,
              id: 'tap',
              data: { slot: 1, x: 0, y: 0 },
            }),
          );
          await seeker.next('guess.result', 'tap');
        }
      }
      seq++;
      for (const hider of hiders) {
        const update = {
          type: 'hider.update' as const,
          id: 'input-' + seq,
          matchId: f.matchId,
          data: {
            seq,
            move: [seq % 20 === 0 ? 0 : seq % 20 <= 10 ? 1 : -1, 0] as [
              number,
              number,
            ],
            strokes:
              seq === 1
                ? [
                    {
                      strokeId: 'dab',
                      begin: true,
                      end: true,
                      color: '#547A39',
                      size: 0.1,
                      opacity: 1,
                      points: [[0.5, 0.5]] as [number, number][],
                    },
                  ]
                : [],
          },
        };
        await command(hider, update);
        if (seq % 20 === 0) {
          hider.frames.length = 0;
          await command(hider, update);
        }
      }
      for (const c of f.connections) c.frames.length = 0;
    }
    for (const offset of [0, 151, 10150]) {
      clock.mockReturnValue(at + seconds * 1000 + offset);
      await runDurableObjectAlarm(f.stub);
      alarms++;
    }
    expect((await sync(f.first)).room.phase).toBe('complete');
    for (const c of f.connections) c.socket.close(1000);
    const writes = () =>
      runInDurableObject(f.stub, (room) =>
        room['store'].closureReleased() ? room['store'].written() : 0,
      );
    await expect.poll(writes).toBeGreaterThan(0);
    const room = await writes();
    await runInDurableObject(f.stub, (_, state) => {
      expect(
        state.storage.sql.exec('SELECT COUNT(*) AS n FROM input_pages').one().n,
      ).toBe(0);
    });
    expect(coordinator).toBeGreaterThan(0);
    if (FULL_WRITE_RUN)
      console.warn(
        JSON.stringify({ count, seconds, seq, alarms, room, coordinator }),
      );
    expect(room + coordinator).toBeLessThan(
      completionCost(count, hiders.length, seconds * 1000).writes,
    );
  },
  FULL_WRITE_RUN ? 900000 : 30000,
);

it.each([2, 6])(
  '19: measure SQLite rows for %i seats and a retry',
  async (count) => {
    const f = await fixture(count);
    const hiders = f.connections.filter((_, i) => !f.seekers.includes(i));
    const written = () =>
      runInDurableObject(f.stub, (room) => room['store'].written());
    const before = await written();
    const update = (seq: number) => ({
      type: 'hider.update' as const,
      matchId: f.matchId,
      id: 'update-' + seq,
      data: {
        seq,
        move: [1, 0] as [number, number],
        strokes: [
          {
            strokeId: 'dab-' + seq,
            begin: true,
            end: true,
            color: '#547A39',
            size: 0.1,
            opacity: 1,
            points: [[0.5, 0.5]] as [number, number][],
          },
        ],
      },
    });
    for (let seq = 1; seq <= 20; seq++) {
      vi.spyOn(Date, 'now').mockReturnValue(at + 1000 + (seq - 1) * 50);
      for (const hider of hiders) await command(hider, update(seq));
    }
    const after = await written();
    const first = hiders[0]!;
    const original = first.frames.find(
      (frame) => frame.type === 'action.ack' && frame.replyTo === 'update-20',
    );
    first.frames.length = 0;
    expect(await command(first, update(20))).toEqual(original);
    const retry = (await written()) - after;
    const active = after - before;
    expect(active).toBeGreaterThan(0);
    expect(active).toBeLessThanOrEqual(count === 2 ? 60 : 180);
    expect(retry).toBe(0);
  },
);
