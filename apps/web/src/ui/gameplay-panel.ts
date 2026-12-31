import { CueAudio } from '../gameplay/sound-cues';
import { POSES } from '@brush-and-seek/geometry';
import type { Pose } from '@brush-and-seek/geometry';
const POSE_LABELS: Record<Pose, string> = {
  standing: 'Standing',
  crouching: 'Crouching',
  lying: 'Lying down',
  'arms-raised': 'Arms raised',
  sitting: 'Sitting',
};
import type { GameClient, ClientState } from '../client/game-client';
import { createGameplay } from '../gameplay/gameplay-scene';

import { createMargins, runs, sun } from '../gameplay/margins';
import { horrorTiming } from '../gameplay/horror-timing';
export class GameplayPanel {
  private readonly cueAudio: CueAudio;
  private lastSearch: {
    matchId: string;
    slot: number | null;
    miss: string | null;
  } | null = null;
  private readonly volume =
    document.querySelector<HTMLInputElement>('#horror-volume')!;
  private state: ClientState | null = null;
  private slot = 1;
  private matchId: string | null = null;
  private playing = false;
  private initialSpotKey = '';
  constructor(
    private readonly root: HTMLElement,
    private readonly client: GameClient,
  ) {
    root.innerHTML = `<div class="gameplay-content"><i class="emblem eye waiting-emblem" aria-hidden="true" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 12Q12-3 22 12Q12 27 2 12ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0"/></svg></i><div class="result-emblem" aria-hidden="true"><svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6l5 5 4-8 4 8 5-5-2 11H5ZM6 21h12"/></svg></div><h2 tabindex="-1">Hide in plain sight</h2><p data-result-copy hidden>Here’s where they hid.</p><p data-testid="gameplay-status" role="status"></p>
      <nav aria-label="View picture">${[1, 2, 3, 4].map((slot) => `<button type="button" data-slot="${slot}" aria-pressed="${slot === 1}">Picture ${slot}</button>`).join('')}</nav>
      <p class="guess-feedback" data-testid="guess-feedback" role="status"></p><div class="gameplay-canvas" data-testid="gameplay-canvas" role="img" aria-label="Picture and visible Hider silhouettes"></div>
      <aside class="paint-tools" data-paint-tools data-testid="paint-tools" hidden><h3>Brush settings</h3><div class="paint-actions"><button type="button" data-brush aria-pressed="true">Brush</button><button type="button" data-eraser aria-pressed="false">Eraser</button></div>
      <label>Color <input type="color" aria-label="Brush color" data-paint-color value="#afc55f"></label><div class="paint-swatches"><button type="button" data-color="#afc55f" style="background:#afc55f" aria-label="Use color #afc55f"></button><button type="button" data-color="#66884a" style="background:#66884a" aria-label="Use color #66884a"></button><button type="button" data-color="#f0d694" style="background:#f0d694" aria-label="Use color #f0d694"></button><button type="button" data-color="#b66b45" style="background:#b66b45" aria-label="Use color #b66b45"></button><button type="button" data-color="#62a3b9" style="background:#62a3b9" aria-label="Use color #62a3b9"></button><button type="button" data-color="#445d72" style="background:#445d72" aria-label="Use color #445d72"></button><button type="button" data-color="#eeedcf" style="background:#eeedcf" aria-label="Use color #eeedcf"></button><button type="button" data-color="#193e46" style="background:#193e46" aria-label="Use color #193e46"></button></div>
      <label>Size <output data-size-value>10%</output><input type="range" aria-label="Brush size" data-paint-size min="1" max="100" step="1" value="10"></label>
      <label>Opacity <output data-opacity-value>100%</output><input type="range" aria-label="Brush opacity" data-paint-opacity min="1" max="100" step="1" value="100"></label><div class="brush-preview"><span data-brush-preview></span></div>
      <canvas width="512" height="512" aria-label="Enlarged painting panel" data-paint-panel></canvas><p>Paint here · Move in the picture<br>WASD / arrows while painting · R eraser</p><details class="pose-tools"><summary><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="4" r="2"/><path d="M5 9l7 2 7-2M12 8v7m0 0-5 7m5-7 5 7"/></svg> Pose</summary><label>Silhouette<select aria-label="Pose" data-pose><option value="standing">Standing</option><option value="crouching">Crouching</option><option value="lying">Lying down</option><option value="arms-raised">Arms raised</option><option value="sitting">Sitting</option></select></label></details><p data-testid="pose-status" role="status"></p></aside>
      <div class="movement-tools" data-movement hidden><button type="button" aria-pressed="true" data-move title="Move with WASD, arrows or drag your silhouette">✥ <span>Move</span></button><p>WASD or arrows · Drag your silhouette</p></div>
      <p class="gameplay-waiting" data-testid="seeker-waiting">Hiders are preparing. Your search starts when the timer ends and pictures are ready.</p>
      <button type="button" class="secondary" data-retry>Retry picture loading</button>
      <div data-results hidden><p>At least one Hider stayed hidden.</p><div data-host-results><button type="button" class="primary" data-rematch>Rematch</button><button type="button" class="secondary" data-return>Back to Lobby</button></div><p data-guest-results>Waiting for the Host to choose a rematch or return to the Lobby.</p><p data-rematch-hint></p></div></div>`;
    const canvas = root.querySelector<HTMLElement>('.gameplay-canvas')!;
    const content = root.querySelector('.gameplay-content')!;
    content.before(root.querySelector('[data-testid="gameplay-status"]')!);
    const studio = document.createElement('div');
    studio.className = 'studio';
    content.insertBefore(studio, canvas);
    root.insertAdjacentHTML(
      'afterbegin',
      `
      <div class="search-scenery" aria-hidden="true">
        <div class="distance">
          ${sun}
        </div>
        <div class="clouds"></div>
        <div class="canopy"></div>
        <div class="flowers"></div>
      </div>`,
    );
    studio.append(canvas);
    studio.insertAdjacentHTML('beforeend', runs);
    this.drawMargins = createMargins(root);
    canvas.addEventListener('pointerdown', (event) => {
      if (
        event.pointerType !== 'touch' ||
        root.dataset.role !== 'seeker' ||
        root.dataset.act === 'inactive'
      )
        return;
      const bounds = canvas.getBoundingClientRect(),
        echo = document.createElement('span');
      echo.className = 'tap-echo';
      echo.setAttribute('aria-hidden', 'true');
      echo.style.left = event.clientX - bounds.left + 'px';
      echo.style.top = event.clientY - bounds.top + 'px';
      canvas.append(echo);
      window.setTimeout(() => echo.remove(), 220);
    });
    const tools = root.querySelector<HTMLElement>('[data-paint-tools]')!;
    studio.prepend(tools);
    const palette = document.createElement('section');
    palette.className = 'flyout palette';
    palette.id = 'brush-palette';
    palette.hidden = true;
    const brush = tools.querySelector<HTMLButtonElement>('[data-brush]')!,
      eraser = tools.querySelector<HTMLButtonElement>('[data-eraser]')!;
    const move = root.querySelector<HTMLButtonElement>('[data-move]')!;
    const details = tools.querySelector('details')!;
    const pose = document.createElement('section');
    pose.className = 'flyout transform';
    pose.id = 'pose-palette';
    pose.hidden = true;
    pose.innerHTML = '<strong>Silhouette</strong>';
    pose.append(
      details.querySelector('label')!,
      tools.querySelector('[data-testid="pose-status"]')!,
    );
    tools.querySelector('canvas')!.remove();
    tools.querySelector('p')!.remove();
    details.remove();
    const actions = tools.querySelector('.paint-actions')!;
    brush.remove();
    eraser.remove();
    actions.remove();
    palette.append(...Array.from(tools.childNodes));
    const dropper = document.createElement('button');
    dropper.type = 'button';
    dropper.dataset.dropper = '';
    dropper.setAttribute('aria-label', 'Pick color');
    dropper.title = 'Pick a color from the picture';
    dropper.setAttribute('aria-pressed', 'false');
    tools.replaceChildren();
    const rail = document.createElement('div');
    rail.className = 'rail';
    rail.setAttribute('role', 'group');
    rail.setAttribute('aria-label', 'Hider tools');
    const icon = (path: string) =>
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
      path +
      '"/></svg>';
    dropper.innerHTML = icon(
      'm13 7 5 5M14 8l5-5a2.1 2.1 0 0 1 3 3l-5 5M13 8 4 17l-1 4 4-1 9-9',
    );
    brush.innerHTML = icon(
      'M14 4 5 15l4 4L20 8q3-4 0-5t-6 1M5 15q-5 0-4 7 6 1 8-3',
    );
    brush.setAttribute('aria-label', 'Brush');
    brush.title = 'Brush (B)';
    eraser.innerHTML = icon('m14 3 8 8-11 11H7L1 16ZM6 11l8 8M7 22h15');
    eraser.setAttribute('aria-label', 'Eraser');
    eraser.title = 'Eraser (R)';
    move.innerHTML = icon(
      'M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4',
    );
    move.setAttribute('aria-label', 'Move');
    move.setAttribute('aria-pressed', 'false');
    const flyButton = (label: string, id: string, html: string) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', label);
      b.title = label;
      b.setAttribute('aria-controls', id);
      b.setAttribute('aria-expanded', 'false');
      b.innerHTML = html;
      return b;
    };
    const color = flyButton(
      'Color and brush settings',
      'brush-palette',
      '<i class="current-color"></i>',
    );
    const poseButton = flyButton(
      'Pose',
      'pose-palette',
      icon(
        'M12 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4M5 9l7 2 7-2M12 8v7m0 0-5 7m5-7 5 7',
      ),
    );
    const zoom = document.createElement('button');
    zoom.type = 'button';
    zoom.dataset.zoom = '';
    zoom.setAttribute('aria-label', 'Zoom around Hider');
    zoom.title = 'Zoom around Hider (Z)';
    zoom.setAttribute('aria-pressed', 'false');
    zoom.innerHTML = icon(
      'M17 17l5 5M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0M7 11h8M11 7v8',
    );
    const flip = document.createElement('button');
    flip.type = 'button';
    flip.dataset.flip = '';
    flip.setAttribute('aria-label', 'Flip horizontally');
    flip.title = 'Flip (F)';
    flip.innerHTML =
      icon('M12 2v20M8 5 2 19h6zM16 5l6 14h-6z') +
      '<span data-flip-countdown aria-hidden="true" hidden></span>';
    flip.addEventListener('click', () => void client.flip());
    const dial = document.createElement('button');
    dial.type = 'button';
    dial.className = 'rotation-dial';
    dial.dataset.spin = '';
    dial.setAttribute('aria-label', 'Spin');
    dial.title = 'Drag to spin · Q / E';
    dial.innerHTML = '<span aria-hidden="true">↑</span>';
    pose.append(dial);
    const readout = document.createElement('output');
    readout.dataset.spinValue = '';
    pose.append(readout);
    const hint = document.createElement('small');
    hint.textContent = 'Drag to spin · Q / E';
    pose.append(hint);
    let contact: number | null = null,
      lastAngle = 0;
    const angle = (e: PointerEvent) => {
      const r = dial.getBoundingClientRect();
      return (
        (Math.atan2(
          e.clientY - r.top - r.height / 2,
          e.clientX - r.left - r.width / 2,
        ) *
          180) /
        Math.PI
      );
    };
    const stopSpin = () => {
      if (contact === null) return;
      const id = contact;
      contact = null;
      if (dial.hasPointerCapture(id)) dial.releasePointerCapture(id);
      client.turn(0);
    };
    dial.addEventListener('pointerdown', (e) => {
      if (contact !== null || e.button !== 0 || !client.canMove()) return;
      e.preventDefault();
      contact = e.pointerId;
      lastAngle = angle(e);
      dial.setPointerCapture(contact);
    });
    dial.addEventListener('pointermove', (e) => {
      if (contact !== e.pointerId) return;
      e.preventDefault();
      if (!client.canMove()) {
        stopSpin();
        return;
      }
      const next = angle(e);
      client.rotateBy(((next - lastAngle + 540) % 360) - 180);
      lastAngle = next;
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
      dial.addEventListener(name, (e) => {
        if ((e as PointerEvent).pointerId === contact) stopSpin();
      });
    window.addEventListener('blur', stopSpin);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopSpin();
    });
    dial.addEventListener('keydown', (e) => {
      if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        client.turn(e.key === 'ArrowRight' ? 360 : -360);
      }
    });
    dial.addEventListener('keyup', (e) => {
      if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        client.turn(0);
      }
    });
    dial.addEventListener('blur', () => client.turn(0));
    client.subscribe(() => {
      if (!client.canMove()) stopSpin();
    });
    rail.append(brush, eraser, color, dropper, move, poseButton, flip, zoom);
    for (const b of rail.querySelectorAll('button')) b.classList.add('tool');
    tools.append(rail, palette, pose);
    for (const [button, flyout] of [
      [color, palette],
      [poseButton, pose],
    ] as const)
      button.addEventListener('click', () => {
        const open = flyout.hidden;
        palette.hidden = pose.hidden = true;
        color.setAttribute('aria-expanded', 'false');
        poseButton.setAttribute('aria-expanded', 'false');
        flyout.hidden = !open;
        button.setAttribute('aria-expanded', String(open));
      });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        palette.hidden = pose.hidden = true;
        color.setAttribute('aria-expanded', 'false');
        poseButton.setAttribute('aria-expanded', 'false');
      }
    });
    canvas.addEventListener('pointerdown', () => {
      pose.hidden = true;
      poseButton.setAttribute('aria-expanded', 'false');
    });
    root.querySelector('[data-movement]')!.remove();
    const film = document.createElement('div');
    film.className = 'film';
    content.append(film);
    film.append(
      root.querySelector('nav')!,
      root.querySelector('.guess-feedback')!,
    );

    canvas.tabIndex = 0;

    root
      .querySelector<HTMLSelectElement>('[data-pose]')!
      .addEventListener('change', (event) => {
        const pose = (event.target as HTMLSelectElement).value;
        if (POSES.includes(pose as Pose)) void client.changePose(pose as Pose);
      });
    const soundButton =
      document.querySelector<HTMLButtonElement>('[data-sound]')!;
    this.cueAudio = new CueAudio(soundButton);
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const motion = document.querySelector<HTMLInputElement>('#reduced-motion')!;
    const gore = document.querySelector<HTMLInputElement>('#reduced-gore')!;
    const settings = () => {
      root.classList.toggle('reduced-motion', motion.checked);
      root.classList.toggle('reduced-gore', gore.checked);
      this.renderHorror();
    };
    motion.checked = preference.matches;
    preference.addEventListener('change', () => {
      motion.checked = preference.matches;
      settings();
    });
    for (const input of [motion, gore, this.volume])
      input.addEventListener('input', settings);
    settings();
    const scene = createGameplay(canvas, client, tools, this.cueAudio);
    zoom.addEventListener('click', () => scene.toggleZoom());
    window.addEventListener('keydown', (e) => {
      if (
        e.key.toLowerCase() === 'z' &&
        !e.repeat &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLElement && e.target.isContentEditable) &&
        client.canPaint() &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        e.preventDefault();
        scene.toggleZoom();
      }
    });
    root.querySelector('[data-rematch]')!.addEventListener('click', () => {
      void client.rematch();
    });
    root.querySelector('[data-return]')!.addEventListener('click', () => {
      void client.returnToLobby();
    });
    root
      .querySelector('[data-retry]')!
      .addEventListener('click', () => client.retryBackgrounds());
    const choosePicture = (slot: number) => {
      const view = this.state?.view;
      if (
        view?.assignments.some(
          (a) => a.playerId === view.room.selfId && a.role === 'hider',
        )
      ) {
        void client.switchPicture(slot);
        return;
      }
      this.slot = slot;
      client.viewPicture(slot);
      scene.showSlot(slot);
      this.render();
    };
    for (const button of root.querySelectorAll<HTMLButtonElement>(
      '[data-slot]',
    ))
      button.addEventListener('click', () =>
        choosePicture(Number(button.dataset.slot)),
      );
    window.addEventListener('keydown', (e) => {
      if (
        !/^[1-4]$/.test(e.key) ||
        e.repeat ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      )
        return;
      if (
        !this.state?.view ||
        !['hiding', 'search'].includes(this.state.view.room.phase)
      )
        return;
      e.preventDefault();
      choosePicture(Number(e.key));
    });
    client.subscribe((state) => {
      this.state = state;
      if (
        state.view?.self.viewedSlot !== null &&
        state.view?.self.viewedSlot !== undefined
      ) {
        this.slot = state.view.self.viewedSlot;
        scene.showSlot(this.slot);
      }
      const playing =
        !!state.room &&
        ['hiding', 'loading', 'search', 'settling', 'reveal'].includes(
          state.room.phase,
        );
      if (state.room?.matchId !== this.matchId || (playing && !this.playing)) {
        this.matchId = state.room?.matchId ?? null;
        this.slot =
          state.view?.hiders.find((h) => h.playerId === state.room?.selfId)
            ?.slot ?? 1;
        scene.showSlot(this.slot);
      }
      const own = state.view?.hiders.find(
        (h) => h.playerId === state.room?.selfId,
      );
      const spotKey = own
        ? `${state.room?.matchId}:${own.playerId}:${own.slot}:${own.switchRevision ?? 0}`
        : '';
      // The roster envelope can arrive before its authorized phase snapshot.
      if (own && spotKey !== this.initialSpotKey) {
        this.initialSpotKey = spotKey;
        this.slot = own.slot;
        scene.showSlot(this.slot);
      }
      if (!state.room?.matchId) this.initialSpotKey = '';
      this.playing = playing;
      this.render();
    });
    setInterval(() => this.render(), 250);
  }
  private readonly drawMargins: ReturnType<typeof createMargins>;
  private marginAnimation = 0;
  private readonly renderMargins = () => {
    const clock = this.state
      ? horrorTiming(this.state, this.client.serverNow(), 'scenery')
      : null;
    if (this.drawMargins(clock))
      this.marginAnimation = requestAnimationFrame(this.renderMargins);
  };
  private beatTimer?: number;
  private renderHorror(): void {
    const now = this.client.serverNow();
    const clock = this.state ? horrorTiming(this.state, now) : null;
    const scenery =
      clock ?? (this.state && horrorTiming(this.state, now, 'scenery'));
    const act = clock?.act ?? 'inactive';
    if (this.root.dataset.act !== act) this.root.dataset.act = act;
    const beat = String(clock?.finalBeat ?? 0);
    if (this.root.dataset.finalBeat !== beat)
      this.root.dataset.finalBeat = beat;
    window.clearTimeout(this.beatTimer);
    if (clock && clock.nextBeatMs <= 500)
      this.beatTimer = window.setTimeout(
        () => this.renderHorror(),
        Math.ceil(clock.nextBeatMs),
      );
    cancelAnimationFrame(this.marginAnimation);
    if (this.drawMargins(scenery ?? null))
      this.marginAnimation = requestAnimationFrame(this.renderMargins);
    this.cueAudio.updateHorror(clock, Number(this.volume.value) / 100);
    this.root.toggleAttribute('data-scenery-held', !clock && !!scenery);
    const role = scenery?.role ?? '';
    if (this.root.dataset.role !== role) this.root.dataset.role = role;
    if (clock?.role === 'hider') {
      const pulse = Math.round(60000 / clock.bpm) + 'ms';
      if (this.root.style.getPropertyValue('--pulse') !== pulse)
        this.root.style.setProperty('--pulse', pulse);
    }
    if (!clock || role !== 'seeker') {
      this.lastSearch = null;
      return;
    }
    const slot = this.state?.confirmedViewedSlot ?? null;
    const feedback = this.state?.guessFeedback;
    const miss = feedback?.outcome === 'miss' ? feedback.id : null;
    const last = this.lastSearch;
    if (last?.matchId === clock.matchId) {
      if (slot !== null && last.slot !== null && slot !== last.slot)
        this.cueAudio.reaction('switch');
      if (miss && miss !== last.miss) this.cueAudio.reaction('miss');
    }
    this.lastSearch = { matchId: clock.matchId, slot, miss };
  }
  private render(): void {
    this.renderHorror();
    const state = this.state,
      view = state?.view;
    this.root.hidden =
      !view ||
      ![
        'hiding',
        'loading',
        'search',
        'settling',
        'reveal',
        'complete',
      ].includes(view.room.phase);
    if (!view) return;
    const own = view.hiders.find((h) => h.playerId === view.room.selfId);
    const select = this.root.querySelector<HTMLSelectElement>('[data-pose]')!;
    if (own) select.value = own.pose;
    const flip = this.root.querySelector<HTMLButtonElement>('[data-flip]')!;
    const remaining = Math.max(
      0,
      (own?.flipUntil ?? 0) - this.client.serverNow(),
    );
    flip.disabled =
      !this.client.canMove() || remaining > 0 || !!state?.controlPending;
    flip.setAttribute(
      'aria-label',
      remaining > 0
        ? 'Flip ready in ' + (remaining / 1000).toFixed(1) + 's'
        : 'Flip horizontally',
    );
    const countdown = flip.querySelector<HTMLElement>('[data-flip-countdown]')!;
    countdown.hidden = remaining <= 0;
    countdown.textContent = (Math.ceil(remaining / 100) / 10).toFixed(1);
    flip.querySelector('svg')!.style.opacity = remaining > 0 ? '0' : '1';
    flip.title =
      remaining > 0
        ? 'Flip ready in ' + (remaining / 1000).toFixed(1) + 's'
        : 'Flip (F)';
    const dial = this.root.querySelector<HTMLButtonElement>('[data-spin]')!;
    dial.disabled = !this.client.canMove();
    dial.querySelector<HTMLElement>('span')!.style.transform =
      'rotate(' + (own?.spinAngle ?? 0) + 'deg)';
    this.root.querySelector<HTMLOutputElement>('[data-spin-value]')!.value =
      Math.round(own?.spinAngle ?? 0) + '°';
    select.disabled =
      !this.client.canPaint() ||
      !!own?.pendingPose ||
      !!own?.pendingSwitch ||
      !!state?.controlPending;
    this.root.querySelector<HTMLElement>(
      '[data-testid="pose-status"]',
    )!.textContent = own?.pendingPose
      ? 'Changing to ' +
        POSE_LABELS[own.pendingPose.toPose] +
        ' · ' +
        Math.max(
          0,
          Math.ceil(
            (own.pendingPose.completesAt - this.client.serverNow()) / 1000,
          ),
        ) +
        's · Keep painting'
      : own
        ? POSE_LABELS[own.pose]
        : '';
    const phase = view.room.phase;
    this.root.querySelector<HTMLElement>('[data-paint-tools]')!.hidden =
      !this.client.canPaint();
    this.root.classList.toggle('painting-enabled', this.client.canPaint());

    const finishing = ['settling', 'reveal', 'complete'].includes(phase);
    const complete = phase === 'complete';
    this.root.querySelector<HTMLElement>(
      '.gameplay-canvas',
    )!.style.aspectRatio =
      phase === 'reveal' && new Set(view.hiders.map((h) => h.slot)).size === 2
        ? '32 / 9'
        : '16 / 9';
    this.root.classList.toggle('finish-screen', finishing);
    this.root
      .querySelector('.gameplay-content')!
      .classList.toggle('result-sheet', finishing);
    const heading = this.root.querySelector('h2')!;
    const role = view.assignments.find(
      (a) => a.playerId === view.room.selfId,
    )?.role;
    const loadingSeeker =
      role === 'seeker' &&
      !['reveal', 'complete', 'settling'].includes(phase) &&
      (phase !== 'search' || !view.readyIds.includes(view.room.selfId));
    const caught =
      phase === 'search' && view.caughtIds.includes(view.room.selfId);
    this.root.querySelector<HTMLElement>('.waiting-emblem')!.hidden =
      !loadingSeeker && phase !== 'loading' && !caught;
    const title =
      caught && phase === 'search'
        ? 'You were found'
        : loadingSeeker
          ? phase === 'search'
            ? 'Loading pictures…'
            : 'Hiders are painting'
          : phase === 'loading'
            ? 'Hold still'
            : phase === 'settling'
              ? 'Time’s up'
              : phase === 'reveal' || complete
                ? view.winner === 'seekers'
                  ? 'Seekers win!'
                  : view.winner === 'hiders'
                    ? 'Hiders win!'
                    : 'Finishing match…'
                : 'Hide in plain sight';
    if (heading.textContent !== title) {
      heading.textContent = title;
      if (finishing) heading.focus();
    }
    this.root.querySelector<HTMLElement>('[data-result-copy]')!.hidden =
      phase !== 'reveal';
    this.root.querySelector<HTMLElement>('.result-emblem')!.hidden = !complete;
    this.root.querySelector<HTMLElement>('[data-results]')!.hidden =
      !complete || view.winner === null;
    this.root.querySelector<HTMLElement>('[data-results] > p')!.textContent =
      view.winner === 'seekers'
        ? 'Every Hider was found.'
        : 'At least one Hider stayed hidden.';
    const cooldownMs = Math.max(
      0,
      (view.self.cooldownUntil ?? 0) - this.client.serverNow(),
    );
    const feedback = state?.guessFeedback;
    this.root.querySelector<HTMLElement>(
      '[data-testid="guess-feedback"]',
    )!.textContent =
      complete || phase === 'reveal'
        ? ''
        : caught
          ? 'You were found. Your teammates can still win.'
          : own?.pendingSwitch
            ? 'Picture ' +
              own.pendingSwitch.toSlot +
              ' · Still visible · ' +
              (
                Math.max(
                  0,
                  own.pendingSwitch.completesAt - this.client.serverNow(),
                ) / 1000
              ).toFixed(1) +
              's · Keep painting'
            : cooldownMs > 0
              ? `× Miss · Try again in ${(cooldownMs / 1000).toFixed(1)}s`
              : feedback && this.client.serverNow() - feedback.at < 1500
                ? feedback.outcome === 'find'
                  ? '✓ Found a Hider!'
                  : '× Miss · Try another spot.'
                : phase === 'search' && view.self.viewedSlot !== null
                  ? 'Tap to guess.'
                  : this.client.canPaint()
                    ? 'Paint on your silhouette'
                    : '';
    this.root.querySelector<HTMLElement>('nav')!.hidden = finishing;
    for (const button of this.root.querySelectorAll<HTMLButtonElement>(
      '[data-slot]',
    )) {
      const slot = Number(button.dataset.slot);
      const picture = view.pictures.find((p) => p.slot === slot);
      if (picture && button.dataset.image !== picture.url) {
        button.dataset.image = picture.url;
        button.innerHTML =
          '<img alt="" src="' + picture.url + '"><span>' + slot + '</span>';
        button.setAttribute('aria-label', 'Picture ' + slot);
      }
    }
    this.root.querySelector<HTMLElement>('[data-retry]')!.hidden =
      complete || !state?.error?.includes('Retry picture loading');
    const host = view.room.selfId === view.room.hostPlayerId;
    this.root.querySelector<HTMLElement>('[data-host-results]')!.hidden = !host;
    this.root.querySelector<HTMLElement>('[data-guest-results]')!.hidden = host;
    const rosterReady =
      view.room.players.length ===
        view.room.seekerSlots + view.room.hiderSlots &&
      view.room.players.every((p) => p.connected);
    const busy = state?.connection !== 'connected' || state.controlPending;
    this.root.querySelector<HTMLButtonElement>('[data-rematch]')!.disabled =
      busy || !rosterReady;
    this.root.querySelector<HTMLButtonElement>('[data-return]')!.disabled =
      busy;
    this.root.querySelector<HTMLElement>('[data-rematch-hint]')!.textContent =
      host && !rosterReady ? 'Everyone must reconnect before a rematch.' : '';
    const seeker = view.assignments.some(
      (p) => p.playerId === view.room.selfId && p.role === 'seeker',
    );
    const waiting =
      seeker &&
      !['reveal', 'complete'].includes(phase) &&
      (!['search', 'settling'].includes(phase) ||
        !view.readyIds.includes(view.room.selfId));
    this.root.querySelector<HTMLElement>('.gameplay-canvas')!.hidden =
      complete ||
      caught ||
      phase === 'loading' ||
      phase === 'settling' ||
      waiting ||
      state?.connection !== 'connected';
    this.root.querySelector<HTMLElement>('.gameplay-waiting')!.hidden =
      (!waiting && !caught && !(phase === 'loading' && role === 'hider')) ||
      complete;
    this.root.querySelector<HTMLElement>('.gameplay-waiting')!.textContent =
      caught
        ? 'Your teammates can still win. One Hider needs to stay hidden.'
        : phase === 'loading' && role === 'hider'
          ? 'Waiting for Seekers to load. Your paint and position are saved.'
          : 'Pictures loaded · ' +
            [1, 2, 3, 4].filter((n) => !!this.client.background(n)).length +
            ' of 4. Search starts when the Hiding timer ends.';
    const seconds = Math.max(
      0,
      Math.ceil(((view.deadlineAt ?? 0) - this.client.serverNow()) / 1000),
    );
    const status = this.root.querySelector<HTMLElement>(
      '[data-testid="gameplay-status"]',
    )!;
    const content = this.root.querySelector('.gameplay-content')!;
    if (phase === 'settling') {
      if (status.parentElement !== content) content.append(status);
    } else if (status.parentElement === content) content.before(status);
    status.hidden = complete;
    if (phase === 'settling') status.textContent = 'Checking the last guesses…';
    else {
      const label =
        phase === 'hiding'
          ? 'Hiding'
          : phase === 'loading'
            ? 'Loading — Hiders frozen'
            : phase === 'reveal'
              ? 'Reveal'
              : role === 'seeker'
                ? 'Search · ' +
                  Math.max(0, view.room.hiderSlots - view.caughtIds.length) +
                  ' hidden'
                : 'Search';
      const time = document.createElement('time');
      time.textContent =
        Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
      status.replaceChildren(document.createTextNode(label + ' '), time);
    }
    for (const button of this.root.querySelectorAll<HTMLButtonElement>(
      '[data-slot]',
    )) {
      button.setAttribute(
        'aria-pressed',
        String(Number(button.dataset.slot) === this.slot),
      );
      const pending = own?.pendingSwitch;
      button.classList.toggle(
        'switching',
        pending?.toSlot === Number(button.dataset.slot),
      );
      button.style.setProperty(
        '--switch-progress',
        pending
          ? Math.max(
              0,
              Math.min(
                100,
                (2000 - pending.completesAt + this.client.serverNow()) / 20,
              ),
            ) + '%'
          : '0%',
      );
      button.disabled =
        (role === 'hider' &&
          (!this.client.canMove() ||
            !!state?.controlPending ||
            Number(button.dataset.slot) === own?.slot)) ||
        waiting ||
        state?.connection !== 'connected' ||
        (phase === 'search' && seconds === 0);
    }
  }
}
