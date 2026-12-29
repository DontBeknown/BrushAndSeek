import { expect, test } from '@playwright/test';
import type { LobbyAction } from '@brush-and-seek/protocol';
import { searchView } from './helpers/ui-view';
import { playtest } from './helpers/playtest';

for (const count of [2, 6] as const)
  test(`H01/H02: the painting wakes and resets for rematch with ${count} players`, async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(155000);
    await playtest(browser, baseURL!, count, {
      async playRound(host, page, hider, slot) {
        await expect(page.locator('#gameplay-panel')).toHaveAttribute(
          'data-act',
          'inactive',
        );
        await expect(page.locator('.search-scenery')).toBeHidden();

        const panel = page.locator('#gameplay-panel');
        await expect(panel).toHaveAttribute('data-act', 'gallery', {
          timeout: 45000,
        });
        await hider.getByRole('button', { name: 'Enable sound' }).click();
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const menu = page.getByRole('button', { name: 'Menu', exact: true });
        await menu.press('Enter');
        await expect(page.getByLabel('Reduced motion')).toBeChecked();
        await page.getByLabel('Reduced gore').press('Space');
        await page.getByLabel('Horror volume').press('Home');
        await expect(page.getByLabel('Horror volume')).toHaveValue('0');
        await page.screenshot({
          path: 'test-results/h01/settings-' + count + '.png',
        });
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Enable sound' }).click();
        await expect(
          page.getByRole('button', { name: 'Mute sound' }),
        ).toBeVisible();
        if (count === 2) {
          for (const n of [slot, (slot % 4) + 1]) {
            const picture = page.getByRole('button', {
              name: 'Picture ' + n,
              exact: true,
            });
            await picture.click();
            await expect(picture).toHaveAttribute('aria-pressed', 'true');
            await expect(panel).toHaveAttribute('data-act', 'gallery');
          }
        }
        await expect(panel).toHaveAttribute('data-act', 'listening', {
          timeout: 40000,
        });
        await expect(panel).toHaveClass(/reduced-motion/);
        await expect(panel).toHaveClass(/reduced-gore/);
        if (count === 2) {
          await page.reload({ waitUntil: 'domcontentloaded' });
          await expect(panel).toHaveAttribute('data-act', 'listening', {
            timeout: 20000,
          });
        }
        for (const player of [page, hider]) {
          const studio = player.locator('.studio');
          await expect(player.locator('#gameplay-panel')).toHaveAttribute(
            'data-act',
            'listening',
          );
          await expect(studio).toHaveCSS('position', 'relative');
          await expect(player.locator('.search-scenery')).toBeVisible();
          await expect(player.locator('.search-scenery .canopy')).toHaveCSS(
            'animation-name',
            player === page ? 'none' : 'meadow-drift',
          );
          await player.screenshot({
            path:
              'test-results/h01/' +
              count +
              '-' +
              player.viewportSize()!.width +
              '-' +
              (player === page ? 'seeker' : 'hider') +
              '.png',
          });
        }
        if (count === 6)
          await page.getByRole('button', { name: 'Mute sound' }).click();
        await expect(panel).toHaveAttribute('data-act', 'hunt', {
          timeout: 20000,
        });
        await expect(panel).toHaveAttribute('data-role', 'seeker');
        const prey = hider.locator('#gameplay-panel');
        await expect(prey).toHaveAttribute('data-role', 'hider');
        await hider.keyboard.press('z');
        await expect(hider.locator('[data-zoom]')).toHaveAttribute(
          'aria-pressed',
          'true',
        );
        await expect(panel).toHaveAttribute('data-act', 'feeding', {
          timeout: 12000,
        });
        for (const player of [page, hider]) {
          await expect(player.locator('#gameplay-panel')).toHaveAttribute(
            'data-act',
            'feeding',
          );
          const canvas = player
            .getByTestId('gameplay-canvas')
            .locator('canvas');
          expect(
            await canvas.evaluate((el) => {
              const r = el.getBoundingClientRect();
              return [r.top + 1, r.bottom - 1].every(
                (y) =>
                  document.elementFromPoint(r.left + r.width / 2, y) === el,
              );
            }),
          ).toBe(true);
          await player.screenshot({
            path:
              'test-results/h02/' +
              count +
              '-' +
              (player === page ? 'seeker' : 'hider') +
              '.png',
          });
        }
        await expect(panel).toHaveAttribute('data-act', 'final', {
          timeout: 10000,
        });
        await host
          .getByRole('button', { name: 'Rematch', exact: true })
          .click({ timeout: 55000 });
        await expect(
          host.getByRole('button', { name: 'Rematch', exact: true }),
        ).toBeHidden();
        await expect(page.locator('#gameplay-panel')).toHaveAttribute(
          'data-act',
          'inactive',
        );
        await expect(page.locator('.search-scenery')).toBeHidden();
        if (count === 6) {
          await page.locator('[data-menu]').click();
          await expect(page.getByLabel('Horror volume')).toHaveValue('0');
          await expect(page.getByLabel('Reduced gore')).toBeChecked();
        }
      },
    });
  });

