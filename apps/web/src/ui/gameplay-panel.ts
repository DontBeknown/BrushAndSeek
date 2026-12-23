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

export class GameplayPanel {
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
    canvas.tabIndex = 0;
    root
      .querySelector('[data-move]')!
      .addEventListener('click', () => canvas.focus());
    root
      .querySelector<HTMLSelectElement>('[data-pose]')!
      .addEventListener('change', (event) => {
        const pose = (event.target as HTMLSelectElement).value;
        if (POSES.includes(pose as Pose)) void client.changePose(pose as Pose);
      });
    const scene = createGameplay(
      canvas,
      client,
      root.querySelector<HTMLCanvasElement>('[data-paint-panel]')!,
    );
    root.querySelector('[data-rematch]')!.addEventListener('click', () => {
      void client.rematch();
    });
    root.querySelector('[data-return]')!.addEventListener('click', () => {
      void client.returnToLobby();
    });
    root
      .querySelector('[data-retry]')!
      .addEventListener('click', () => client.retryBackgrounds());
    for (const button of root.querySelectorAll<HTMLButtonElement>(
      '[data-slot]',
    ))
      button.addEventListener('click', () => {
        this.slot = Number(button.dataset.slot);
        client.viewPicture(this.slot);
        scene.showSlot(this.slot);
        this.render();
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
      const spotKey = own ? `${state.room?.matchId}:${own.playerId}` : '';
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
  private render(): void {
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
    select.disabled =
      !this.client.canPaint() || !!own?.pendingPose || !!state?.controlPending;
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
    this.root.querySelector<HTMLElement>('[data-movement]')!.hidden =
      !this.client.canMove();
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
    this.root.querySelector<HTMLElement>('.waiting-emblem')!.hidden =
      !loadingSeeker && phase !== 'loading';
    const title = loadingSeeker
      ? phase === 'search'
        ? 'Loading pictures…'
        : 'Hiders are painting'
      : phase === 'loading'
        ? 'Hold still'
        : phase === 'settling'
          ? 'Final guesses'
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
    const caught = view.caughtIds.includes(view.room.selfId);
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
          : cooldownMs > 0
            ? `× Miss · Try again in ${(cooldownMs / 1000).toFixed(1)}s`
            : feedback && this.client.serverNow() - feedback.at < 1500
              ? feedback.outcome === 'find'
                ? '✓ Found a Hider!'
                : '× Miss · Try another spot.'
              : phase === 'search' && view.self.viewedSlot !== null
                ? 'Tap to guess.'
                : '';
    this.root.querySelector<HTMLElement>('nav')!.hidden = finishing;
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
      complete || waiting || state?.connection !== 'connected';
    this.root.querySelector<HTMLElement>('.gameplay-waiting')!.hidden =
      (!waiting && !(phase === 'loading' && role === 'hider')) || complete;
    this.root.querySelector<HTMLElement>('.gameplay-waiting')!.textContent =
      phase === 'loading' && role === 'hider'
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
    status.hidden = complete;
    status.textContent =
      phase === 'settling'
        ? 'Play is frozen while final guesses settle.'
        : `${phase === 'hiding' ? 'Hiding' : phase === 'loading' ? 'Loading — Hiders frozen' : phase === 'reveal' ? 'Reveal' : 'Search'} · ${seconds}s remaining`;
    for (const button of this.root.querySelectorAll<HTMLButtonElement>(
      '[data-slot]',
    )) {
      button.setAttribute(
        'aria-pressed',
        String(Number(button.dataset.slot) === this.slot),
      );
      button.disabled =
        waiting ||
        state?.connection !== 'connected' ||
        (phase === 'search' && seconds === 0);
    }
  }
}
