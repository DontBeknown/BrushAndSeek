import { drawShadow, type ShadowFrame } from './shadows';
import { createFamily, type FamilyFrame } from './family';
import {
  cueLeadMs,
  cueTailMs,
  searchInhaleAt,
  type HorrorTiming,
} from './horror-timing';
import { drawPaper, paperDurationMs, type PaperFrame } from './paper';
import {
  drawMeadow,
  flowerTurnMs,
  grassTrailMs,
  type MeadowFrame,
} from './meadow';

// Sample absolute Search time so reconnects never replay missed movements.
export function marginFrame(
  matchId: string,
  elapsed: number,
  duration: number,
) {
  let seed = 0;
  for (const c of matchId) seed = (31 * seed + c.charCodeAt(0)) >>> 0;
  const variant =
    ['full', 'quiet', 'single', 'bead', 'restore'][seed % 8] ?? 'full';
  const full = variant === 'full';
  const delay = (seed % 1000) / 1000;
  const freezeAt = (duration * 119) / 120;
  elapsed = Math.min(elapsed, freezeAt);
  const finalAt = (duration * 23) / 24;
  const hunt = duration * 0.75;
  const feeding = duration * 0.875;
  const clear = hunt + cueTailMs;
  let face = 0,
    cloud: number | null = null;
  function pass(at: number, end: number, next: number) {
    if (at + 3000 > end || elapsed < at) return;
    const phase = (elapsed - at) / 3000;
    if (phase >= 0.5) face = next;
    if (phase < 1) cloud = 320 * (phase - 0.5);
  }
  if (full || variant === 'single' || variant === 'restore')
    pass(
      duration / 2 + cueTailMs + delay * duration * 0.08,
      hunt - cueLeadMs,
      1,
    );
  if (full || variant === 'restore')
    pass(clear + delay * duration * 0.025, feeding, full ? 2 : 0);
  if (full) {
    pass(Math.max(clear, feeding) + delay * duration * 0.02, finalAt, 3);
  }
  function ease(start: number, ms: number) {
    const t = Math.min(1, Math.max(0, (elapsed - start) / ms));
    return t * t * (3 - 2 * t);
  }
  const lengthAt = duration / 2 + Math.max(cueTailMs, duration * 0.14);
  const length = full ? ease(lengthAt, 1800) : 0;
  const bead =
    (full || variant === 'bead') && feeding - clear >= 3500
      ? ease(clear + 1000 + delay * 1000, 2500)
      : 0;
  const grip =
    full && finalAt - Math.max(clear, feeding) >= 3500
      ? ease(feeding + 800 + delay * 500, 2200)
      : 0;
  const retreat = ease(finalAt, Math.min(850, duration / 120));
  if (elapsed >= finalAt) face = 4;
  // Leave room after the sun and paint changes. Skip compressed acts without enough cover.
  const kind = (['bird', 'leaf', 'figure'] as const)[(seed % 16) - 5];
  let detail: ShadowFrame | null = null;
  if (kind) {
    const figure = kind === 'figure';
    const ms = figure ? 5000 : 4000;
    const start = (figure ? feeding : hunt) - cueLeadMs - ms - delay * 1000;
    const ready = figure ? clear + 4500 : lengthAt + 1800;
    if (start >= ready)
      detail = {
        kind,
        progress: Math.min(1, Math.max(0, (elapsed - start) / ms)),
      };
  }
  const meadowKind = (['flowers', 'grass'] as const)[(seed % 16) - 8];
  let meadow: MeadowFrame | null = null;
  if (meadowKind) {
    const flowers = meadowKind === 'flowers';
    const ms = flowers ? flowerTurnMs : grassTrailMs;
    const late = seed % 32 >= 16;
    const end = flowers ? hunt - cueLeadMs : feeding;
    const start = late
      ? freezeAt - (flowers ? 2400 : 4550) - delay * 500
      : end - ms - delay * 1000;
    const ready = late ? clear : flowers ? lengthAt + 1800 : clear;
    meadow = {
      kind: meadowKind,
      elapsedMs: start < ready ? 0 : Math.min(ms, Math.max(0, elapsed - start)),
      windMs: flowers ? elapsed : 0,
    };
  }
  let family: FamilyFrame | null = null;
  if (seed % 16 === 10 || seed % 16 === 11) {
    const cutAt = hunt - cueLeadMs - 700 - delay * 1000;
    const coverElapsed = elapsed - cutAt;
    const fits = cutAt - 700 >= lengthAt + 1800;
    const liftAt =
      seed % 32 >= 16
        ? freezeAt - 2400 - delay * 500
        : clear + 4500 + delay * 1000;
    family = {
      cover:
        fits && Math.abs(coverElapsed) < 700
          ? (coverElapsed * 155) / 700
          : null,
      missing: fits && elapsed >= cutAt,
      curl: fits && elapsed >= liftAt ? ease(liftAt, 3600) : null,
    };
  }
  const paperKind = (['breath', 'ridge', 'prints'] as const)[(seed % 16) - 12];
  let paper: PaperFrame | null = null;
  if (paperKind) {
    const breath = paperKind === 'breath';
    const late = seed % 32 >= 16;
    const ms = paperDurationMs[paperKind];
    const ready = Math.max(feeding, clear);
    const start = late
      ? breath
        ? freezeAt - duration / 60
        : Math.max(ready, freezeAt - (paperKind === 'ridge' ? 2800 : 3750))
      : breath
        ? searchInhaleAt(duration)
        : Math.max(
            ready,
            feeding + 3500 + Math.round(delay * (duration * 0.02 + 400)),
          );
    const fits =
      start < freezeAt && (!breath || late || start + ms <= hunt - cueLeadMs);
    paper = {
      kind: paperKind,
      elapsedMs: fits && elapsed >= start ? Math.min(ms, elapsed - start) : -1,
    };
  }
  return {
    face,
    cloud,
    length,
    bead,
    grip,
    retreat,
    detail,
    meadow,
    family,
    paper,
  };
}