test('H03: 250 ms beats preserve aim until the deadline and wait for settlement', async ({
  page,
}) => {
  const view = searchView(2);
  const start = Date.now();
  view.room.timers = { hidingMs: 30000, searchMs: 30000 };
  view.searchStartedAt = start;
  view.deadlineAt = start + 30000;
  let snapshot: (elapsed: number) => void;
  let guesses = 0;
  await page.clock.install({ time: start });
  await page.routeWebSocket('**/socket', (socket) => {
    snapshot = (elapsed) =>
      socket.send(
        JSON.stringify({
          type: 'state.snapshot',
          data: view,
          matchId: 'visual',
          revision: ++view.room.revision,
          serverAt: start + elapsed,
        }),
      );
    socket.onMessage((msg) => {
      if ((JSON.parse(String(msg)) as LobbyAction).type === 'seeker.guess')
        guesses++;
    });
    snapshot(0);
  });
  await page.goto('/?room=TESTROOM');
  const panel = page.locator('#gameplay-panel');
  const canvas = page.getByTestId('gameplay-canvas').locator('canvas');
  await expect(canvas).toBeVisible();
  await page.clock.pauseAt(start + 15000);
  snapshot!(28750);
  await expect(panel).toHaveAttribute('data-final-beat', '1');
  const bounds = await canvas.boundingBox();
  const trim = page.getByTestId('gameplay-canvas');
  const initial = await trim.evaluate((el) => getComputedStyle(el).boxShadow);
  for (let beat = 2; beat <= 5; beat++) {
    await page.clock.runFor(250);
    await expect(panel).toHaveAttribute('data-final-beat', String(beat));
  }
  expect(await canvas.boundingBox()).toEqual(bounds);
  await expect(trim).not.toHaveCSS('box-shadow', initial);
  await expect(trim).toHaveCSS('transition-duration', '0s');
  await page.screenshot({ path: 'test-results/h03/held-breath.png' });
  await expect(panel.locator('.flowers')).toHaveCSS(
    'animation-play-state',
    'paused',
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(trim).toHaveCSS('box-shadow', initial);
  await canvas.click();
  await expect.poll(() => guesses).toBe(1);
  await page.clock.runFor(250);
  await expect(panel).toHaveAttribute('data-act', 'inactive');
  view.room.phase = 'settling';
  view.deadlineAt = start + 30150;
  snapshot!(30000);
  await expect(page.getByTestId('gameplay-status')).toContainText(
    'Checking the last guesses',
  );
  await page.clock.runFor(149);
  await expect(panel).toHaveAttribute('data-final-beat', '0');
  await expect(
    page.getByRole('button', { name: 'Rematch', exact: true }),
  ).toBeHidden();
});

test('H01: touch settings are available before entering a room', async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    hasTouch: true,
    viewport: { width: 375, height: 812 },
    ignoreHTTPSErrors: true,
  });
  try {
    await page.goto(baseURL!);
    await page.getByRole('button', { name: 'Menu', exact: true }).tap();
    await page.getByLabel('Reduced motion').tap();
    await expect(page.getByLabel('Reduced motion')).toBeChecked();
    await page.getByLabel('Reduced gore').tap();
    await expect(page.getByLabel('Reduced gore')).toBeChecked();
    await page.screenshot({ path: 'test-results/h01/touch-settings.png' });
    await page.getByRole('button', { name: 'Close', exact: true }).tap();
    await expect(
      page.getByRole('button', { name: 'Enable sound' }),
    ).toBeVisible();
  } finally {
    await page.close();
  }
});

