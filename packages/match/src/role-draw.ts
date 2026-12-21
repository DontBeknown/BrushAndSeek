export type RolePlayer = {
  playerId: string;
  completedMatches: number;
  matchesAsSeeker: number;
};
export type Assignment = { playerId: string; role: 'hider' | 'seeker' };
import { RuleError } from './rule-error';

export function randomUnit(random: () => number): number {
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1)
    throw new RuleError('INVALID_INPUT');
  return value;
}
export function drawRoles(
  players: readonly RolePlayer[],
  seekerSlots: number,
  hiderSlots: number,
  random: () => number,
): Assignment[] {
  if (
    !Number.isInteger(seekerSlots) ||
    seekerSlots < 1 ||
    seekerSlots > 2 ||
    !Number.isInteger(hiderSlots) ||
    hiderSlots < 1 ||
    hiderSlots > 4 ||
    players.length !== seekerSlots + hiderSlots
  )
    throw new RuleError('ROSTER_NOT_READY');
  const pool = players.map((player) => {
    if (
      !Number.isInteger(player.completedMatches) ||
      player.completedMatches < 0 ||
      !Number.isInteger(player.matchesAsSeeker) ||
      player.matchesAsSeeker < 0 ||
      player.matchesAsSeeker > player.completedMatches
    )
      throw new RuleError('INVALID_INPUT');
    const share = player.completedMatches
      ? player.matchesAsSeeker / player.completedMatches
      : seekerSlots / players.length;
    return { playerId: player.playerId, weight: 1 + 2 * share };
  });
  const hiders = new Set<string>();
  for (let index = 0; index < hiderSlots; index++) {
    const threshold =
      randomUnit(random) *
      pool.reduce((total, player) => total + player.weight, 0);
    let cumulative = 0;
    const selected = pool.findIndex((player) => {
      cumulative += player.weight;
      return cumulative > threshold;
    });
    const player = pool.splice(
      selected >= 0 ? selected : pool.length - 1,
      1,
    )[0];
    if (!player) throw new RuleError('INVALID_INPUT');
    hiders.add(player.playerId);
  }
  return players.map(({ playerId }) => ({
    playerId,
    role: hiders.has(playerId) ? 'hider' : 'seeker',
  }));
}
