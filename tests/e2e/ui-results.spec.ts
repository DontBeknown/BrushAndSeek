import { expect, test } from '@playwright/test';
import { searchView } from './helpers/ui-view';

for (const width of [1366, 375, 812, 768])
  for (const outcome of [
    'reveal',
    'hiders',
    'seekers',
    'guest',
    'settling',
  ] as const)
    test(`UI06: ${outcome} sheet at ${width}px`, async ({ page }) => {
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
      const view = searchView(6);
      view.room.phase =
        outcome === 'reveal'
          ? 'reveal'
          : outcome === 'settling'
            ? 'settling'
            : 'complete';
      view.winner =
        outcome === 'seekers'
          ? 'seekers'
          : outcome === 'settling'
            ? null
            : 'hiders';
      if (outcome === 'guest') view.room.selfId = 'p2';
      if (view.room.phase === 'complete') {
        view.hiders = [];
        view.pictures = [];
        view.deadlineAt = null;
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
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/?room=TESTROOM');
      await expect(
        page.getByRole('link', { name: 'Home', exact: true }),
      ).toBeVisible();
      if (outcome === 'settling') {
        await expect(
          page.getByRole('heading', { name: 'Time’s up', exact: true }),
        ).toBeVisible();
        await expect(page.getByTestId('gameplay-canvas')).toBeHidden();
      } else {
        await expect(
          page.getByRole('heading', {
            name: outcome === 'seekers' ? 'Seekers win!' : 'Hiders win!',
            exact: true,
          }),
        ).toBeVisible();
        if (outcome === 'reveal')
          await expect(
            page.getByTestId('gameplay-canvas').locator('canvas'),
          ).toBeVisible();
        else if (outcome === 'guest')
          await expect(
            page.getByText(
              'Waiting for the Host to choose a rematch or return to the Lobby.',
              { exact: true },
            ),
          ).toBeVisible();
        else
          await expect(
            page.getByRole('button', { name: 'Rematch', exact: true }),
          ).toBeEnabled();
      }
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        fullPage: true,
        path: `test-results/ui-06/${outcome}-${width}.png`,
      });
    });
