import { PRESETS, featuresSchema } from '@brush-and-seek/protocol';
const presetMatches = (url: string, id: string) =>
  url.endsWith('/' + id + '.png') || url.endsWith('/' + id + '.svg');
import type { GameClient, ClientState } from '../client/game-client';

// Chromium may embed the sRGB canvas profile in its WebP. Send only pixel data.
async function withoutCanvasProfile(blob: Blob): Promise<Blob> {
  const bytes = new DataView(await blob.arrayBuffer());
  if (
    bytes.byteLength < 38 ||
    bytes.getUint32(12) !== 0x56503858 /* VP8X */ ||
    bytes.getUint32(30) !== 0x49434350 /* ICCP */
  )
    return blob;
  const length = bytes.getUint32(34, true);
  const end = 38 + length + (length & 1);
  if (end >= bytes.byteLength) throw Error('Could not prepare this picture.');
  bytes.setUint8(20, bytes.getUint8(20) & ~0x20);
  bytes.setUint32(4, bytes.byteLength - end + 30 - 8, true);
  return new Blob([bytes.buffer.slice(0, 30), blob.slice(end)], {
    type: blob.type,
  });
}

export class SelectionPanel {
  private state: ClientState | null = null;
  private previousPhase = '';
  private previousMatch: string | null = null;
  private appointmentKey = '';
  private uploadsEnabled = false;
  private uploadKey = '';
  private preparingUpload = false;

