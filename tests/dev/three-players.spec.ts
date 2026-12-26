import { expect, test } from '@playwright/test';

test('local players', async ({ context }) => {
  const players = ['Player 1', 'Player 2'];
  if (process.env.npm_lifecycle_event !== 'dev:2') players.push('Player 3');
  const tabs = [];
  let code = '';
  for (const [index, name] of players.entries()) {
    const tab = await context.newPage();
    tabs.push(tab);
    await tab.addInitScript((label) => {
      document.addEventListener('DOMContentLoaded', () => {
        const title = document.querySelector('title')!;
        const update = () => {
          if (!document.title.startsWith(label))
            document.title = label + ' · ' + document.title;
        };
        new MutationObserver(update).observe(title, { childList: true });
        update();
      });
    }, name);
    await tab.goto('https://p' + (index + 1) + '.localhost:8793');
    const action = tab.getByRole('button', {
      name: index ? 'Join room' : 'Create room',
      exact: true,
    });
    await action.click();
    await tab.getByLabel('Your name', { exact: true }).fill(name);
    if (index) await tab.getByLabel('Room code').fill(code);
    await action.click();
    await expect(
      tab.getByRole('heading', { name: 'Your Lobby' }),
    ).toBeVisible();
    if (!index) {
      code = await tab.getByTestId('room-code').innerText();
      if (players.length === 2) continue;
      await tab
        .getByRole('button', { name: 'More Hiders', exact: true })
        .click();
      await expect(tab.getByTestId('team-summary')).toContainText('2 Hiders');
    }
  }
  const host = tabs[0]!;
  if (process.env.CHECK_THREE_PLAYERS) {
    const windows = new Set<number>();
    for (const tab of tabs) {
      const session = await context.newCDPSession(tab);
      windows.add((await session.send('Browser.getWindowForTarget')).windowId);
      await session.detach();
      await tab.reload();
    }
    expect(windows.size).toBe(1);
    const denied = await context.request.post(
      'https://127.0.0.1:8793/api/v1/rooms',
      {
        headers: {
          Host: 'p1.localhost:8793',
          Origin: 'https://p2.localhost:8793',
        },
        data: { displayName: 'Wrong origin' },
      },
    );
    expect(denied.status()).toBe(403);
  }
  for (const [i, tab] of tabs.entries()) {
    await expect(tab).toHaveTitle(new RegExp('^' + players[i]));
    await expect(tab.getByTestId('roster')).toContainText(
      players[i] + ' (you)',
    );
    await expect(
      tab.getByTestId('roster').getByText('Connected', { exact: true }),
    ).toHaveCount(players.length);
  }
  const start = host.getByRole('button', { name: 'Start match', exact: true });
  await expect(start).toBeEnabled();
  await host.bringToFront();
  if (process.env.CHECK_THREE_PLAYERS) {
    await start.click();
    for (const tab of tabs)
      await expect(tab.getByTestId('self-role')).toBeVisible();
    const picker = (
      await Promise.all(
        tabs.map(async (tab) =>
          (await tab.getByTestId('picker-controls').isVisible()) ? tab : null,
        ),
      )
    ).find(Boolean)!;
    const upload = picker.getByLabel('Upload picture');
    await expect(upload).toBeEnabled();
    await upload.setInputFiles('apps/web/public/presets/v2/meadow.png');
    await expect
      .poll(() =>
        picker
          .locator('[data-upload-previews] img')
          .evaluateAll((images) =>
            images.some(
              (image) => (image as HTMLImageElement).naturalWidth > 0,
            ),
          ),
      )
      .toBe(true);
    return;
  }
  console.log('Ready. Start the match in Player 1. Close all tabs to stop.');
  await Promise.all(
    tabs.map(
      (tab) =>
        new Promise<void>((resolve) => {
          if (tab.isClosed()) resolve();
          else tab.once('close', () => resolve());
        }),
    ),
  );
});
