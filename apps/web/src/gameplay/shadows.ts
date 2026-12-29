// The cover and its subject share a clipped viewBox. Never scale or crop them separately.
const foliage = `<path fill="#3b6339" d="M-36 1Q-35-34 0-29Q32-32 36 0Q31 31 2 29Q-31 33-36 1"/>
 <path fill="#719435" d="M4-18Q-22-43-46-13Q-28-16-40 3Q-13 6 4-18M-5 5Q-36 4-27 40Q-8 35-5 5"/>
 <path fill="#537f38" d="M-12 1Q-6-36 24-40Q32-10-12 1M3-4Q33-17 43 8Q21 17 3-4"/>
 <path fill="#294f36" d="M2-12Q-16 17 11 35Q25 10 2-12M9-6Q38-3 34 28Q13 27 9-6"/>
 <path fill="none" stroke="#c3cd60" opacity=".6" d="M-32-5L3-17L-21 29M19-32L-5-3M3-10L9 24M9-4L30 21"/>`;

const drawings = {
  bird: `<defs><g id="swallow"><path d="M-10 0L-21-5L-14 2L-22 9L-6 5Q6 6 13 1L21-1L14-3Q10-7 5-4L-4-2Z"/><path class="wing" d="M4-2Q1-12-16-16L-4 0Z"/></g></defs>
 <g class="cast" fill="#413956" opacity=".53"><use href="#swallow" transform="scale(1 .65)"/></g>
 <g class="swallow"><use href="#swallow" fill="#183e62"/>
 <path fill="#ffdc9a" d="M-8 4Q3 7 13 0L9-2Z"/><circle cx="11" cy="-3" r="1" fill="#fff"/></g>
 <g class="bough"><path stroke="#674529" fill="none" stroke-width="6" d="M167 4Q125 9 79 67"/>
 <g transform="translate(80 67)">${foliage}</g></g>`,
  leaf: `<defs><path id="linden" d="M0 0Q-36 13-20 45L-17 43Q-14 55 0 68Q7 56 15 48L16 51Q38 14 0 0"/></defs>
 <path stroke="#755733" stroke-width="6" d="M-6 8Q58 15 73 38" fill="none"/>
 <use class="cast" href="#linden" fill="#443b5a" opacity=".45"/>
 <g class="linden">
 <path stroke="#466633" stroke-width="3" d="M0-13Q4-6 0 1"/>
 <use href="#linden" fill="#40702e"/>
 <path fill="#91ac3b" d="M0 0Q-36 13-20 45L-17 43Q-14 55 0 68Q-4 25 0 0"/>
 <path stroke="#dce475" stroke-width="1.3" fill="none" d="M0 0Q-4 29 0 62M-18 30L-2 12L15 23M-16 43L-2 27L18 38M-10 51L-2 41L9 50"/></g>`,
  figure: `<defs><linearGradient id="road-wash" x2="0" y2="1">
 <stop offset=".4" stop-color="#f5d89b" stop-opacity=".78"/>
 <stop offset=".94" stop-color="#f5d89b" stop-opacity="0"/></linearGradient></defs>
 <path fill="url(#road-wash)" d="M109 104Q26 122 85 144T124 205L68 205Q121 168 69 146T109 104"/>
 <g class="pencil" stroke="#393a32" fill="none" stroke-width="1.4" stroke-linecap="round">
 <ellipse cy="-22" rx="1.6" ry="2.7" fill="#393a32"/><path d="M-1-19L-2-9L-1 0M0-19L1-10L2 0M1-18L3-10M-2-17L-3-10M0-15V-7"/></g>
 <g class="mist"><path fill="#fcf7de" d="M-66 4Q-64-24-37-22Q-18-49 10-30Q36-38 48-13Q83-11 64 19Q31 42-9 30Q-51 41-66 4"/>
 <path fill="#cad3cc" d="M-64 7Q-44 21-22 12Q9 26 25 12Q46 23 66 13Q48 38-14 30Q-60 37-64 7"/></g>
 <g class="bough"><path stroke="#664927" stroke-width="8" fill="none" d="M-7-11Q21 84 77 121"/><g transform="translate(75 122)">${foliage}</g></g>`,
};
export type ShadowFrame = { kind: keyof typeof drawings; progress: number };

function ease(t: number) {
  t = Math.min(1, Math.max(0, t));
  return t * t * (3 - 2 * t);
}

export function drawShadow(host: HTMLElement, frame: ShadowFrame | null) {
  if (!frame) {
    host.replaceChildren();
    delete host.dataset.detail;
    return;
  }
  const { kind, progress: t } = frame;
  if (host.dataset.detail !== kind) {
    host.dataset.detail = kind;
    host.innerHTML = `<svg viewBox="0 0 160 200">${drawings[kind]}</svg>`;
  }
  if (
    kind !== 'leaf' &&
    (!host.querySelector('.bough') ||
      (kind === 'figure' && !host.querySelector('.mist')))
  ) {
    host.replaceChildren();
    return;
  }
  const move = (selector: string, transform: string) =>
    host.querySelector(selector)!.setAttribute('transform', transform);
  switch (kind) {
    case 'bird': {
      // At halfway the entire swallow is inside the opaque cluster at (80,67).
      const x = 24 + 112 * ease(t);
      const flap = Math.sin(Math.PI * Math.min(1, t * 2));
      move(
        '.wing',
        `scale(1 ${1 - 1.5 * flap * Math.sin(10 * Math.PI * t) ** 2})`,
      );
      move('.cast', `translate(${x} 162)`);
      move('.swallow', `translate(${x} ${67 - 6 * Math.sin(2 * Math.PI * t)})`);
      host
        .querySelector('.swallow')!
        .setAttribute('visibility', t >= 0.5 ? 'hidden' : 'visible');
      break;
    }
    case 'leaf': {
      const swing = 28 * (1 - ease(t * 2)) * Math.cos(t * 3 * Math.PI);
      move('.linden', `translate(73 50) rotate(${swing})`);
      move(
        '.cast',
        `translate(${102 - 63 * ease((t - 0.55) / 0.45)} 123) rotate(${swing - 15})`,
      );
      break;
    }
    case 'figure': {
      // Cut under the cloud at 25%, then under the low point of the branch at 75%.
      move('.mist', `translate(${-72 + 304 * ease(t * 2)} 111)`);
      const sweep = ease(1 - Math.abs(t - 0.75) / 0.2);
      move('.bough', `rotate(${58 * (1 - sweep)})`);
      move(
        '.pencil',
        t < 0.25 ? 'translate(100 106) scale(.62)' : 'translate(74 136)',
      );
      host
        .querySelector('.pencil')!
        .setAttribute('visibility', t >= 0.75 ? 'hidden' : 'visible');
      break;
    }
  }
}