  constructor(
    private readonly root: HTMLElement,
    private readonly client: GameClient,
  ) {
    root.className = 'selection-panel';
    root.innerHTML = `
      <section id="team-setup">
        <h2 id="teams-title" tabindex="-1" class="visually-hidden">Team sizes</h2><p data-testid="team-summary" id="team-summary" class="visually-hidden"></p>
        <form id="teams-form"><fieldset id="teams-controls" class="team-steppers"><div role="group" aria-label="Seekers"><button type="button" data-team="seekers" data-step="-1" aria-label="Fewer Seekers">−</button><span data-count="seekers"></span><button type="button" data-team="seekers" data-step="1" aria-label="More Seekers">+</button></div><div role="group" aria-label="Hiders"><button type="button" data-team="hiders" data-step="-1" aria-label="Fewer Hiders">−</button><span data-count="hiders"></span><button type="button" data-team="hiders" data-step="1" aria-label="More Hiders">+</button></div></fieldset>
          <fieldset id="round-timers"><legend class="visually-hidden">Round timers</legend>
            <label>Hiding time<select id="hiding-time"></select></label>
            <label>Search time<select id="search-time"></select></label>
          </fieldset></form>
        <p id="start-hint" class="muted"></p><button id="start-match" type="button" class="primary">Start match</button>
      </section>
      <section id="selection-stage" hidden>
        <h2 id="stage-title" tabindex="-1">Picture selection</h2><p id="self-role" data-testid="self-role"></p>
        <p id="selection-timer" aria-live="off"></p><p id="selection-message" role="status"></p>
        <form id="appointment-form" method="post" action="/api/v1/rooms" hidden>
          <fieldset id="appointment-controls"><legend>Image picker</legend><div id="picker-choices" class="radio-row"></div><button type="submit" class="secondary">Appoint picker</button></fieldset>
        </form>
        <div id="picker-controls" data-testid="picker-controls" hidden></div>
        <div id="selection-complete" hidden><p>Pictures locked. Hiders have <span id="hiding-seconds">90</span> seconds to prepare.</p><ol id="locked-manifest" data-testid="locked-manifest"></ol></div>
      </section>`;
    const pickerControls = this.query('#picker-controls');
    pickerControls.innerHTML =
      '<div class="preset-gallery grid" role="group" aria-label="Preset gallery">' +
      PRESETS.map(
        (p) =>
          '<button type="button" class="scene" data-preset="' +
          p.id +
          '" aria-label="' +
          p.name +
          '" aria-pressed="false"><img src="' +
          p.url +
          '" alt="" width="' +
          p.width +
          '" height="' +
          p.height +
          '"><span>' +
          p.name +
          '</span></button>',
      ).join('') +
      '</div>';
    for (const p of PRESETS)
      this.query<HTMLButtonElement>(
        '[data-preset="' + p.id + '"]',
      ).addEventListener('click', () => {
        const view = this.state?.view;
        if (!view) return;
        const accepted = view.pictures.find((picture) =>
          presetMatches(picture.url, p.id),
        );
        if (accepted) {
          void client.clearPicture(accepted.slot);
          return;
        }
        const slot = [1, 2, 3, 4].find((n) => !view.filledSlots.includes(n));
        if (slot) void client.selectPreset(slot, p.id);
      });
    const confirm = document.createElement('button');
    confirm.id = 'confirm-pictures';
    confirm.type = 'button';
    confirm.className = 'primary';
    confirm.textContent = 'Confirm pictures';
    confirm.setAttribute('aria-label', 'Confirm pictures');
    confirm.addEventListener('click', () => {
      void client.confirmPictures();
    });
    pickerControls.append(confirm);
    const uploadControls = document.createElement('div');
    uploadControls.innerHTML =
      '<label>Custom picture slot <select data-upload-slot aria-label="Custom picture slot"><option>1</option><option>2</option><option>3</option><option>4</option></select></label><label>Upload picture <input type="file" data-upload accept="image/*" aria-label="Upload picture" disabled></label><p class="muted" data-upload-hint>Custom pictures unavailable.</p><div data-upload-previews class="grid preset-gallery"></div>';
    pickerControls.append(uploadControls, confirm);
    const upload = this.query<HTMLInputElement>('[data-upload]');
    upload.addEventListener('change', async () => {
      const file = upload.files?.[0];
      if (!file) return;
      if (this.preparingUpload) return;
      const matchId = this.state?.room?.matchId;
      this.preparingUpload = true;
      if (this.state) this.render(this.state);
      let image: ImageBitmap | null = null;
      upload.setCustomValidity('');
      try {
        if (file.size > 10 * 1048576)
          throw Error('Choose an image smaller than 10 MiB.');
        image = await createImageBitmap(file);
        const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas
          .getContext('2d')!
          .drawImage(image, 0, 0, canvas.width, canvas.height);
        let blob: Blob | null = null;
        for (const quality of [0.9, 0.75, 0.6, 0.45]) {
          blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, 'image/webp', quality),
          );
          if (blob && blob.size <= 500000) break;
        }
        if (!blob || blob.type !== 'image/webp' || blob.size > 1048576)
          throw Error('Choose a smaller image.');
        const picture = await withoutCanvasProfile(blob);
        if (
          this.state?.room?.matchId !== matchId ||
          this.state?.room?.phase !== 'selection'
        )
          throw Error('Selection changed. Choose the picture again.');
        await client.uploadPicture(
          Number(this.query<HTMLSelectElement>('[data-upload-slot]').value),
          picture,
        );
      } catch (error) {
        upload.setCustomValidity(
          error instanceof Error
            ? error.message
            : 'Could not prepare this picture.',
        );
        upload.reportValidity();
      } finally {
        image?.close();
        upload.value = '';
        this.preparingUpload = false;
        if (this.state) this.render(this.state);
      }
    });
    void fetch('/api/v1/config')
      .then((r) => r.json())
      .then((data: unknown) => {
        this.uploadsEnabled = featuresSchema.parse(data).uploadsEnabled;
        if (this.state) this.render(this.state);
      })
      .catch(() => {});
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
    const hiding = this.query<HTMLSelectElement>('#hiding-time');
    const search = this.query<HTMLSelectElement>('#search-time');
    for (const select of [hiding, search]) {
      for (let seconds = 30; seconds <= 180; seconds += 30) {
        select.add(
          new Option(
            Math.floor(seconds / 60) + (seconds % 60 ? ':30' : ':00'),
            String(seconds * 1000),
          ),
        );
      }
      select.addEventListener('change', () => {
        const room = this.state?.room;
        if (room)
          void client.configureTeams(room.seekerSlots, room.hiderSlots, {
            hidingMs: Number(hiding.value),
            searchMs: Number(search.value),
          });
      });
    }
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
      room === null ||
      !['lobby', 'selection', 'appointment_wait', 'selection_wait'].includes(
        room.phase,
      );
    if (
      room &&
      this.root.hidden &&
      this.previousPhase === room.phase &&
      this.previousMatch === room.matchId &&
      view?.room.phase === room.phase &&
      (room.phase !== 'hiding' ||
        this.query('#locked-manifest').childElementCount === 4)
    )
      return;
    if (!room) {
      this.query('[data-upload-previews]').replaceChildren();
      this.uploadKey = '';
      this.previousPhase = '';
      this.previousMatch = null;
      return;
    }
    if (this.previousMatch !== room.matchId) {
      this.previousMatch = room.matchId;
    }
    const host = room.hostPlayerId === room.selfId;
    const busy =
      state.connection !== 'connected' ||
      state.controlPending ||
      this.preparingUpload;
    const inLobby = room.phase === 'lobby';
    this.query('#team-setup').hidden = !inLobby;
    this.query('#selection-stage').hidden = inLobby;
    this.query<HTMLFieldSetElement>('#teams-controls').disabled = !host || busy;
    this.query<HTMLFieldSetElement>('#round-timers').disabled = !host || busy;
    const { hidingMs, searchMs } = room.timers ?? {
      hidingMs: 90000,
      searchMs: 120000,
    };
    this.query<HTMLSelectElement>('#hiding-time').value = String(hidingMs);
    this.query<HTMLSelectElement>('#search-time').value = String(searchMs);
    this.query('#hiding-seconds').textContent = String(hidingMs / 1000);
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
    this.query('#picker-controls').hidden = !picker;
    for (const p of PRESETS) {
      const button = this.query<HTMLButtonElement>(
        '[data-preset="' + p.id + '"]',
      );
      const accepted = view?.pictures.find((picture) =>
        presetMatches(picture.url, p.id),
      );
      button.disabled = !picker || busy;
      button.setAttribute('aria-pressed', String(!!accepted));
      button.classList.toggle('active', !!accepted);
      button.querySelector('span')!.textContent =
        (accepted ? accepted.slot + ' · ' : '') + p.name;
    }
    this.root.parentElement?.classList.toggle('picker-mode', !!picker);
    this.query<HTMLInputElement>('[data-upload]').disabled =
      !this.uploadsEnabled || !picker || busy;
    this.query<HTMLSelectElement>('[data-upload-slot]').disabled =
      !this.uploadsEnabled || !picker || busy;
    this.query('[data-upload-hint]').textContent = this.uploadsEnabled
      ? 'Only share pictures suitable for everyone in the room. Other players can keep copies.'
      : 'Custom pictures unavailable.';
    const uploads = (picker ? (view?.pictures ?? []) : []).filter(
      (p) => p.kind === 'upload',
    );
    const previewKey = JSON.stringify(uploads.map((p) => p.url));
    if (this.uploadKey !== previewKey) {
      this.uploadKey = previewKey;
      this.query('[data-upload-previews]').replaceChildren(
        ...uploads.map((p) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'scene';
          const image = document.createElement('img');
          image.src = p.url;
          image.alt = '';
          const caption = document.createElement('span');
          caption.textContent = 'Picture ' + p.slot + ' · Remove';
          button.append(image, caption);
          button.addEventListener(
            'click',
            () => void this.client.clearPicture(p.slot),
          );
          return button;
        }),
      );
    }
    for (const button of this.root.querySelectorAll<HTMLButtonElement>(
      '[data-upload-previews] button',
    ))
      button.disabled = busy || !picker;

    if (picker)
      this.query('#selection-message').textContent =
        'You’re the Seeker and image picker. Tap in play order. Empty slots fill at timeout.';
    if (!inLobby && room.phase === 'selection' && view?.pickerId)
      this.query('#stage-title').textContent = picker
        ? 'Pick four pictures'
        : role === 'hider'
          ? 'You’re a Hider'
          : 'You’re a Seeker';
    this.query<HTMLButtonElement>('#confirm-pictures').disabled =
      busy || view?.filledSlots.length !== 4;
    this.query<HTMLButtonElement>('#confirm-pictures').textContent =
      'Confirm pictures · ' + (view?.filledSlots.length ?? 0) + '/4';
    this.query('#selection-complete').hidden = room.phase !== 'hiding';
    if (room.phase === 'hiding') {
      this.query('#locked-manifest').replaceChildren(
        ...(view?.pictures ?? []).map((picture) => {
          const item = document.createElement('li');
          const preset = PRESETS.find((entry) => entry.url === picture.url);
          item.textContent = `Picture ${picture.slot}: ${preset?.name ?? 'Custom picture'}`;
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
      `${label}: ${seconds}s remaining` +
      (view.room.phase === 'selection' && view.graceUntil !== null
        ? ` · Picker return: ${Math.max(0, Math.ceil((view.graceUntil - this.client.serverNow()) / 1000))}s remaining`
        : '');
  }
}
