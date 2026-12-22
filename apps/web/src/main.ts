import { GameplayPanel } from './ui/gameplay-panel';
import { GameClient } from './client/game-client';
import { HttpRoomTransport } from './transport/room-transport';
import { roomIdSchema } from '@brush-and-seek/protocol';
import './style.css';
import { SelectionPanel } from './ui/selection-panel';

function element<T extends HTMLElement>(selector: string): T {
  const found = document.querySelector<T>(selector);
  if (!found) throw new Error(`Missing UI element: ${selector}`);
  return found;
}

element('#app').innerHTML = `
  <header><a class="wordmark" href="/" aria-label="Brush and Seek home"><span class="mark" aria-hidden="true">b<span>&</span>s</span>Brush & Seek</a><span class="edition">A little game of hiding in plain sight</span></header>
  <section id="welcome" class="welcome">
    <div class="intro"><p class="eyebrow">A sketchbook for friends</p><h1>A brush of color.<br>A place to hide.</h1><p class="lede">Blend into a picture. Look a little closer.<br>Gather your people for Brush & Seek.</p><div class="art" aria-hidden="true"><div class="frame"><span class="sun"></span><span class="hill back"></span><span class="hill front"></span><span class="figure"></span></div><p>Can you see me?</p></div></div>
    <div class="paper"><p class="eyebrow">It starts with your people</p><h2 id="form-title">Make yourself at home</h2><p class="muted">Create a Lobby or join a friend with their room code.</p>
      <form id="guest-form" method="post" action="/api/v1/rooms" aria-labelledby="form-title" novalidate>
        <div class="field"><label for="display-name">Your name</label><input id="display-name" name="displayName" autocomplete="nickname" maxlength="24" required aria-describedby="name-help" /><small id="name-help">Required. 1–24 characters. Thai names are welcome.</small></div>
        <button id="create" type="submit" class="primary">Create a Lobby <span aria-hidden="true">↗</span></button>
        <div class="divider"><span>or meet your friends</span></div>
        <div class="field"><label for="room-code">Room code</label><input id="room-code" name="roomId" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" minlength="4" maxlength="32" pattern="[A-Z0-9]{4,32}" aria-describedby="code-help" /><small id="code-help">Ask your friend for their room code.</small></div>
        <button id="join" type="submit" class="secondary">Join a Lobby</button>
      </form>
      <p class="footnote">No account needed. Your browser keeps your seat.</p>
    </div>
  </section>
  <section id="lobby" class="lobby paper" hidden aria-labelledby="lobby-title">
    <p class="eyebrow">Everyone starts here</p><div class="lobby-heading"><h1 id="lobby-title" tabindex="-1">Your Lobby</h1><span id="connection" role="status"></span></div>
    <div class="invite"><div><span class="muted">Room code</span><strong data-testid="room-code" id="lobby-code"></strong></div><button id="copy" type="button" class="secondary">Copy room code</button></div>
    <p id="roster-summary" class="muted"></p><ul id="roster" data-testid="roster" aria-label="Lobby players"></ul>
    <div id="selection-panel"></div><section id="gameplay-panel" hidden></section>
    <button id="leave" type="button" class="secondary">Leave Lobby</button>
    <a href="/" class="home-link">Back to home</a>
  </section>
  <p id="session-announcement" role="status" class="visually-hidden"></p>
  <aside id="session-banner" data-testid="session-banner" class="session-banner" hidden>
    <h2 id="session-heading"></h2><p id="session-countdown" aria-live="off"></p>
    <button id="stay" type="button" class="secondary">Stay Connected</button>
  </aside>
  <div class="feedback"><p id="error" role="alert" hidden></p><p id="status" role="status"></p><button id="resume" type="button" class="secondary" hidden>Resume here</button><a id="return-home" href="/" hidden>Return to home</a></div>
  <footer>A little camouflage. A lot of imagination.</footer>`;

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
  document.body.classList.toggle(
    'finishing',
    !!room && ['settling', 'reveal', 'complete'].includes(room.phase),
  );
  const busy = state.connection === 'connecting';
  create.disabled = busy;
  join.disabled = busy;
  codeInput.disabled = false;
  error.textContent = state.error;
  error.hidden = !state.error;
  error.tabIndex = -1;
  element('#resume').hidden = state.connection !== 'replaced';
  element('#return-home').hidden =
    state.connection !== 'replaced' && state.connection !== 'expired';
  welcome.hidden = room !== null || state.connection === 'replaced';
  lobbyPanel.hidden = room === null;
  document.title = room ? 'Your Lobby · Brush & Seek' : 'Brush & Seek';
  leave.hidden = room !== null && room.phase !== 'lobby';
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
  const roster = element('#roster');
  roster.replaceChildren(
    ...room.players.map((player, index) => {
      const item = document.createElement('li');
      const avatar = document.createElement('span');
      avatar.className = `avatar tone-${index % 4}`;
      avatar.textContent = [...player.displayName][0] ?? '?';
      avatar.setAttribute('aria-hidden', 'true');
      const identity = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = player.displayName;
      const detail = document.createElement('small');
      detail.textContent =
        [
          player.playerId === room.selfId ? 'You' : null,
          player.playerId === room.hostPlayerId ? 'Lobby Host' : null,
        ]
          .filter(Boolean)
          .join(' · ') || 'Guest';
      identity.append(name, detail);
      const presence = document.createElement('span');
      presence.className = player.connected ? 'presence online' : 'presence';
      presence.textContent = player.connected ? 'Connected' : 'Disconnected';
      item.append(avatar, identity, presence);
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
