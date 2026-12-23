import { expect, test } from '@playwright/test';
import type { LobbyAction } from '@brush-and-seek/protocol';
import { searchView } from './helpers/ui-view';

for (const count of [2, 6] as const)
  for (const [width, height] of [
    [1366, 768],
    [375, 812],
    [812, 375],
    [768, 1024],
  ])
    test(`UI05: ${count} seats search at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width: width!, height: height! });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const view = searchView(count),
        sent: LobbyAction[] = [];
      await page.routeWebSocket('**/socket', (s) => {
        const emit = () => {
          view.room.revision++;
          s.send(
            JSON.stringify({
              type: 'state.snapshot',
              matchId: 'visual',
              revision: view.room.revision,
              serverAt: Date.now(),
              data: view,
            }),
          );
        };
        s.onMessage((m) => {
          const a = JSON.parse(String(m)) as LobbyAction;
          sent.push(a);
          if (a.type === 'seeker.view') {
            view.self.viewedSlot = a.data.slot;
            emit();
          }
          if (a.type === 'seeker.guess') {
            view.self.cooldownUntil = Date.now() + 1000;
            emit();
            s.send(
              JSON.stringify({
                type: 'guess.result',
                matchId: 'visual',
                revision: view.room.revision,
                serverAt: Date.now(),
                replyTo: a.id,
                data: {
                  outcome: 'miss',
                  caughtId: null,
                  cooldownUntil: view.self.cooldownUntil,
                },
              }),
            );
          }
        });
        emit();
      });
      await page.goto('/?room=TESTROOM');
      await expect(page.getByTestId('gameplay-status')).toContainText(
        `${count === 2 ? 1 : 4} hidden`,
      );
      const canvas = page.getByTestId('gameplay-canvas').locator('canvas');
      await expect(canvas).toBeVisible();
      await expect(
        page.getByRole('group', { name: 'Hider tools' }),
      ).toBeHidden();
      await page
        .getByRole('button', { name: 'Picture 2', exact: true })
        .click();
      await expect(
        page.getByRole('button', { name: 'Picture 2', exact: true }),
      ).toHaveAttribute('aria-pressed', 'true');
      await canvas.click({ position: { x: 10, y: 10 } });
      await expect
        .poll(() => sent.filter((a) => a.type === 'seeker.guess').length)
        .toBe(1);
      await expect(page.getByTestId('guess-feedback')).toContainText('Miss');
      await canvas.click({ position: { x: 12, y: 12 } });
      expect(sent.filter((a) => a.type === 'seeker.guess')).toHaveLength(1);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        fullPage: true,
        path: `test-results/ui-05/search-${count}-${width}.png`,
      });
    });
