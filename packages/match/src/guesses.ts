import { silhouetteDistance } from '@brush-and-seek/geometry';
import type { Hider } from './hiding-placement';
export type Guess = {
  slot: number;
  x: number;
  y: number;
  touch?: { displayShortCssPx: number } | undefined;
};
export type GuessTiming = { tapAt: number; sceneAt: number };
export type GuessResult = {
  outcome: 'find' | 'miss';
  caughtId: string | null;
  cooldownUntil: number | null;
};

export function findHit(
  hiders: readonly Hider[],
  guess: Guess,
  width: number,
  height: number,
): Hider | null {
  const targets = hiders
    .filter((h) => h.slot === guess.slot)
    .sort((a, b) => b.z - a.z);
  for (const hider of targets)
    if (silhouetteDistance(hider, guess, width, height) === 0) return hider;
  if (!guess.touch) return null;
  const short = Math.min(width, height);
  const tolerance = Math.min(
    (4 * short) / guess.touch.displayShortCssPx,
    0.1 * 0.15 * short,
  );
  let nearest: Hider | null = null,
    distance = Infinity;
  for (const hider of targets) {
    const d = silhouetteDistance(hider, guess, width, height, tolerance);
    // Equivalent transformed cell edges may differ by floating-point roundoff.
    if (d < distance - 1e-9) {
      nearest = hider;
      distance = d;
    }
  }
  return nearest;
}
