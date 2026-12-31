import type { HorrorTiming } from './horror-timing';

export type FamilyFrame = {
  cover: number | null;
  missing: boolean;
  curl: number | null;
};

const sheet = 'M7 11L169 5L175 131L8 138Z';
const drawing = `<svg viewBox="0 0 183 145">
  <defs>
    <linearGradient id="family-paper" x2=".7" y2="1"><stop stop-color="#fff3d5"/><stop offset="1" stop-color="#edd4a2"/></linearGradient>
    <linearGradient id="family-fold" x2=".65" y2="1"><stop stop-color="#e9d5ac"/><stop offset=".55" stop-color="#fff4d6"/><stop offset="1" stop-color="#ac8e67"/></linearGradient>
    <path id="family-sheet" d="${sheet}"/>
    <clipPath id="family-lower"><use href="#family-sheet"/></clipPath>
    <clipPath id="family-upper"><path class="family-edge" d="${sheet}"/></clipPath>
    <g id="family-child" stroke="#625344" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
      <circle cy="-10" r="6" fill="none"/>
      <path d="M-2 19l-3 6m7-6 3 6M0 0Q-6 3-14-2M1 0Q9 2 14-3" fill="none"/>
      <path d="M0-4L-8 18Q0 20 8 18Z" fill="#e6b746"/>
    </g>
  </defs>
  <use href="#family-sheet" fill="#3e5837" opacity=".45" transform="translate(3 5)"/>
  <g clip-path="url(#family-lower)">
    <use href="#family-sheet" fill="#dfc698"/>
    <use class="family-under" href="#family-child" transform="translate(155 107)"/>
    <path class="family-shadow" fill="#79664e"/>
  </g>
  <g clip-path="url(#family-upper)">
    <use href="#family-sheet" fill="url(#family-paper)"/>
    <path d="M13 16L163 10M13 132l142-6" stroke="#fff8e7" opacity=".8" fill="none"/>
    <g class="family-marks" fill="none" stroke="#6b5948" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 60l1 31 39-1-2-31M26 91V78q4-10 9 0v12m9-20h8v9h-8zm4 0v9m-4-5h8"/>
      <path d="M14 61l25-25 24 23Z" fill="#cb7d62"/>
      <circle cx="80" cy="47" r="9"/><path d="M80 56v25l-8 20m8-20 8 20M79 60L68 74m13-13 16 8"/>
      <circle cx="141" cy="44" r="10"/><path d="M141 54v24l-8 20m8-20 9 20m-8-40 11 11m-13-10-15 9"/>
      <path d="M25 125l-2-17m0 10-7-4m8 7 7-6m8 9 5-14m-1 9 8-3m-9 6-6-4m52 6 4-16m-2 9-7-4m9 5 6-5" stroke="#8e9d59"/>
      <path d="M18 107q6-8 11-1-6 6-11 1m21 3q3-8 10-4-3 8-10 4m49-3q4-7 10-3-3 7-10 3" fill="#d69a9c" stroke="none"/>
    </g>
    <use class="family-child" href="#family-child" transform="translate(111 71)"/>
  </g>
  <path class="family-fold" fill="url(#family-fold)" stroke="#fff1d2" stroke-width=".9"/>
  <g class="family-cover">
    <path d="M-29 23Q-38-2-23-25Q-9-40 31-31Q40-6 24 20Q2 37-29 23Z" fill="#56753e"/>
    <path d="M-29 23Q-4-1 31-31Q18-2-29 23M-5 2L-11-20M7-9l19 2M-15 10l-9-11" fill="none" stroke="#a0a955" stroke-width="1.5"/>
  </g>
</svg>`;

export function createFamily(host: HTMLElement) {
  let matchId: string | null = null;
  let seen: 'none' | 'intact' | 'gap' = 'none';
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) seen = 'none';
  });

  return (clock: HorrorTiming, frame: FamilyFrame | null, reduced: boolean) => {
    if (matchId !== clock?.matchId || !frame || reduced) seen = 'none';
    matchId = clock?.matchId ?? null;
    if (!frame) return false;
    if (host.dataset.detail !== 'family') {
      host.dataset.detail = 'family';
      host.innerHTML = drawing;
    }

    const box = host.querySelector('svg')!.getBoundingClientRect();
    const visible =
      box.width > 0 &&
      box.height > 0 &&
      box.left >= 0 &&
      box.top >= 0 &&
      box.right <= window.innerWidth &&
      box.bottom <= window.innerHeight;
    // Settlement hides the studio after the frozen Search frame has been shown.
    if (document.hidden || (!visible && clock?.finalBeat !== 5)) {
      seen = 'none';
    } else if (
      visible &&
      !reduced &&
      frame.cover === null &&
      frame.curl === null
    ) {
      if (!frame.missing && clock?.act === 'gallery') seen = 'intact';
      else if (frame.missing && seen === 'intact') seen = 'gap';
    }

    const progress = seen === 'gap' ? (frame.curl ?? 0) : 0;
    const cover = host.querySelector('.family-cover')!;
    cover.setAttribute(
      'visibility',
      frame.cover === null ? 'hidden' : 'visible',
    );
    cover.setAttribute(
      'transform',
      `translate(${111 + (frame.cover ?? 0)} 76)`,
    );
    host
      .querySelector('.family-child')!
      .setAttribute('visibility', frame.missing ? 'hidden' : 'visible');

    const right = 131 - 58 * progress;
    const left = 175 - 92 * progress;
    const bendX = 175 - 48 * progress;
    const bendY = 131 - 41 * progress;
    const edge = `M7 11L169 5L175 ${right}Q${bendX} ${bendY} ${left} 131L8 138Z`;
    const fold = `M175 ${right}Q${bendX} ${bendY} ${left} 131Q${bendX - 14 * progress} ${bendY - 22 * progress} 175 ${right}Z`;
    host.querySelector('.family-edge')!.setAttribute('d', edge);
    host
      .querySelector('.family-fold')!
      .setAttribute('d', progress > 0 ? fold : '');
    const shadow = host.querySelector('.family-shadow')!;
    shadow.setAttribute('d', progress > 0 ? fold : '');
    shadow.setAttribute(
      'transform',
      `translate(${6 * progress} ${8 * progress})`,
    );
    shadow.setAttribute('opacity', String(0.36 * progress));
    return frame.cover !== null || (progress > 0 && progress < 1);
  };
}
