import { PRESETS } from '@brush-and-seek/protocol';
import type { View } from '@brush-and-seek/protocol';

export function searchView(count: 2 | 6): View {
  const seekerSlots = count === 2 ? 1 : 2;
  const ids = Array.from({ length: count }, (_, i) => `p${i + 1}`);
  return {
    room: {
      roomId: 'TESTROOM',
      selfId: 'p1',
      hostPlayerId: 'p1',
      players: ids.map((playerId, i) => ({
        playerId,
        displayName: ['Nok', 'Mali', 'Kai', 'Dao', 'Pim', 'Lek'][i]!,
        connected: true,
      })),
      seekerSlots,
      hiderSlots: count - seekerSlots,
      phase: 'search',
      matchId: 'visual',
      revision: 1,
    },
    assignments: ids.map((playerId, i) => ({
      playerId,
      role: i < seekerSlots ? 'seeker' : 'hider',
    })),
    pickerId: 'p1',
    pictures: PRESETS.map((p, i) => ({ ...p, slot: i + 1, kind: 'preset' })),
    filledSlots: [1, 2, 3, 4],
    deadlineAt: Date.now() + 120000,
    searchStartedAt: Date.now(),
    uvMapVersion: 'v1',
    graceUntil: null,
    readyIds: ids.slice(0, seekerSlots),
    caughtIds: [],
    hiders: ids.slice(seekerSlots).map((playerId, i) => ({
      playerId,
      slot: i + 1,
      x: 0.5,
      y: 0.6,
      z: i,
      pose: 'standing',
      facing: 'right',
      spinAngle: 0,
      strokes: [],
      pendingSwitch: null,
    })),
    self: { nextSeq: null, viewedSlot: 1, cooldownUntil: null },
    winner: null,
  };
}
