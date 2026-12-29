import { expect, test } from '@playwright/test';
import { searchView } from './helpers/ui-view';
import type { LobbyAction } from '@brush-and-seek/protocol';

for (const [seed, kind, start, ms] of [
  ['E', 'bird', 85431, 4000],
  ['F', 'leaf', 85430, 4000],
  ['G', 'figure', 99429, 5000],
] as const) {
  test(
    'H14: ' + kind + ' moves independently of the picture',
    async ({ page }) => {
      const view = searchView(kind === 'leaf' ? 2 : 6);
      view.room.matchId = seed;
      const origin = view.searchStartedAt!;
      await page.setViewportSize({ width: 1366, height: 768 });
      await page.clock.install({ time: origin });
      let show: (progress: number) => void;
      await page.routeWebSocket('**/socket', (socket) => {
        let elapsed = 0;
        const send = () =>
          socket.send(
            JSON.stringify({
              type: 'state.snapshot',
              data: view,
              matchId: view.room.matchId,
              revision: ++view.room.revision,
              serverAt: origin + elapsed,
            }),
          );
        show = (progress) => {
          elapsed = start + progress * ms;
          send();
        };
        socket.onMessage((msg) => {
          const action = JSON.parse(String(msg)) as LobbyAction;
          if (action.type === 'seeker.view') {
            view.self.viewedSlot = action.data.slot;
            send();
          }
        });
        send();
      });
      await page.goto('/?room=TESTROOM');
      const art = page.locator('[data-detail="' + kind + '"] svg');
      const canvas = page.getByTestId('gameplay-canvas');
      await expect(art).toBeVisible();
      await page.clock.pauseAt(origin + 10000);
      const box = (await art.boundingBox())!,
        picture = (await canvas.boundingBox())!;
      expect(box.x + box.width).toBeLessThan(picture.x - 3);
      const original = await art.innerHTML();
      // Check the opaque artwork over both positions at the instant of each cut.
      const covers = async (selector: string, points: number[][]) => {
        expect(
          await art.locator(selector).evaluate((path, points) => {
            const shape = path as SVGPathElement;
            const inverse = shape
              .getCTM()!
              .inverse()
              .multiply(shape.ownerSVGElement!.getCTM()!);
            return points.every(([x, y]) =>
              shape.isPointInFill(new DOMPoint(x, y).matrixTransform(inverse)),
            );
          }, points),
        ).toBe(true);
      };
      const still = async (label: string) =>
        page.screenshot({
          path: 'test-results/h14/' + kind + '-' + label + '.png',
        });
      await still('initial');
      const shadow = art.locator('.cast');
      if (kind === 'figure') {
        const mark = art.locator('.pencil');
        show!(0.25);
        await expect(art.locator('.mist')).toHaveAttribute(
          'transform',
          'translate(80 111)',
        );
        await page.locator('[data-slot="2"]').click();
        await expect(page.locator('[data-slot="2"]')).toHaveAttribute(
          'aria-pressed',
          'true',
        );
        await expect(mark).toHaveAttribute('transform', 'translate(74 136)');
        await covers('.mist path:first-child', [
          [100, 90],
          [100, 106],
          [74, 111],
          [74, 136],
        ]);
        await page.clock.runFor(80);
        await expect(art.locator('.mist')).not.toHaveAttribute(
          'transform',
          'translate(80 111)',
        );
        await still('cloud');
        show!(0.5);
        await expect(art.locator('.mist')).toHaveAttribute(
          'transform',
          'translate(232 111)',
        );
        await expect(mark).toBeVisible();
        await still('near');
        show!(0.75);
        await expect(mark).toBeHidden();
        await expect(art.locator('.bough')).toHaveAttribute(
          'transform',
          'rotate(0)',
        );
        await covers('.bough g path:first-child', [
          [74, 111],
          [74, 136],
        ]);
        await still('branch');
      } else {
        show!(0.5);
        const leaf = art.locator('.linden');
        if (kind === 'bird') await expect(art.locator('.swallow')).toBeHidden();
        else
          await expect(leaf).toHaveAttribute(
            'transform',
            'translate(73 50) rotate(0)',
          );
        if (kind === 'bird')
          await covers('.bough g path:first-child', [
            [58, 76],
            [64, 51],
            [101, 66],
          ]);
        const middle = await shadow.getAttribute('transform');
        await still('middle');
        show!(0.85);
        await expect(shadow).not.toHaveAttribute('transform', middle!);
        if (kind === 'leaf')
          await expect(leaf).toHaveAttribute(
            'transform',
            'translate(73 50) rotate(0)',
          );
      }
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect.poll(() => art.innerHTML()).toBe(original);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await expect(page.locator('#lobby')).toHaveCSS('animation-name', 'none');
      show!(1);
      await expect.poll(() => art.innerHTML()).not.toBe(original);
      await expect(page.locator('#gameplay-panel')).toHaveAttribute(
        'data-act',
        kind === 'figure' ? 'hunt' : 'listening',
      );
      if (kind === 'figure')
        await expect(art.locator('.bough')).toHaveAttribute(
          'transform',
          'rotate(58)',
        );
      else
        await expect(shadow).toHaveAttribute(
          'transform',
          kind === 'bird'
            ? 'translate(136 162)'
            : 'translate(39 123) rotate(-15)',
        );
      await still('settled');
      expect(await canvas.boundingBox()).toEqual(picture);
      const settled = await art.innerHTML();
      show!((119000 - start) / ms);
      await expect(page.locator('#gameplay-panel')).toHaveAttribute(
        'data-final-beat',
        '5',
      );
      expect(await art.innerHTML()).toBe(settled);
      await page.setViewportSize({ width: 375, height: 812 });
      const portrait = (await art.boundingBox())!;
      expect(portrait.y).toBeGreaterThan(
        (await canvas.boundingBox())!.y + (await canvas.boundingBox())!.height,
      );
      await still('portrait');
      await page.setViewportSize({ width: 960, height: 768 });
      await expect(art).toBeHidden();
      if (kind === 'figure') {
        await art.locator('.mist').evaluate((node) => node.remove());
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await expect(art).toHaveCount(0);
      }
      view.room.matchId = 'A';
      view.searchStartedAt = origin + 120000;
      view.deadlineAt = origin + 240000;
      show!((121000 - start) / ms);
      await expect(page.locator('.margin-detail svg')).toHaveCount(0);
    },
  );
}
