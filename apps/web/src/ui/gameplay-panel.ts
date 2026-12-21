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
    root.innerHTML = `<h2>Hide in plain sight</h2><p data-testid="gameplay-status" role="status"></p>
      <nav aria-label="View picture">${[1, 2, 3, 4].map((slot) => `<button type="button" data-slot="${slot}" aria-pressed="${slot === 1}">Picture ${slot}</button>`).join('')}</nav>
      <div class="gameplay-canvas" data-testid="gameplay-canvas" role="img" aria-label="Picture and visible Hider silhouettes"></div>
      <p class="gameplay-waiting" data-testid="seeker-waiting">Hiders are preparing. Your search starts when the timer ends and pictures are ready.</p>
      <button type="button" class="secondary" data-retry>Retry picture loading</button>`;
    const canvas = root.querySelector<HTMLElement>('.gameplay-canvas')!;
    const scene = createGameplay(canvas, client);
    root
      .querySelector('[data-retry]')!
      .addEventListener('click', () => client.retryBackgrounds());
    for (const button of root.querySelectorAll<HTMLButtonElement>(
      '[data-slot]',
    ))
      button.addEventListener('click', () => {
        this.slot = Number(button.dataset.slot);
        scene.showSlot(this.slot);
        this.render();
      });
    client.subscribe((state) => {
      this.state = state;
      const playing =
        !!state.room &&
        ['hiding', 'loading', 'search'].includes(state.room.phase);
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
      !view || !['hiding', 'loading', 'search'].includes(view.room.phase);
    if (!view) return;
    const seeker = view.assignments.some(
      (p) => p.playerId === view.room.selfId && p.role === 'seeker',
    );
    const waiting =
      seeker &&
      (view.room.phase !== 'search' ||
        !view.readyIds.includes(view.room.selfId));
    this.root.querySelector<HTMLElement>('.gameplay-canvas')!.hidden =
      waiting || state?.connection !== 'connected';
    this.root.querySelector<HTMLElement>('.gameplay-waiting')!.hidden =
      !waiting;
    const seconds = Math.max(
      0,
      Math.ceil(((view.deadlineAt ?? 0) - this.client.serverNow()) / 1000),
    );
    this.root.querySelector<HTMLElement>(
      '[data-testid="gameplay-status"]',
    )!.textContent =
      `${view.room.phase === 'hiding' ? 'Hiding' : view.room.phase === 'loading' ? 'Loading — Hiders frozen' : 'Search'} · ${seconds}s remaining${view.room.phase === 'search' && seconds === 0 ? ' · Search time elapsed.' : ''}`;
    for (const button of this.root.querySelectorAll<HTMLButtonElement>(
      '[data-slot]',
    )) {
      button.setAttribute(
        'aria-pressed',
        String(Number(button.dataset.slot) === this.slot),
      );
      button.disabled = waiting || state?.connection !== 'connected';
    }
  }
}
