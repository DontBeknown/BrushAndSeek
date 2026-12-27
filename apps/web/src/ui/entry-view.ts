export const entryMarkup = `
<header class="app-header"><a href="/" class="round" aria-label="Home"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 11 12 3l10 8M5 10v11h14V10"/></svg></a><button type="button" class="round" data-sound aria-label="Enable sound" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 4q8 8 0 16"/></svg></button><button type="button" class="round" data-menu aria-label="Menu" aria-description="Horror settings and help"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 5h18M3 12h18M3 19h18"/></svg></button></header>
<section id="welcome" role="main">
  <div id="home" class="stack"><img src="/sketchbook/mark.png" alt="Brush & Seek"><button type="button" data-entry="create" class="big primary">Create room</button><button type="button" data-entry="join" class="big">Join room</button><button type="button" data-help class="help">How to play</button></div>
  <section id="entry-form" class="panel stack" hidden><h1 id="form-title">Create a room</h1><form id="guest-form" method="post" action="/api/v1/rooms" aria-labelledby="form-title" novalidate>
    <label>Display name<input id="display-name" name="displayName" aria-label="Your name" autocomplete="nickname" maxlength="24" required placeholder="Your nickname"></label>
    <label data-room-field hidden>Room code<input id="room-code" name="roomId" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" minlength="4" maxlength="32" pattern="[A-Z0-9]{4,32}" placeholder="Enter code"></label>
    <p data-create-hint>Invite your friends and set the team sizes in the Lobby.</p>
    <button id="create" type="submit" class="primary">Create room</button><button id="join" type="submit" class="primary" hidden>Join room</button>
  </form><button type="button" data-entry="home">Back</button></section>
</section>
<dialog id="help-dialog" aria-labelledby="help-title"><button type="button" class="round" data-close aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 5l14 14M19 5 5 19"/></svg></button><h2 id="help-title">How to play</h2><div class="stack pages"><p><b>Gather 2–6 friends</b><br>Share your room code. The Host sets the teams and the game draws roles.</p><p><b>Hiders · 90 seconds by default</b><br>Paint your silhouette into a picture. You can keep painting during Search.</p><p><b>Seekers · 120 seconds by default</b><br>Tap suspicious shapes across four pictures. Miss and wait one second. Find everyone to win!</p><button type="button" class="primary" data-close>Got it</button></div></dialog><dialog id="menu-dialog" aria-labelledby="menu-title"><h2 id="menu-title">Sketchbook</h2><div class="stack pages"><fieldset class="horror-settings"><legend>Search effects</legend>
<label>Horror volume<input id="horror-volume" type="range" min="0" max="100" value="50"></label>
<small>Enable sound to listen. At zero, directional cues still play.</small>
<label><input type="checkbox" id="reduced-motion"> Reduced motion</label>
<label><input type="checkbox" id="reduced-gore"> Reduced gore</label>
</fieldset><a href="/">Home</a><button type="button" data-help>How to play</button><button type="button" data-close>Close</button></div></dialog>`;

export function mountEntry(root: HTMLElement) {
  let mode: 'home' | 'create' | 'join' = 'home';
  let active = true;
  const help = root.querySelector<HTMLDialogElement>('#help-dialog')!;
  const render = () => {
    document.body.classList.toggle('entry-screen', active);
    document.body.classList.toggle('home', active && mode === 'home');
    root.querySelector<HTMLElement>('#home')!.hidden = mode !== 'home';
    root.querySelector<HTMLElement>('#entry-form')!.hidden = mode === 'home';
    root.querySelector<HTMLElement>('[data-room-field]')!.hidden =
      mode !== 'join';
    root.querySelector<HTMLElement>('[data-create-hint]')!.hidden =
      mode === 'join';
    root.querySelector<HTMLElement>('#create')!.hidden = mode !== 'create';
    root.querySelector<HTMLElement>('#join')!.hidden = mode !== 'join';
    root.querySelector<HTMLElement>('#form-title')!.textContent =
      mode === 'join' ? 'Join a room' : 'Create a room';
    root.querySelector<HTMLElement>('.app-header a')!.hidden =
      active && mode === 'home';
  };
  for (const button of root.querySelectorAll<HTMLElement>('[data-entry]'))
    button.addEventListener('click', () => {
      const next = button.dataset.entry;
      if (next === 'home' || next === 'create' || next === 'join') mode = next;
      render();
    });
  const menu = root.querySelector<HTMLDialogElement>('#menu-dialog')!;
  for (const button of root.querySelectorAll('[data-help]'))
    button.addEventListener('click', () => {
      menu.close();
      help.showModal();
    });
  root
    .querySelector('[data-menu]')!
    .addEventListener('click', () => menu.showModal());
  for (const button of root.querySelectorAll('[data-close]'))
    button.addEventListener('click', () => button.closest('dialog')?.close());
  render();
  return {
    render(activeEntry: boolean) {
      active = activeEntry;
      render();
    },
  };
}
