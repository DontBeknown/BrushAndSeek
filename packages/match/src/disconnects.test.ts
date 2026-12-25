import { expect, it } from 'vitest';
import { Lobby } from './lobby';
import { presets } from './selection-fixtures';

function fixture(count = 2) {
  const lobby = new Lobby('ROOM', undefined, () => 0.5, presets);
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, count);
  for (const id of ids) {
    lobby.join({ playerId: id, displayName: id }, 1000);
    lobby.connect(id, 1000);
  }
  if (count === 6) lobby.configure('a', 2, 4, 1000);
  lobby.start('a', lobby.checkpoint().revision, 'returns', 1000);
  const seekers = lobby
    .matchViewFor('a')
    .assignments.filter((p) => p.role === 'seeker')
    .map((p) => p.playerId);
  const picker = seekers[0]!;
  if (count === 6) lobby.appoint('a', picker, 2000);
  for (const [i, preset] of presets.entries())
    lobby.setPreset(picker, i + 1, preset.id, 2000);
  lobby.confirm(picker, 3000);
  for (const id of seekers) lobby.ready(id, 4000);
  lobby.advanceTo(93000);
  return { lobby, seekers };
}

it.each([2, 6])(
  '13: %i seats start grace only on the last ready loss and preserve it through unready returns',
  (count) => {
    const { lobby, seekers } = fixture(count);
    for (const id of seekers) lobby.disconnect(id, 100000);
    expect(lobby.matchViewFor('a')).toMatchObject({
      graceUntil: 130000,
      deadlineAt: 213000,
      readyIds: [],
    });
    lobby.connect(seekers[0]!, 110000);
    expect(lobby.matchViewFor(seekers[0]!).hiders).toEqual([]);
    expect(lobby.matchViewFor('a').graceUntil).toBe(130000);
    lobby.ready(seekers[0]!, 129999);
    expect(lobby.matchViewFor('a').graceUntil).toBeNull();
    lobby.disconnect(seekers[0]!, 130000);
    expect(lobby.matchViewFor('a').graceUntil).toBe(160000);
    const restored = Lobby.restore(
      lobby.checkpoint(),
      () => {
        throw Error('No redraw');
      },
      presets,
    );
    restored.advanceTo(160000);
    expect(restored.matchViewFor('a')).toMatchObject({
      winner: 'hiders',
      deadlineAt: 170000,
    });
    expect(
      restored.checkpoint().players.every((p) => p.completedMatches === 1),
    ).toBe(true);
    expect(Lobby.restore(restored.checkpoint(), () => 0.5, presets).phase).toBe(
      'reveal',
    );
  },
);

it.each([-1, 0, 1])(
  '13: fresh readiness at grace expiry offset %i cannot revive a finished Search',
  (offset) => {
    const { lobby, seekers } = fixture();
    lobby.disconnect(seekers[0]!, 100000);
    lobby.connect(seekers[0]!, 110000);
    if (offset < 0) lobby.ready(seekers[0]!, 130000 + offset);
    else
      expect(() => lobby.ready(seekers[0]!, 130000 + offset)).toThrow(
        'WRONG_PHASE',
      );
    expect(lobby.phase).toBe(offset < 0 ? 'search' : 'reveal');
  },
);

it('13: replacement clears readiness, but another ready Seeker prevents grace', () => {
  const { lobby, seekers } = fixture(6);
  lobby.connect(seekers[0]!, 100000);
  expect(lobby.matchViewFor('a').graceUntil).toBeNull();
  lobby.connect(seekers[1]!, 101000);
  expect(lobby.matchViewFor('a').graceUntil).toBe(131000);
});

it('13: grace tied with Search expiry preserves inclusive settlement and original Reveal', () => {
  const { lobby, seekers } = fixture();
  lobby.disconnect(seekers[0]!, 183000);
  lobby.advanceTo(213000);
  expect(lobby.phase).toBe('settling');
  lobby.advanceTo(213150);
  expect(lobby.phase).toBe('settling');
  lobby.advanceTo(213151);
  expect(lobby.matchViewFor('a')).toMatchObject({
    winner: 'hiders',
    deadlineAt: 223150,
  });
});

it('13: restored grace cannot forge an early outcome or survive an active ready Seeker', () => {
  const { lobby, seekers } = fixture();
  const active = lobby.checkpoint();
  expect(() =>
    Lobby.restore(
      { ...active, match: { ...active.match, seekerUntil: 130000 } },
      () => 0.5,
      presets,
    ),
  ).toThrow('Invalid Seeker grace');
  lobby.disconnect(seekers[0]!, 100000);
  lobby.advanceTo(130000);
  const finished = lobby.checkpoint();
  for (const seekerUntil of [null, 129999, 1, 300000])
    expect(() =>
      Lobby.restore(
        { ...finished, match: { ...finished.match, seekerUntil } },
        () => 0.5,
        presets,
      ),
    ).toThrow();
});

it('13: an empty match keeps its own deadlines and starts Lobby recovery only on abandonment', () => {
  const lobby = new Lobby('ROOM', undefined, () => 0.5, presets);
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) {
    lobby.join({ playerId: id, displayName: id }, 1000);
    lobby.connect(id, 1000);
  }
  lobby.configure('a', 2, 4, 1000);
  lobby.start('a', lobby.checkpoint().revision, 'empty-returns', 1000);
  for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) lobby.disconnect(id, 2000);
  expect(lobby.checkpoint().emptyUntil).toBeNull();
  lobby.advanceTo(46000);
  expect(lobby.phase).toBe('lobby');
  expect(lobby.checkpoint().emptyUntil).toBe(346000);
  expect(lobby.checkpoint().players.every((p) => !p.completedMatches)).toBe(
    true,
  );
});

it('13: an offline Hider stops continuous input but completes an accepted switch on its original clock', () => {
  const { lobby, seekers } = fixture();
  const hider = lobby.matchViewFor(seekers[0]!).hiders[0]!;
  lobby.updateHider(
    hider.playerId,
    { seq: 1, move: [1, 0], strokes: [] },
    94000,
  );
  lobby.disconnect(hider.playerId, 94050);
  const stopped = lobby.matchViewFor(seekers[0]!).hiders[0]!;
  expect(stopped.x).toBeGreaterThan(hider.x);
  lobby.advanceTo(95000);
  expect(lobby.matchViewFor(seekers[0]!).hiders[0]!.x).toBe(stopped.x);
  lobby.connect(hider.playerId, 95100);
  expect(lobby.matchViewFor(hider.playerId).self.nextSeq).toBe(2);
  const toSlot = hider.slot === 4 ? 1 : hider.slot + 1;
  lobby.switchPicture(hider.playerId, toSlot, 95200);
  lobby.disconnect(hider.playerId, 95201);
  lobby.advanceTo(97199);
  expect(lobby.matchViewFor(seekers[0]!).hiders[0]!.slot).toBe(hider.slot);
  lobby.advanceTo(97200);
  expect(lobby.matchViewFor(seekers[0]!).hiders[0]!.slot).toBe(toSlot);
  expect(() =>
    lobby.updateHider(
      hider.playerId,
      { seq: 2, move: [1, 0], strokes: [] },
      97201,
    ),
  ).toThrow('FORBIDDEN');
});
