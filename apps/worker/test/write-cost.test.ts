import { runInDurableObject } from 'cloudflare:test';
import { afterEach, expect, it, vi } from 'vitest';
import { at, command, fixture } from './match-fixture';

afterEach(() => vi.restoreAllMocks());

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
    expect(active).toBeLessThanOrEqual(count === 2 ? 100 : 340);
    expect(retry).toBe(0);
  },
);
