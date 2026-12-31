export const paperDurationMs = { breath: 2600, ridge: 5000, prints: 6500 };
export type PaperFrame = {
  kind: keyof typeof paperDurationMs;
  elapsedMs: number;
};

const prints = [
  [38, 26, -28, 0.81],
  [52, 62, -16, 0.88],
  [37, 101, -32, 0.95],
  [52, 143, -20, 1.04],
] as const;

const paper = `<defs>
  <linearGradient id="paper-margin-wash"><stop stop-color="#ebdbb6" stop-opacity=".83"/><stop offset=".44" stop-color="#e7d4ac" stop-opacity=".7"/><stop offset="1" stop-color="#ebdbb6" stop-opacity="0"/></linearGradient>
  <linearGradient id="paper-margin-ends" x2="0" y2="1"><stop stop-color="#000"/><stop offset=".25" stop-color="#fff"/><stop offset=".78" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
  <mask id="paper-margin-mask"><path d="M0 0H176V176H0Z" fill="url(#paper-margin-ends)"/></mask>
  <pattern id="paper-margin-fibers" width="19" height="17" patternUnits="userSpaceOnUse"><path d="m0 1 3 1m4 2 6-1m1 8 3-2m-10 3 3-1m-6 4 2-2" stroke="#735943" opacity=".17" fill="none"/><path d="m5 5 3 1m7-3 3 1m-17 6 3-1m8 6 4-2" stroke="#fff5d5" opacity=".6" fill="none"/></pattern>
  <linearGradient id="paper-margin-light" x2=".8" y2="1"><stop stop-color="#fff3cb" stop-opacity="0"/><stop offset=".57" stop-color="#fff0bc"/><stop offset="1" stop-color="#f9e0a4" stop-opacity="0"/></linearGradient>
  <linearGradient id="paper-margin-shadow" x2=".8" y2="1"><stop stop-color="#65586a" stop-opacity=".76"/><stop offset=".83" stop-color="#65586a" stop-opacity="0"/></linearGradient>
  <g id="paper-print-lines" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round">
    ${Array.from({ length: 6 }, (_, i) => {
      const x = 2 + i * 1.68;
      const y = 3 + i * 2.35;
      return `<path d="M${-x} ${y * 0.43}C${-x * 1.65} ${-y * 0.37} ${-x * 0.65} ${-y * 1.22} ${x * 0.22} ${-y}S${x * 1.34} ${y * 0.32} ${x * 0.6} ${y * 0.78}Q${x * 0.16} ${y * 1.13} ${-x * 0.38} ${y * 0.83}"/>`;
    }).join('')}
    <path d="M-1 3Q-3-1 0-2Q2-2 1 2"/>
  </g>
</defs>
<g mask="url(#paper-margin-mask)">
  <path d="M0 0H176V176H0Z" fill="url(#paper-margin-wash)"/>
  <path d="M0 0H176V176H0Z" fill="url(#paper-margin-fibers)"/>
  <path d="M0 0V176" stroke="#fff0cc" stroke-width="2"/>
</g>`;

const relief = `<g class="paper-relief">
  <path class="paper-light" fill="url(#paper-margin-light)"/>
  <path class="paper-shade" fill="url(#paper-margin-shadow)"/>
  <path class="paper-grain" fill="none" stroke="#fff2ce" stroke-opacity=".72" stroke-width=".85" vector-effect="non-scaling-stroke"/>
</g>`;

const pigment = prints
  .map(
    () => `<g class="paper-print">
  <path class="paper-wet" d="M-9 11C-17 5-12-10-5-14Q8-21 13-7Q16 3 8 12Q3 19-9 11Z" fill="#557a43"/>
  <use href="#paper-print-lines"/>
  <path class="paper-sheen" d="M-8 1Q-7-10 0-12M3 10L5 8" fill="none" stroke="#d2dfab" stroke-width="1.4" stroke-linecap="round"/>
</g>`,
  )
  .join('');

function ease(t: number) {
  t = Math.min(1, Math.max(0, t));
  return t * t * (3 - 2 * t);
}

export function drawPaper(host: HTMLElement, { kind, elapsedMs }: PaperFrame) {
  if (host.dataset.detail !== kind) {
    host.dataset.detail = kind;
    host.innerHTML = `<svg viewBox="0 0 176 176">${paper}${kind === 'prints' ? pigment : relief}</svg>`;
  }
  if (kind === 'prints') {
    host.querySelectorAll('.paper-print').forEach((mark, i) => {
      const age = elapsedMs - i * 1100;
      const dry = ease(age / 3200);
      const [x, y, angle, size] = prints[i]!;
      const spread = size * (1 + 0.16 * ease(age / 640));
      mark.setAttribute(
        'transform',
        `translate(${x} ${y}) rotate(${angle}) scale(${spread})`,
      );
      mark.setAttribute(
        'opacity',
        String(age < 0 ? 0 : 0.5 + 0.44 * (1 - dry)),
      );
      mark.setAttribute('color', age >= 3200 ? '#576441' : '#254e33');
      mark
        .querySelector('.paper-wet')!
        .setAttribute('opacity', String(0.43 * (1 - dry)));
      mark
        .querySelector('.paper-sheen')!
        .setAttribute('opacity', String(0.85 * (1 - dry)));
    });
    return;
  }

  const breath = kind === 'breath';
  const rise = breath
    ? ease(elapsedMs / 850) * (1 - ease((elapsedMs - 850) / 1750))
    : ease(elapsedMs / 1050) * (1 - ease((elapsedMs - 4050) / 950));
  const travel = breath ? 0 : ease((elapsedMs - 750) / 3300);
  const pinch = breath ? 0 : ease((elapsedMs - 1050) / 2650);
  const x = breath ? 58 : 111 * (1 - travel);
  const y = breath ? 87 : 67 + 36 * travel;
  const width = breath ? 83 : 62 + 24 * pinch;
  const height = breath ? 40 + 15 * rise : 62 - 23 * pinch;
  const crest = `Q${-0.42 + 0.42 * pinch} ${-0.65 + 0.48 * pinch} 0 ${-0.45 * (1 - pinch)}Q.58 ${-0.51 - 0.21 * pinch} 1 -.08`;
  const raised = host.querySelector('.paper-relief')!;
  raised.setAttribute(
    'transform',
    `translate(${x} ${y}) scale(${width} ${height})`,
  );
  raised.setAttribute('opacity', String(rise * (breath ? 0.76 : 0.94)));
  raised
    .querySelector('.paper-light')!
    .setAttribute('d', `M-1 .32${crest}Q.5 -1.09 -.08 -.83Q-.73 -.61 -1 .32Z`);
  raised
    .querySelector('.paper-shade')!
    .setAttribute('d', `M-1 .32${crest}Q.68 .61 .3 .72Q-.48 .69 -1 .32Z`);
  raised
    .querySelector('.paper-grain')!
    .setAttribute(
      'd',
      [-0.56, -0.32, -0.12, 0.15, 0.4]
        .map(
          (offset) =>
            `M-.98 ${offset + 0.25}Q-.28 ${offset * (1 - pinch) - 0.36 * (1 - pinch)} 0 ${offset * (1 - pinch)}T.9 ${offset - 0.3}`,
        )
        .join(''),
    );
}
