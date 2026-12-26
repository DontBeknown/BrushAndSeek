import { recoveryContent } from './ui/recovery-panel';
import { entryMarkup, mountEntry } from './ui/entry-view';
import { GameplayPanel } from './ui/gameplay-panel';
import { GameClient } from './client/game-client';
import { HttpRoomTransport } from './transport/room-transport';
import { roomIdSchema } from '@brush-and-seek/protocol';
import './style.css';
import './entry.css';
import './lobby.css';
import './selection.css';
import './gameplay.css';
import './results.css';
import './recovery.css';

import { SelectionPanel } from './ui/selection-panel';

function element<T extends HTMLElement>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing UI element: ${selector}`);
  return found;
}

element('#app').innerHTML = `
${entryMarkup}
  <section id="lobby" class="lobby panel stack lobby-sheet" hidden aria-labelledby="lobby-title">
    <div class="lobby-heading lobby-only"><h1 id="lobby-title" tabindex="-1" aria-label="Your Lobby">Lobby</h1><span id="connection" role="status"></span></div>
    <div class="invite row lobby-only"><div><span class="muted">Room · </span><strong data-testid="room-code" id="lobby-code"></strong></div><button id="copy" type="button" class="secondary" aria-label="Copy code"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M9 9h12v12H9zM15 5V3H3v12h2"/></svg>Copy code</button></div>
    <p id="roster-summary" class="visually-hidden lobby-only"></p><ul class="lobby-only" id="roster" data-testid="roster" aria-label="Lobby players"></ul>
    <div id="selection-panel"></div><section id="gameplay-panel" hidden></section>
    <button id="leave" type="button" class="secondary">Leave Lobby</button>
    <a href="/" class="home-link lobby-only">Back to home</a>
  </section>
  <p id="session-announcement" role="status" class="visually-hidden"></p>
  <aside id="session-banner" data-testid="session-banner" class="session-banner" hidden>
    <h2 id="session-heading"></h2><p id="session-countdown" aria-live="off"></p>
    <button id="stay" type="button" class="secondary">Stay Connected</button>
  </aside>
  <div class="feedback"><i id="recovery-emblem" class="emblem" aria-hidden="true" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M10 14l4-4M8 16l-1 1a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0M16 8l1-1a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0"/></svg></i><h1 id="recovery-title" tabindex="-1" hidden></h1><p id="recovery-copy" hidden></p><p id="error" role="alert" hidden></p><p id="status" role="status"></p><button id="resume" type="button" class="secondary" hidden>Resume here</button><button id="retry-connection" type="button" hidden>Retry now</button><button id="retry-entry" type="button" hidden>Try again</button><a id="return-home" href="/" hidden>Return to home</a></div>
  <footer>A little camouflage. A lot of imagination.</footer>`;

const entry = mountEntry(element('#app'));
const client = new GameClient(new HttpRoomTransport());
new GameplayPanel(element('#gameplay-panel'), client);
const form = element<HTMLFormElement>('#guest-form');
const nameInput = element<HTMLInputElement>('#display-name');
const codeInput = element<HTMLInputElement>('#room-code');
const error = element('#error');
const status = element('#status');
const welcome = element('#welcome');
const lobbyPanel = element('#lobby');
const create = element<HTMLButtonElement>('#create');
const join = element<HTMLButtonElement>('#join');
let currentRoomId: string | null = new URL(location.href).searchParams.get(
  'room',
);
let hadRoom = false;
let warningKey = '';
let recoveryKey = '';
const stay = element<HTMLButtonElement>('#stay');
const leave = element<HTMLButtonElement>('#leave');
function renderSession(): void {
  const display = client.sessionDisplay();
  element('#session-banner').hidden = display === null;
  if (!display) {
    warningKey = '';
    element('#session-announcement').textContent = '';
    return;
  }
  const format = (seconds: number) =>
    `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const heading = display.idleWarning
    ? 'Still playing?'
    : 'Your session is ending';
  element('#session-heading').textContent = heading;
  element('#session-countdown').textContent =
    display.secondsLeft === 0
      ? 'Waiting for the server to confirm session expiry.'
      : display.idleWarning
        ? `Your connection expires in ${format(display.secondsLeft)}. Stay Connected extends the idle timer.${display.absoluteWarning ? ` Your session ends in ${format(display.absoluteSecondsLeft)} regardless of activity.` : ''}`
        : `Your session ends in ${format(display.secondsLeft)}. This deadline cannot be extended.`;
  stay.hidden = !display.idleWarning;
  stay.disabled = !display.canConfirm;
  if (warningKey !== display.key) {
    warningKey = display.key;
    element('#session-announcement').textContent =
      `${heading}. ${element('#session-countdown').textContent}`;
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const joining = event.submitter === join;
  nameInput.setCustomValidity(
    nameInput.value.trim() ? '' : 'Enter a display name.',
  );
  codeInput.required = joining;
  codeInput.disabled = !joining;
  const valid = form.reportValidity();
  codeInput.disabled = false;
  if (!valid) return;
  void (async () => {
    const seat = joining
      ? await client.joinLobby(codeInput.value, nameInput.value)
      : await client.createLobby(nameInput.value);
    if (seat) {
      currentRoomId = seat.roomId;
      history.replaceState(
        null,
        '',
        `/?room=${encodeURIComponent(seat.roomId)}`,
      );
    } else {
      error.focus();
    }
  })();
});
nameInput.addEventListener('input', () => {
  nameInput.setCustomValidity('');
});
codeInput.addEventListener('input', () => {
  codeInput.value = codeInput.value.toUpperCase().replaceAll(' ', '');
});

