import type { Preset } from './selection-match';
export const presets: Preset[] = ['meadow', 'harbor', 'shrine', 'maples'].map(
  (id) => ({
    id,
    name: id,
    url: `/presets/v1/${id}.svg`,
    width: 960,
    height: 600,
  }),
);
export const players = ['a', 'b', 'c', 'd', 'e', 'f'].map((playerId) => ({
  playerId,
  completedMatches: 0,
  matchesAsSeeker: 0,
}));
