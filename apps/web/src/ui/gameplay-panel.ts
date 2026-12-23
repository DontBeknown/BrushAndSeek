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
    root.innerHTML = `<div class="gameplay-content"><div class="result-emblem" aria-hidden="true"><svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6l5 5 4-8 4 8 5-5-2 11H5ZM6 21h12"/></svg></div><h2 tabindex="-1">Hide in plain sight</h2><p data-result-copy hidden>Here’s where they hid.</p><p data-testid="gameplay-status" role="status"></p>
      <nav aria-label="View picture">${[1, 2, 3, 4].map((slot) => `<button type="button" data-slot="${slot}" aria-pressed="${slot === 1}">Picture ${slot}</button>`).join('')}</nav>
      <p class="guess-feedback" data-testid="guess-feedback" role="status"></p><div class="gameplay-canvas" data-testid="gameplay-canvas" role="img" aria-label="Picture and visible Hider silhouettes"></div>
      <div class="movement-tools" data-movement hidden><button type="button" aria-pressed="true" data-move title="Move with WASD, arrows or drag your silhouette">✥ <span>Move</span></button><p>WASD or arrows · Drag your silhouette</p></div>
      <p class="gameplay-waiting" data-testid="seeker-waiting">Hiders are preparing. Your search starts when the timer ends and pictures are ready.</p>
      <button type="button" class="secondary" data-retry>Retry picture loading</button>
      <div data-results hidden><p>At least one Hider stayed hidden.</p><div data-host-results><button type="button" class="primary" data-rematch>Rematch</button><button type="button" class="secondary" data-return>Back to Lobby</button></div><p data-guest-results>Waiting for the Host to choose a rematch or return to the Lobby.</p><p data-rematch-hint></p></div></div>`;
    const canvas = root.querySelector<HTMLElement>('.gameplay-canvas')!;
    canvas.tabIndex = 0;
    root
      .querySelector('[data-move]')!
      .addEventListener('click', () => canvas.focus());
    const scene = createGameplay(canvas, client);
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
    const phase = view.room.phase;
    this.root.querySelector<HTMLElement>('[data-movement]')!.hidden =
      !this.client.canMove();
    const finishing = ['settling', 'reveal', 'complete'].includes(phase);
    const complete = phase === 'complete';
    this.root.querySelector<HTMLElement>(
      '.gameplay-canvas',
    )!.style.aspectRatio =
      phase === 'reveal' && new Set(view.hiders.map((h) => h.slot)).size === 2
        ? '16 / 5'
        : '8 / 5';
    this.root.classList.toggle('finish-screen', finishing);
    this.root
      .querySelector('.gameplay-content')!
      .classList.toggle('result-sheet', finishing);
    const heading = this.root.querySelector('h2')!;
    const title =
      phase === 'settling'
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
      complete ||
      (finishing && !state?.error?.includes('Retry picture loading'));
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
      !waiting || complete;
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
