export const cueLeadMs = 500;
export const cueTailMs = 4500;
import type { ClientState } from '../client/game-client';

export function horrorTiming(
  { connection, room, view }: ClientState,
  now: number,
) {
  if (
    connection !== 'connected' ||
    room?.phase !== 'search' ||
    !room.matchId ||
    view?.room.phase !== 'search' ||
    view.room.matchId !== room.matchId ||
    view.searchStartedAt == null ||
    view.deadlineAt == null ||
    now < view.searchStartedAt ||
    now >= view.deadlineAt
  )
    return null;
  const role = view.assignments.find((a) => a.playerId === room.selfId)?.role;
  if (
    !role ||
    (role === 'seeker'
      ? !view.readyIds.includes(room.selfId)
      : view.caughtIds.includes(room.selfId))
  )
    return null;
  const duration = room.timers?.searchMs ?? 120000;
  const elapsed = now - view.searchStartedAt;
  // Allow a HUD tick before each cue and 1 s delivery plus 3.261 s playback.
  const duck = [duration / 2, duration * 0.75].some(
    (at) => elapsed >= at - cueLeadMs && elapsed < at + cueTailMs,
  );
  const left = view.deadlineAt - now;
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