export const sun = `<svg class="meadow-sun" viewBox="0 0 80 80" fill="none" stroke-linecap="round">
 <g class="sun-wash">
 <circle cx="40" cy="40" r="36" stroke="#dfac45" stroke-width="7" stroke-dasharray="1 18" stroke-linecap="butt"/>
 <circle cx="40" cy="40" r="28" fill="#ffda69"/>
 <path stroke="#f69e57" stroke-width="7" d="M22 46h3m30 0h3"/>
 </g>
 <g stroke="#704626" stroke-width="2.6">
 <path class="shut-left" d="M22 39q5-9 10 0"/>
 <path class="shut-right" d="M48 39q5-9 10 0"/>
 <path class="smile" d="M34 47q6 9 12 0"/>
 <path class="flat" d="M34 50h12"/>
 </g>
 <g fill="#42382b"><circle class="open-left" cx="27" cy="37" r="3.5"/><circle class="open-right" cx="53" cy="37" r="3.5"/></g>
 <g class="sun-cover" fill="#fff9e9">
 <path d="M-33 56Q-44 33-8 31Q-5 9 19 15Q50-8 69 21Q97 16 101 36Q135 46 105 61Q72 74 48 66Q12 79-33 56"/>
 <path fill="#c6d0d4" opacity=".55" d="M-33 55Q-4 62 8 49Q43 65 60 51Q81 61 108 53Q87 71 46 65Q17 78-33 55"/>
 </g></svg>`;

const tips = [84, 112, 81, 100, 69];
export const runs = `<svg class="paint-runs" aria-hidden="true" viewBox="0 0 112 154">
 <defs><linearGradient id="wet-ink" x2="0" y2="1"><stop stop-color="#507d3b"/><stop offset="1" stop-color="#163f31"/></linearGradient></defs>
 <g class="wet" fill="url(#wet-ink)">
 <path d="M6 43Q34 29 52 37L108 28L104 45Q46 58 7 49Z"/>
 ${tips.map((y, i) => `<g transform="translate(${13 + i * 20} 0)"><path class="trail"/><ellipse class="stain" cy="${y}" rx="5" ry="7"/></g>`).join('')}
 <g class="sprig" fill="#325e36">
 <path d="M110 6Q75 30 9 43Q77 38 110 11M73 28Q53 3 26 12Q35 37 73 28M83 25Q72 50 46 53Q54 28 83 25M98 17Q75 1 64 6Q74 20 98 17"/>
 <path d="M66 26L35 15M76 32L53 49" stroke="#acce66" fill="none"/>
 </g>
 <ellipse class="bead" cx="53" cy="79" rx="4" ry="6" fill="#213b23" stroke="#c2d886" stroke-width="1.6"/>
 </g></svg>`;

