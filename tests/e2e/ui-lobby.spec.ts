import { expect, test } from '@playwright/test';
import type { View } from '@brush-and-seek/protocol';
for (const count of [2, 6])
  for (const width of [1366, 375])
    test(`UI02: ${count} seats use the paper Lobby at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 768 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const view: View = {
        room: {
          roomId: 'TESTROOM',
          selfId: 'p1',
          hostPlayerId: 'p1',
          players: Array.from({ length: count }, (_, i) => ({
            playerId: `p${i + 1}`,
            displayName: ['Nok', 'Mali', 'Pim', 'Som', 'Kai', 'June'][i]!,
            connected: true,
          })),
          seekerSlots: count === 2 ? 1 : 2,
          hiderSlots: count === 2 ? 1 : 4,
          phase: 'lobby',
          matchId: null,
          revision: 1,
        },
        assignments: [],
        pickerId: null,
        pictures: [],
        filledSlots: [],
        deadlineAt: null,
        searchStartedAt: null,
        uvMapVersion: null,
        graceUntil: null,
        readyIds: [],
        caughtIds: [],
        hiders: [],
        self: { nextSeq: null, viewedSlot: null, cooldownUntil: null },
        winner: null,
      };
      await page.routeWebSocket('**/socket', (s) =>
        s.send(
          JSON.stringify({
            type: 'state.snapshot',
            revision: 1,
            matchId: null,
            serverAt: Date.now(),
            data: view,
          }),
        ),
      );
      await page.goto('/?room=TESTROOM');
      await expect(
        page.getByRole('heading', { name: 'Your Lobby' }),
      ).toBeVisible();
      expect(
        await page
          .locator('#lobby')
          .evaluate((el) => getComputedStyle(el).backgroundImage),
      ).toContain('watercolor.png');
      await expect(
        page.getByTestId('roster').getByRole('listitem'),
      ).toHaveCount(count);
      await page.screenshot({
        fullPage: true,
        path: `test-results/ui-02/lobby-${count}-${width}.png`,
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    });