test('H02: only confirmed picture changes and misses sound once', async ({
  page,
}) => {
  const view = searchView(6),
    at = Date.now();
  view.searchStartedAt = at - 102000;
  view.deadlineAt = at + 18000;
  view.caughtIds = ['p6'];
  view.hiders = view.hiders.filter((h) => h.playerId !== 'p6');
  await page.addInitScript(() => {
    const sounds: number[] = [];
    Object.assign(window, { sounds });
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (
      ...args: Parameters<typeof start>
    ) {
      if (args[2] !== undefined) sounds.push(args[2]);
      start.apply(this, args);
    };
  });
  const sounds = () =>
    page.evaluate(() =>
      (window as unknown as { sounds: number[] }).sounds.filter((d) =>
        [0.36, 0.09, 0.16].includes(d),
      ),
    );
  let guesses = 0;
  await page.routeWebSocket('**/socket', (socket) => {
    const send = (type: string, data: unknown, replyTo?: string) =>
      socket.send(
        JSON.stringify({
          type,
          data,
          replyTo,
          matchId: 'visual',
          revision: ++view.room.revision,
          serverAt: Date.now(),
        }),
      );
    const snapshot = () => send('state.snapshot', view);
    socket.onMessage((msg) => {
      const action = JSON.parse(String(msg)) as LobbyAction;
      if (action.type === 'seeker.view') {
        if (action.data.slot === 2)
          send('error', { code: 'FORBIDDEN', message: 'Denied' }, action.id);
        else view.self.viewedSlot = action.data.slot;
        snapshot();
        snapshot();
      }
      if (action.type === 'seeker.guess') {
        if (++guesses === 1)
          send('error', { code: 'TOO_LATE', message: 'Denied' }, action.id);
        else {
          const result = {
            outcome: 'miss',
            caughtId: null,
            cooldownUntil: Date.now() + 1000,
          };
          send('guess.result', result, action.id);
          send('guess.result', result, action.id);
        }
      }
    });
    snapshot();
  });
  await page.goto('/?room=TESTROOM');
  await page.getByRole('button', { name: 'Enable sound' }).click();
  await expect(page.getByRole('button', { name: 'Mute sound' })).toBeVisible();
  await expect(page.locator('.search-scenery')).toBeVisible();
  const canvas = page.getByTestId('gameplay-canvas').locator('canvas');
  await expect(canvas).toHaveCSS('cursor', 'crosshair');
  await page.locator('[data-slot="2"]').click();
  await expect(page.locator('[data-slot="1"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await canvas.click();
  await expect.poll(() => guesses).toBe(1);
  expect(await sounds()).toEqual([]);
  await page.locator('[data-slot="4"]').click();
  await expect.poll(sounds).toEqual([0.36]);
  await canvas.click();
  await expect.poll(sounds).toEqual([0.36, 0.09, 0.16]);
  await canvas.click();
  expect(guesses).toBe(2);
  await expect(page.getByTestId('guess-feedback')).not.toContainText('Miss');
  await canvas.click();
  await expect.poll(() => guesses).toBe(3);
});

for (const width of [1366, 375]) {
  test('H13: timed meadow at ' + width + 'px', async ({ page }) => {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 768 });
    const view = searchView(width === 375 ? 6 : 2);
    if (width === 375) {
      view.hiders[0]!.x = 0.3;
      view.self.viewedSlot = 3;
    }
    const start = view.searchStartedAt!;
    await page.clock.install({ time: start });
    let snapshot: (elapsed: number) => void;
    await page.routeWebSocket('**/socket', (socket) => {
      snapshot = (elapsed) =>
        socket.send(
          JSON.stringify({
            type: 'state.snapshot',
            data: view,
            matchId: 'visual',
            revision: ++view.room.revision,
            serverAt: start + elapsed,
          }),
        );
      snapshot(0);
    });
    await page.goto('/?room=TESTROOM');
    const sun = page.locator('.meadow-sun'),
      paint = page.locator('.paint-runs'),
      canvas = page.getByTestId('gameplay-canvas');
    await expect(paint).toBeVisible();
    await page.mouse.move(width / 3, 300);
    await page.clock.pauseAt(start + 10000);
    const bounds = (await canvas.boundingBox())!;
    const box = (await paint.boundingBox())!;
    expect(
      box.x >= bounds.x + bounds.width + 3 ||
        box.y >= bounds.y + bounds.height + 3,
    ).toBe(true);
    await expect(paint.locator('.trail')).toHaveCount(5);
    for (const [elapsed, face] of [
      [10000, 0],
      [66384, 1],
      [80000, 1],
      [97500, 2],
      [111000, 3],
      [119000, 4],
    ] as const) {
      snapshot!(elapsed);
      await expect(sun).toHaveAttribute('data-face', String(face));
      if (elapsed === 66384) {
        await expect(sun.locator('.sun-cover')).toHaveCSS('opacity', '1');
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await expect(sun.locator('.sun-cover')).toBeHidden();
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await expect(sun).toHaveAttribute('data-face', '1');
      }
      if (elapsed === 80000)
        await expect(sun.locator('.sun-cover')).toBeHidden();
      if (face === 2)
        await expect(paint.locator('.bead')).toHaveAttribute(
          'transform',
          /translate\(0 -/,
        );
      if (face === 3)
        await expect(paint.locator('.sprig')).toHaveAttribute(
          'transform',
          /rotate\(-18/,
        );
      if (face === 4)
        await expect(paint.locator('.trail').first()).toHaveCSS('opacity', '0');
      expect(await canvas.boundingBox()).toEqual(bounds);
      await page.screenshot({
        path: 'test-results/h13/' + width + '-' + elapsed + '.png',
      });
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(sun).toHaveAttribute('data-face', '0');
    await expect(paint.locator('.sprig')).toHaveAttribute(
      'transform',
      'rotate(0 102 18)',
    );
  });
}