const ordinary = {
  detail: null,
  meadow: null,
  family: null,
  paper: null,
  face: 0,
  cloud: null,
  grip: 0,
  bead: 0,
  length: 0,
  retreat: 0,
};
export function createMargins(root: HTMLElement) {
  const host = document.createElement('div');
  host.className = 'margin-detail';
  host.setAttribute('aria-hidden', 'true');
  root.querySelector('.studio')!.append(host);
  const drawFamily = createFamily(host);
  const disc = root.querySelector<SVGElement>('.meadow-sun')!;
  const cover = disc.querySelector<SVGElement>('.sun-cover')!;
  const paint = root.querySelector<SVGElement>('.paint-runs')!;
  const trails = paint.querySelectorAll('.trail');
  const stains = paint.querySelectorAll('.stain');
  const sprig = paint.querySelector('.sprig')!;
  const bead = paint.querySelector('.bead')!;
  let previous: ReturnType<typeof marginFrame> | undefined;
  return (clock: HorrorTiming) => {
    const reduced = root.classList.contains('reduced-motion');
    const f = clock
      ? marginFrame(clock.matchId, reduced ? 0 : clock.elapsed, clock.duration)
      : ordinary;
    const familyMoving = drawFamily(clock, f.family, reduced);
    if (f.paper) {
      if (
        f.paper.kind !== previous?.paper?.kind ||
        f.paper.elapsedMs !== previous?.paper?.elapsedMs
      )
        drawPaper(host, f.paper);
    } else if (f.meadow) {
      if (
        f.meadow.kind !== previous?.meadow?.kind ||
        f.meadow.elapsedMs !== previous?.meadow?.elapsedMs ||
        f.meadow.windMs !== previous?.meadow?.windMs
      )
        drawMeadow(host, f.meadow);
    } else if (
      !f.family &&
      (previous?.meadow ||
        previous?.family ||
        previous?.paper ||
        f.detail?.kind !== previous?.detail?.kind ||
        f.detail?.progress !== previous?.detail?.progress)
    )
      drawShadow(host, f.detail);
    if (f.face !== previous?.face) disc.dataset.face = String(f.face);
    if (f.cloud !== previous?.cloud) {
      cover.style.display = f.cloud === null ? 'none' : '';
      if (f.cloud !== null) {
        cover.setAttribute('transform', 'translate(' + f.cloud + ' 0)');
        cover.style.opacity = String(
          Math.min(1, (160 - Math.abs(f.cloud)) / 70),
        );
      }
    }
    if (
      !previous ||
      f.grip !== previous.grip ||
      f.retreat !== previous.retreat ||
      f.length !== previous.length ||
      f.bead !== previous.bead
    ) {
      const curl = f.grip * (1 - f.retreat);
      paint.style.setProperty('--dry', String(f.retreat));
      sprig.setAttribute('transform', `rotate(${-18 * curl} 102 18)`);
      bead.setAttribute('transform', `translate(0 ${-31 * f.bead})`);
      tips.forEach((tip, i) => {
        const y = tip + (i === 1 ? f.length * 19 : 0);
        const bend = -curl * (8 + i * 4);
        const end = y - (y - 48) * f.retreat;
        trails[i]!.setAttribute(
          'd',
          `M-8 42 C${-2 + curl * 12} 55 ${bend + 1 + curl * 14} ${end - 14} ${bend - 4} ${end} q4 10 8 0 C${bend + 9 + curl * 14} ${end - 18} ${3 + curl * 12} 55 9 40Z`,
        );
        stains[i]!.setAttribute('transform', `translate(${bend} ${y - tip})`);
      });
    }
    previous = f;
    return (
      (clock !== null &&
        clock.finalBeat < 5 &&
        f.paper !== null &&
        f.paper.elapsedMs >= 0 &&
        f.paper.elapsedMs < paperDurationMs[f.paper.kind]) ||
      (familyMoving && clock !== null && clock.finalBeat < 5) ||
      (clock !== null &&
        !reduced &&
        clock.finalBeat < 5 &&
        f.meadow !== null &&
        (f.meadow.kind === 'flowers' ||
          (f.meadow.elapsedMs > 0 && f.meadow.elapsedMs < grassTrailMs))) ||
      (f.detail !== null && f.detail.progress > 0 && f.detail.progress < 1) ||
      f.cloud !== null ||
      (f.face === 4 && f.retreat < 1) ||
      [f.length, f.bead, f.grip].some((v) => v > 0 && v < 1)
    );
  };
}
