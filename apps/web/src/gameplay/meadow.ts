export const flowerTurnMs = 3600;
export const grassTrailMs = 6200;

export type MeadowFrame = {
  kind: 'flowers' | 'grass';
  elapsedMs: number;
  windMs: number;
};

const flowers = [
  [29, 46, 1280],
  [77, 58, 0],
  [124, 75, 2300],
] as const;
const patches = [
  [31, 109, 1],
  [72, 86, 0.88],
  [65, 65, 0.73],
  [106, 49, 0.58],
] as const;
const art = {
  flowers: `<defs>
    <path id="meadow-petal" d="M0 1C-14-5-12-23-5-24Q0-28 5-24C13-23 13-6 0 1Z"/>
    <linearGradient id="meadow-pink" x2="0" y2="1"><stop stop-color="#f5adac"/><stop offset="1" stop-color="#b65675"/></linearGradient>
  </defs>${flowers
    .map(
      ([x, y], i) => `<g transform="translate(${x} 130)">
    <g class="meadow-stem"><path d="M0 4Q19 ${y - 90} -1 ${y - 130}" stroke="#58743b" stroke-width="3" fill="none"/>
    <path d="M6-14Q15-40 27-34Q21-22 6-14M6-21Q-6-40-19-36Q-12-26 6-21" fill="#7e9544"/>
    <g transform="translate(-1 ${y - 130}) scale(${1 - i * 0.12})">
    <g class="meadow-bloom" fill="url(#meadow-pink)" stroke="#bf7486" stroke-width=".65">
    ${Array.from({ length: 8 }, (_, petal) => `<use href="#meadow-petal" transform="rotate(${45 * petal})"/>`).join('')}
    <circle class="meadow-pollen" r="7" fill="#e3ad4a" stroke="#bd8541"/>
    <path class="meadow-calyx" d="M-13 0Q-6-4-3-10L0-4L9-7L6 0Q3 7-5 6Z" fill="#64813b" stroke="none"/>
    </g></g></g></g>`,
    )
    .join('')}`,
  grass: `<defs>
    <radialGradient id="meadow-hollow"><stop stop-color="#35582f"/><stop offset=".57" stop-color="#526b32"/><stop offset="1" stop-color="#516c29" stop-opacity="0"/></radialGradient>
    <radialGradient id="meadow-grass"><stop stop-color="#9daf5b" stop-opacity=".88"/><stop offset="1" stop-color="#9daf5b" stop-opacity="0"/></radialGradient>
  </defs>
  <ellipse cx="77" cy="82" rx="77" ry="47" fill="url(#meadow-grass)"/>
  ${patches
    .map(
      (
        [x, y, size],
        i,
      ) => `<g class="meadow-patch" transform="translate(${x} ${y}) scale(${size}) rotate(${i % 2 ? -12 : 10})">
    <g class="meadow-hollow"><ellipse cy="-3" rx="32" ry="13" fill="url(#meadow-hollow)"/>
    <path d="M-21 1q14-1 27-6m-22 10q20-1 36-8m-18 8q13-2 22-7" fill="none" stroke="#bcc76e" stroke-width="1.4" stroke-linecap="round"/></g>
    <g class="meadow-blades" fill="none" stroke-width="1.9" stroke-linecap="round">
    ${Array.from({ length: 11 }, (_, blade) => {
      const x = blade * 4.5 - 22.5;
      const height = 9 + ((blade * 7) % 13);
      return `<path d="M${x} 0q1 ${-height / 2} ${5 + (blade % 5)} ${-height}" stroke="${['#657d36', '#b1bb63', '#d6d389'][blade % 3]}"/>`;
    }).join('')}</g></g>`,
    )
    .join('')}`,
};

function ease(t: number) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

export function drawMeadow(
  host: HTMLElement,
  { kind, elapsedMs, windMs }: MeadowFrame,
) {
  if (host.dataset.detail !== kind) {
    host.dataset.detail = kind;
    host.innerHTML = `<svg viewBox="0 0 160 136">${art[kind]}</svg>`;
  }
  if (kind === 'flowers') {
    host.querySelectorAll('.meadow-stem').forEach((stem, i) => {
      const turn = ease((elapsedMs - flowers[i]![2]) / 1300);
      const sway =
        3.5 * Math.sin((windMs * 2 * Math.PI) / (3000 + 560 * i) + i);
      stem.setAttribute('transform', `rotate(${sway})`);
      const bloom = stem.querySelector('.meadow-bloom')!;
      bloom.setAttribute(
        'transform',
        `rotate(${(1 - turn) * -28}) scale(${0.48 + 0.52 * turn} 1)`,
      );
      bloom
        .querySelector('.meadow-pollen')!
        .setAttribute('opacity', String(turn));
      bloom
        .querySelector('.meadow-calyx')!
        .setAttribute('opacity', String(1 - turn));
    });
  } else {
    host.querySelectorAll('.meadow-patch').forEach((patch, i) => {
      const pressed = ease((elapsedMs - i * 650) / 360);
      const lift =
        i === patches.length - 1
          ? 0
          : ease((elapsedMs - 3650 - i * 700) / 1150);
      const depth = pressed * (1 - lift);
      patch
        .querySelector('.meadow-hollow')!
        .setAttribute('opacity', String(0.8 * depth));
      patch
        .querySelector('.meadow-blades')!
        .setAttribute(
          'transform',
          `skewX(${54 * depth}) scale(1 ${1 - 0.8 * depth})`,
        );
    });
  }
}
