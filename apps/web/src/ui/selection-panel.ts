import { PRESETS, presetIdSchema } from '@brush-and-seek/protocol';
import type { PresetId } from '@brush-and-seek/protocol';
import type { GameClient, ClientState } from '../client/game-client';

export class SelectionPanel {
  private state: ClientState | null = null;
  private previousPhase = '';
  private previousMatch: string | null = null;
  private appointmentKey = '';
  private readonly drafts = new Map<number, PresetId>();

  constructor(
    private readonly root: HTMLElement,
    private readonly client: GameClient,
  ) {
    root.className = 'selection-panel';
    root.innerHTML = `
      <section id="team-setup">
        <h2 id="teams-title" tabindex="-1" class="visually-hidden">Team sizes</h2><p data-testid="team-summary" id="team-summary" class="visually-hidden"></p>
        <form id="teams-form"><fieldset id="teams-controls" class="team-steppers"><div role="group" aria-label="Seekers"><button type="button" data-team="seekers" data-step="-1" aria-label="Fewer Seekers">−</button><span data-count="seekers"></span><button type="button" data-team="seekers" data-step="1" aria-label="More Seekers">+</button></div><div role="group" aria-label="Hiders"><button type="button" data-team="hiders" data-step="-1" aria-label="Fewer Hiders">−</button><span data-count="hiders"></span><button type="button" data-team="hiders" data-step="1" aria-label="More Hiders">+</button></div></fieldset></form>
        <p id="start-hint" class="muted"></p><button id="start-match" type="button" class="primary">Start match</button>
      </section>
      <section id="selection-stage" hidden>
        <h2 id="stage-title" tabindex="-1">Picture selection</h2><p id="self-role" data-testid="self-role"></p>
        <p id="selection-timer" aria-live="off"></p><p id="selection-message" role="status"></p>
        <form id="appointment-form" method="post" action="/api/v1/rooms" hidden>
          <fieldset id="appointment-controls"><legend>Image picker</legend><div id="picker-choices" class="radio-row"></div><button type="submit" class="secondary">Appoint picker</button></fieldset>
        </form>
        <div id="picker-controls" data-testid="picker-controls" hidden></div>
        <div id="selection-complete" hidden><p>Pictures locked. Hiders have 90 seconds to prepare.</p><ol id="locked-manifest" data-testid="locked-manifest"></ol></div>
      </section>`;
    const pickerControls = this.query('#picker-controls');
    for (let slot = 1; slot <= 4; slot++) {
      const form = document.createElement('form');
      form.method = 'post';
      form.action = '/api/v1/rooms';
      form.innerHTML = `<fieldset id="picture-${slot}"><legend>Picture ${slot}</legend><div class="preset-grid">${PRESETS.map(
        (preset) => `
        <div class="preset-option"><input class="choice-radio" type="radio" id="picture-${slot}-${preset.id}" name="preset" value="${preset.id}" required />
        <label for="picture-${slot}-${preset.id}"><img src="${preset.url}" alt="" width="${preset.width}" height="${preset.height}" loading="lazy" /><span>${preset.name}</span></label></div>`,
      ).join('')}</div>
        <p id="accepted-${slot}" class="muted">No picture accepted yet</p><button type="submit" class="secondary">Save picture ${slot}</button></fieldset>`;
      form.addEventListener('change', () => {
        const preset = presetIdSchema.safeParse(
          new FormData(form).get('preset'),
        );
        if (preset.success) this.drafts.set(slot, preset.data);
      });
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const preset = presetIdSchema.safeParse(
          new FormData(form).get('preset'),
        );
        if (!preset.success) {
          form.querySelector<HTMLInputElement>('input')?.focus();
          return;
        }
        void client.selectPreset(slot, preset.data);
      });
      pickerControls.append(form);
    }
    const confirm = document.createElement('button');
    confirm.id = 'confirm-pictures';
    confirm.type = 'button';
    confirm.className = 'primary';
    confirm.textContent = 'Confirm pictures';
    confirm.addEventListener('click', () => {
      void client.confirmPictures();
    });
    pickerControls.append(confirm);
    for (const button of this.root.querySelectorAll<HTMLButtonElement>(
      '[data-team]',
    ))
      button.addEventListener('click', () => {
        const room = this.state?.room;
        if (!room) return;
        const delta = Number(button.dataset.step);
        void client.configureTeams(
          room.seekerSlots + (button.dataset.team === 'seekers' ? delta : 0),
          room.hiderSlots + (button.dataset.team === 'hiders' ? delta : 0),
        );
      });
    this.query<HTMLFormElement>('#teams-form').addEventListener(
      'submit',
      (event) => event.preventDefault(),
    );
    this.query('#start-match').addEventListener('click', () => {
      void client.startMatch();
    });
    const appointment = this.query<HTMLFormElement>('#appointment-form');
    appointment.addEventListener('submit', (event) => {
      event.preventDefault();
      const selected = new FormData(appointment).get('picker');
      if (typeof selected === 'string' && selected)
        void client.appointPicker(selected);
    });
    client.subscribe((state) => this.render(state));
    setInterval(() => this.tick(), 1000);
  }

  private query<T extends HTMLElement = HTMLElement>(selector: string): T {
    const element = this.root.querySelector<T>(selector);
    if (!element) throw new Error(`Missing selection control: ${selector}`);
    return element;
  }

  private render(state: ClientState): void {
    this.state = state;
    const { room, view } = state;
    this.root.hidden =
      room === null || ['settling', 'reveal', 'complete'].includes(room.phase);
    if (!room) {
      this.previousPhase = '';
      this.previousMatch = null;
      this.drafts.clear();
      return;
    }
    if (this.previousMatch !== room.matchId) {
      this.drafts.clear();
      this.previousMatch = room.matchId;
    }
    const host = room.hostPlayerId === room.selfId;
    const busy = state.connection !== 'connected' || state.controlPending;
    const inLobby = room.phase === 'lobby';
    this.query('#team-setup').hidden = !inLobby;
    this.query('#selection-stage').hidden = inLobby;
    this.query<HTMLFieldSetElement>('#teams-controls').disabled = !host || busy;
    this.query('#team-summary').textContent =
      `${room.seekerSlots} Seeker${room.seekerSlots === 1 ? '' : 's'} · ${room.hiderSlots} Hider${room.hiderSlots === 1 ? '' : 's'}`;
    this.query('[data-count="seekers"]').textContent =
      room.seekerSlots + (room.seekerSlots === 1 ? ' Seeker' : ' Seekers');
    this.query('[data-count="hiders"]').textContent =
      room.hiderSlots + (room.hiderSlots === 1 ? ' Hider' : ' Hiders');
    for (const button of this.root.querySelectorAll<HTMLButtonElement>(
      '[data-team]',
    )) {
      const count =
        button.dataset.team === 'seekers' ? room.seekerSlots : room.hiderSlots;
      button.disabled =
        Number(button.dataset.step) < 0
          ? count <= 1
          : count >= (button.dataset.team === 'seekers' ? 2 : 4);
    }
    const ready =
      room.players.length === room.seekerSlots + room.hiderSlots &&
      room.players.every((player) => player.connected);
    this.query<HTMLButtonElement>('#start-match').disabled =
      !host || busy || !ready;
    this.query('#start-hint').textContent = !host
      ? 'The Lobby Host configures and starts the match.'
      : ready
        ? 'Everyone is connected. Ready to draw roles.'
        : `Connect exactly ${room.seekerSlots + room.hiderSlots} players to start.`;
    const phaseTitle =
      room.phase === 'hiding'
        ? 'Pictures locked'
        : room.phase === 'appointment_wait' || room.phase === 'selection_wait'
          ? 'Waiting for a Seeker'
          : 'Picture selection';
    this.query('#stage-title').textContent = phaseTitle;
    const role = view?.assignments.find(
      (assignment) => assignment.playerId === room.selfId,
    )?.role;
    this.query('#self-role').textContent = role
      ? `You are a ${role === 'seeker' ? 'Seeker' : 'Hider'}.`
      : 'Drawing roles…';
    if (role) {
      const target = this.query('#self-role');
      const text = target.textContent;
      target.innerHTML = `<i class="emblem ${role === 'seeker' ? 'eye' : 'brush'}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="${role === 'seeker' ? 'M2 12Q12-3 22 12Q12 27 2 12ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0' : 'M14 4 5 15l4 4L20 8q3-4 0-5t-6 1M5 15q-5 0-4 7 6 1 8-3'}"/></svg></i>`;
      target.append(document.createTextNode(text ?? ''));
    }
    if (room.phase === 'selection' && !view?.pickerId)
      this.query('#stage-title').textContent = 'Choose an image picker';
    const pickerName = room.players.find(
      (player) => player.playerId === view?.pickerId,
    )?.displayName;
    this.query('#selection-message').textContent =
      room.phase === 'hiding'
        ? 'All four pictures are locked for this match.'
        : room.phase === 'selection_wait'
          ? 'All four pictures are locked. A Seeker must return before the original grace deadline.'
          : room.phase === 'appointment_wait'
            ? 'No Seeker is connected. Waiting for a Seeker to return before the original deadline.'
            : view?.pickerId
              ? `${pickerName ?? 'The picker'} is choosing pictures. ${view.filledSlots.length} of 4 accepted.`
              : 'The Host can appoint a connected Seeker. Otherwise the server appoints one at the deadline.';
    const appointment = room.phase === 'selection' && !view?.pickerId && host;
    this.query('#appointment-form').hidden = !appointment;
    const seekers =
      view?.assignments.filter((assignment) => assignment.role === 'seeker') ??
      [];
    const key = JSON.stringify(
      seekers.map((assignment) => ({
        id: assignment.playerId,
        connected: room.players.find(
          (player) => player.playerId === assignment.playerId,
        )?.connected,
      })),
    );
    if (key !== this.appointmentKey) {
      this.appointmentKey = key;
      const choices = this.query('#picker-choices');
      choices.replaceChildren();
      let checked = false;
      for (const assignment of seekers) {
        const player = room.players.find(
          (candidate) => candidate.playerId === assignment.playerId,
        );
        const label = document.createElement('label'),
          input = document.createElement('input');
        input.type = 'radio';
        input.name = 'picker';
        input.value = assignment.playerId;
        input.disabled = !player?.connected;
        input.checked = !checked && !!player?.connected;
        if (input.checked) checked = true;
        label.append(
          input,
          document.createTextNode(player?.displayName ?? 'Seeker'),
        );
        choices.append(label);
      }
    }
    this.query<HTMLFieldSetElement>('#appointment-controls').disabled = busy;
    const picker = room.phase === 'selection' && view?.pickerId === room.selfId;
    if (!picker) this.drafts.clear();
    this.query('#picker-controls').hidden = !picker;
    for (let slot = 1; slot <= 4; slot++) {
      this.query<HTMLFieldSetElement>(`#picture-${slot}`).disabled =
        !picker || busy;
      const accepted = PRESETS.find(
        (preset) =>
          preset.url ===
          view?.pictures.find((picture) => picture.slot === slot)?.url,
      );
      if (accepted?.id === this.drafts.get(slot)) this.drafts.delete(slot);
      const chosen = this.drafts.get(slot) ?? accepted?.id;
      for (const input of this.root.querySelectorAll<HTMLInputElement>(
        `#picture-${slot} input`,
      ))
        input.checked = input.value === chosen;
      this.query(`#accepted-${slot}`).textContent = accepted
        ? `Accepted: ${accepted.name}`
        : 'No picture accepted yet';
    }
    this.query<HTMLButtonElement>('#confirm-pictures').disabled =
      busy || view?.filledSlots.length !== 4;
    this.query('#selection-complete').hidden = room.phase !== 'hiding';
    if (room.phase === 'hiding') {
      this.query('#locked-manifest').replaceChildren(
        ...(view?.pictures ?? []).map((picture) => {
          const item = document.createElement('li');
          const preset = PRESETS.find((entry) => entry.url === picture.url);
          item.textContent = `Picture ${picture.slot}: ${preset?.name ?? 'Preset'}`;
          return item;
        }),
      );
    }
    if (this.previousPhase && this.previousPhase !== room.phase)
      this.query(inLobby ? '#teams-title' : '#stage-title').focus();
    this.previousPhase = room.phase;
    this.tick();
  }

  private tick(): void {
    const view = this.state?.view;
    if (
      !view ||
      view.room.phase === 'lobby' ||
      view.room.phase === 'hiding' ||
      view.deadlineAt === null
    ) {
      this.query('#selection-timer').textContent = '';
      return;
    }
    const seconds = Math.max(
      0,
      Math.ceil((view.deadlineAt - this.client.serverNow()) / 1000),
    );
    const label =
      view.room.phase === 'appointment_wait' ||
      view.room.phase === 'selection_wait'
        ? 'Seeker return'
        : view.pickerId
          ? 'Picture selection'
          : 'Picker appointment';
    this.query('#selection-timer').textContent =
      `${label}: ${seconds}s remaining`;
  }
}