client.subscribe((state) => {
  const room = state.room;
  const recovery = recoveryContent(state, !!currentRoomId);
  document.body.classList.toggle('recovery-screen', !!recovery);
  document.body.dataset.phase = room?.phase ?? 'home';
  const role = state.view?.assignments.find(
    (a) => a.playerId === room?.selfId,
  )?.role;
  const waiting =
    !!room &&
    ((role === 'seeker' &&
      (['hiding', 'loading'].includes(room.phase) ||
        (room.phase === 'search' &&
          !state.view?.readyIds.includes(room.selfId)))) ||
      (role === 'hider' &&
        (room.phase === 'loading' ||
          (room.phase === 'search' &&
            !!state.view?.caughtIds.includes(room.selfId)))));
  document.body.classList.toggle('waiting-screen', waiting);
  document.body.classList.toggle('seeker-screen', role === 'seeker');
  document.body.classList.toggle(
    'game-screen',
    !!room &&
      !recovery &&
      !waiting &&
      ((role === 'hider' && ['hiding', 'search'].includes(room.phase)) ||
        (role === 'seeker' && room.phase === 'search')),
  );
  document.body.classList.toggle(
    'sheet-screen',
    !!recovery ||
      (!!room &&
        (['lobby', 'selection', 'appointment_wait', 'selection_wait'].includes(
          room.phase,
        ) ||
          waiting)),
  );
  document.body.classList.toggle(
    'finishing',
    !!room &&
      !recovery &&
      ['settling', 'reveal', 'complete'].includes(room.phase),
  );
  const busy = state.connection === 'connecting';
  create.disabled = busy;
  join.disabled = busy;
  codeInput.disabled = false;
  error.textContent = state.error;
  error.hidden = !state.error;
  error.tabIndex = -1;
  element('#resume').hidden = state.connection !== 'replaced';
  element('#return-home').hidden = !recovery;
  welcome.hidden = room !== null || !!recovery;
  entry.render(!welcome.hidden);
  lobbyPanel.hidden = room === null || !!recovery;
  document.title = room ? 'Your Lobby · Brush & Seek' : 'Brush & Seek';
  leave.hidden = room !== null && room.phase !== 'lobby';
  for (const id of ['recovery-title', 'recovery-copy', 'recovery-emblem'])
    element('#' + id).hidden = !recovery;
  element('#retry-connection').hidden = !recovery?.retry;
  element('#retry-entry').hidden = !recovery || state.connection !== 'idle';
  if (recovery) {
    element('#recovery-title').textContent = recovery.title;
    element('#recovery-copy').textContent = recovery.copy;
    element('#recovery-copy').hidden = state.connection === 'idle';
    error.classList.toggle('visually-hidden', state.connection !== 'idle');
    if (recoveryKey !== recovery.title) element('#recovery-title').focus();
  } else error.classList.remove('visually-hidden');
  recoveryKey = recovery?.title ?? '';
  renderSession();
  status.textContent = busy
    ? 'Opening your Lobby…'
    : state.connection === 'reconnecting'
      ? 'Connection interrupted. Reconnecting…'
      : '';
  if (!room) {
    hadRoom = false;
    return;
  }
  element('#lobby-code').textContent = room.roomId;
  element('#connection').textContent =
    state.connection === 'connected' ? 'Connected' : 'Reconnecting…';
  element('#roster-summary').textContent =
    `${room.players.length} of 6 seats · Your place is saved in this browser`;
  if (room.phase !== 'lobby') return;
  const roster = element('#roster');
  roster.replaceChildren(
    ...room.players.map((player, index) => {
      const item = document.createElement('li');
      const avatar = document.createElement('span');
      avatar.className = `avatar tone-${index % 4}`;
      avatar.textContent = '';
      avatar.setAttribute('aria-hidden', 'true');
      const identity = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent =
        player.displayName + (player.playerId === room.selfId ? ' (you)' : '');
      const detail = document.createElement('small');
      detail.textContent =
        player.playerId === room.hostPlayerId ? 'Host · ' : '';
      identity.append(name, detail);
      const presence = document.createElement('span');
      presence.className = player.connected ? 'presence online' : 'presence';
      presence.textContent = player.connected ? 'Connected' : 'Disconnected';
      detail.append(presence);
      item.append(avatar, identity);
      return item;
    }),
  );
  if (!hadRoom) {
    element('#lobby-title').focus();
    hadRoom = true;
  }
});

new SelectionPanel(element('#selection-panel'), client);

element('#copy').addEventListener('click', () => {
  if (!currentRoomId) return;
  void navigator.clipboard
    .writeText(currentRoomId)
    .then(() => {
      status.textContent = 'Room code copied. Send it to a friend.';
    })
    .catch(() => {
      status.textContent = 'Select the room code above to copy it.';
    });
});
element('#retry-connection').addEventListener('click', () => {
  if (currentRoomId) client.resume(currentRoomId);
});
element('#retry-entry').addEventListener('click', () => {
  client.dismissError();
  nameInput.focus();
});
element('#resume').addEventListener('click', () => {
  if (currentRoomId) client.resume(currentRoomId);
});
stay.addEventListener('click', () => client.confirmPresence());
leave.addEventListener('click', () => {
  leave.disabled = true;
  void client.leaveLobby().then((left) => {
    if (left) {
      currentRoomId = null;
      history.replaceState(null, '', '/');
      nameInput.focus();
    }
    leave.disabled = false;
  });
});
setInterval(renderSession, 1000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    client.syncClock();
    renderSession();
  }
});
window.addEventListener('pagehide', () => client.disconnect());
window.addEventListener('pageshow', (event) => {
  if (event.persisted && currentRoomId) client.resume(currentRoomId);
});
if (currentRoomId && roomIdSchema.safeParse(currentRoomId).success) {
  codeInput.value = currentRoomId;
  client.resume(currentRoomId);
}
