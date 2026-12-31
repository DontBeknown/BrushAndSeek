export const cueLeadMs = 500;
export const cueTailMs = 4500;
import type { ClientState } from '../client/game-client';

export function searchInhaleAt(duration: number) {
  return duration / 2 + 4750;
}

export function horrorTiming(
  { connection, room, view }: ClientState,
  now: number,
  mode: 'live' | 'scenery' = 'live',
) {
  const phase = room?.phase;
  if (
    connection !== 'connected' ||
    (phase !== 'search' && !(mode === 'scenery' && phase === 'settling')) ||
    !room?.matchId ||
    view?.room.phase !== phase ||
    view.room.matchId !== room.matchId ||
    view.searchStartedAt == null ||
    view.deadlineAt == null ||
    now < view.searchStartedAt
  )
    return null;
  const duration = room.timers?.searchMs ?? 120000;
  const deadlineAt =
    phase === 'settling' ? view.searchStartedAt + duration : view.deadlineAt;
  if (now >= deadlineAt || phase === 'settling') {
    if (mode === 'live') return null;
    now = deadlineAt - 1;
  }
  const role = view.assignments.find((a) => a.playerId === room.selfId)?.role;
  if (
    !role ||
    (role === 'seeker'
      ? !view.readyIds.includes(room.selfId)
      : view.caughtIds.includes(room.selfId))
  )
    return null;
  const elapsed = now - view.searchStartedAt;
  // Allow a HUD tick before each cue and 1 s delivery plus 3.261 s playback.
  const duck = [duration / 2, duration * 0.75].some(
    (at) => elapsed >= at - cueLeadMs && elapsed < at + cueTailMs,
  );
  const left = deadlineAt - now;
  // The Hider's first heartbeat follows the first cue, after the quiet Gallery.
  const pulseMs = Math.max(0, elapsed - duration / 2);
  const progress = pulseMs / (duration / 2);
  const step = duration / 120;
  const finalBeat = Math.max(0, 6 - Math.ceil(left / step));
  const act = finalBeat
    ? 'final'
    : left <= duration / 8
      ? 'feeding'
      : left <= duration / 4
        ? 'hunt'
        : left <= duration / 2
          ? 'listening'
          : 'gallery';
  return {
    matchId: room.matchId,
    elapsed,
    duration,
    duck,
    act,
    finalBeat,
    nextBeatMs: left - (5 - finalBeat) * step,
    role,
    bpm: 65 + 90 * progress,
    // Integrate the linear tempo ramp so a reconnect lands on the same beat.
    beat: Math.floor((pulseMs * (65 + 45 * progress)) / 60000),
  };
}

export type HorrorTiming = ReturnType<typeof horrorTiming>;
