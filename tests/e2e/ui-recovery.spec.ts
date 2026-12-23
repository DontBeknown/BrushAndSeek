import { expect, test } from '@playwright/test';
import type { WebSocketRoute } from '@playwright/test';
import { searchView } from './helpers/ui-view';

for (const width of [1366, 375, 812, 768])
  for (const code of [4009, 4001])
    test(`UI07: close ${code} recovery at ${width}px`, async ({ page }) => {
      await page.setViewportSize({
        width,
        height:
          width === 375
            ? 812
            : width === 812
              ? 375
              : width === 768
                ? 1024
                : 768,
      });
      let socket: WebSocketRoute | undefined;
      const view = searchView(2);
      await page.routeWebSocket('**/socket', (s) => {
        socket = s;
        s.send(
          JSON.stringify({
            type: 'state.snapshot',
            matchId: 'visual',
            revision: 1,
            serverAt: Date.now(),
            data: view,
          }),
        );
      });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/?room=TESTROOM');
      await expect(page.getByTestId('gameplay-canvas')).toBeVisible();
      await socket!.close({ code });
      await expect(
        page.getByRole('heading', {
          name:
            code === 4009
              ? 'This game is open in another tab'
              : 'Session ended',
          exact: true,
        }),
      ).toBeVisible();
      await expect(page.getByTestId('gameplay-canvas')).toBeHidden();
      await expect(
        page.getByRole('link', { name: 'Return to home', exact: true }),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        fullPage: true,
        path: `test-results/ui-07/close-${code}-${width}.png`,
      });
      if (code === 4009) {
        await page
          .getByRole('button', { name: 'Resume here', exact: true })
          .click();
        await expect(page.getByTestId('gameplay-canvas')).toBeVisible();
      }
    });

test('UI07: reconnect card retries and restores a fresh authorized view', async ({
  page,
}) => {
  let socket: WebSocketRoute | undefined,
    opens = 0;
  const view = searchView(2);
  await page.routeWebSocket('**/socket', (s) => {
    socket = s;
    opens++;
    if (opens === 2) return;
    s.send(
      JSON.stringify({
        type: 'state.snapshot',
        matchId: 'visual',
        revision: 1,
        serverAt: Date.now(),
        data: view,
      }),
    );
  });
  await page.goto('/?room=TESTROOM');
  await expect(page.getByTestId('gameplay-canvas')).toBeVisible();
  await socket!.close({ code: 1012 });
  await expect(
    page.getByRole('heading', { name: 'Reconnecting…', exact: true }),
  ).toBeVisible();
  await expect.poll(() => opens).toBe(2);
  await page.screenshot({
    fullPage: true,
    path: 'test-results/ui-07/reconnecting.png',
  });
  await page.getByRole('button', { name: 'Retry now', exact: true }).click();
  await expect(page.getByTestId('gameplay-canvas')).toBeVisible();
});

for (const state of ['blind', 'loading', 'caught'] as const)
  test(`UI07: ${state} waiting card uses real role state`, async ({ page }) => {
    const view = searchView(6);
    if (state === 'blind') {
      view.room.phase = 'hiding';
      view.hiders = [];
    } else {
      view.room.selfId = 'p3';
      view.self = { nextSeq: 1, viewedSlot: null, cooldownUntil: null };
      if (state === 'loading') view.room.phase = 'loading';
      else {
        view.caughtIds = ['p3'];
        view.hiders = view.hiders.filter((h) => h.playerId !== 'p3');
      }
    }
    await page.routeWebSocket('**/socket', (s) =>
      s.send(
        JSON.stringify({
          type: 'state.snapshot',
          matchId: 'visual',
          revision: 1,
          serverAt: Date.now(),
          data: view,
        }),
      ),
    );
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?room=TESTROOM');
    await expect(
      page.getByRole('heading', {
        name:
          state === 'blind'
            ? 'Hiders are painting'
            : state === 'loading'
              ? 'Hold still'
              : 'You were found',
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.getByTestId('gameplay-canvas')).toBeHidden();
    await page.screenshot({
      fullPage: true,
      path: `test-results/ui-07/${state}.png`,
    });
  });

test('UI07: admission error keeps entered values available for retry', async ({
  page,
}) => {
  await page.route('**/api/v1/rooms/*/join', (r) =>
    r.fulfill({
      status: 409,
      json: { error: { code: 'ROOM_FULL', message: 'This room is full.' } },
    }),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Join room', exact: true }).click();
  await page.getByLabel('Your name', { exact: true }).fill('Mali');
  await page.getByLabel('Room code', { exact: true }).fill('TESTROOM');
  await page.getByRole('button', { name: 'Join room', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Room full', exact: true }),
  ).toBeVisible();
  await page.screenshot({
    fullPage: true,
    path: 'test-results/ui-07/room-full.png',
  });
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.getByLabel('Your name', { exact: true })).toHaveValue(
    'Mali',
  );
  await expect(page.getByLabel('Room code', { exact: true })).toHaveValue(
    'TESTROOM',
  );
});
