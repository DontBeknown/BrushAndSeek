import { expect, test } from '@playwright/test';
import { searchView } from './helpers/ui-view';

test.use({ hasTouch: true, video: 'on' });

for (const [seed, kind, start, duration, lateStart] of [
  ['L', 'breath', 64750, 2600, 117000],
  ['M', 'ridge', 108716, 5000, 116200],
  ['N', 'prints', 108718, 6500, 115250],
] as const) {
  for (const seats of [2, 6] as const) {
    test(`H17: ${kind} in a ${seats}-seat match stays outside the picture and holds at the final beat`, async ({
      page,
    }) => {
      const view = searchView(seats);
      view.room.matchId = seed;
      const origin = view.searchStartedAt!;
      const portrait = seats === 6;
      await page.setViewportSize(
        portrait ? { width: 375, height: 812 } : { width: 1366, height: 768 },
      );
      if (kind === 'breath') {
        await page.addInitScript(() => {
          const lengths: number[] = [];
          Object.assign(window, { lengths });
          const play = AudioBufferSourceNode.prototype.start;
          AudioBufferSourceNode.prototype.start = function (
            ...args: Parameters<typeof play>
          ) {
            if (args[2] !== undefined) lengths.push(args[2]);
            play.apply(this, args);
          };
        });
      }
      await page.clock.install({ time: origin });
      let show!: (elapsed: number) => void;
      await page.routeWebSocket('**/socket', (socket) => {
        show = (elapsed) =>
          socket.send(
            JSON.stringify({
              type: 'state.snapshot',
              data: view,
              matchId: view.room.matchId,
              revision: ++view.room.revision,
              serverAt: origin + elapsed,
            }),
          );
        show(0);
      });
      await page.goto('/?room=TESTROOM');
      const panel = page.locator('#gameplay-panel');
      const art = page.locator(`[data-detail="${kind}"] svg`);
      const canvas = page.getByTestId('gameplay-canvas');
      await expect(art).toBeVisible();
      await page.clock.pauseAt(origin + 10000);
      const picture = (await canvas.boundingBox())!;
      const paper = (await art.boundingBox())!;
      if (portrait) expect(paper.y).toBeGreaterThan(picture.y + picture.height);
      else
        expect(paper.x).toBeGreaterThanOrEqual(picture.x + picture.width + 3);
      await expect(art).toHaveCSS('pointer-events', 'none');

      const still = (label: string) =>
        page.screenshot({
          path: `test-results/h17/${kind}-${seats}-${label}.png`,
        });
      const relief = art.locator('.paper-relief');
      const marks = art.locator('.paper-print');
      const markOpacity = () =>
        marks.evaluateAll((nodes) =>
          nodes.map((node) => Number(node.getAttribute('opacity'))),
        );
      const opacity = async () => Number(await relief.getAttribute('opacity'));
      const ordinary = await art.innerHTML();
      await still('ordinary');

      if (kind === 'breath') {
        const inhales = () =>
          page.evaluate(() =>
            (window as unknown as { lengths: number[] }).lengths.filter(
              (length) => length === 1.7,
            ),
          );
        await page.getByRole('button', { name: 'Enable sound' }).tap();
        await expect(
          page.getByRole('button', { name: 'Mute sound' }),
        ).toBeVisible();
        show(start - 100);
        await expect(panel).toHaveAttribute('data-act', 'listening');
        expect(await inhales()).toEqual([]);
        show(start + 10);
        await expect.poll(inhales).toEqual([1.7]);
        show(start + 850);
        await expect.poll(opacity).toBe(0.76);
        await still('inhale');
        await page.getByRole('button', { name: 'Mute sound' }).tap();
        show(start + 1900);
        await expect.poll(opacity).toBeLessThan(0.76);
        expect(await opacity()).toBeGreaterThan(0);
        expect(await inhales()).toEqual([1.7]);
        await still('muted-release');
        show(start + duration);
        await expect.poll(opacity).toBe(0);
      } else if (kind === 'ridge') {
        show(start + 1050);
        await expect.poll(opacity).toBe(0.94);
        const broad = await relief.getAttribute('transform');
        await expect(relief).toHaveAttribute(
          'transform',
          /^translate\(10\d[.\d]* /,
        );
        await still('swell');
        show(start + 2500);
        await expect(relief).not.toHaveAttribute('transform', broad!);
        const traveling = await relief.getAttribute('transform');
        await page.clock.runFor(80);
        await expect(relief).not.toHaveAttribute('transform', traveling!);
        await still('ridge');
        show(start + 4050);
        await expect(relief).toHaveAttribute(
          'transform',
          'translate(0 103) scale(86 39)',
        );
        await still('compressed');
        show(start + duration);
        await expect.poll(opacity).toBe(0);
      } else {
        show(start + 10);
        await expect
          .poll(async () => (await markOpacity()).filter(Boolean).length)
          .toBe(1);
        const wet = await marks.first().getAttribute('transform');
        await still('first-print');
        show(start + 3350);
        await expect
          .poll(async () => (await markOpacity()).filter(Boolean).length)
          .toBe(4);
        await expect(marks.first()).not.toHaveAttribute('transform', wet!);
        await expect(marks.first().locator('.paper-sheen')).toHaveAttribute(
          'opacity',
          '0',
        );
        await expect
          .poll(async () =>
            Number(
              await marks
                .last()
                .locator('.paper-sheen')
                .getAttribute('opacity'),
            ),
          )
          .toBeGreaterThan(0.8);
        await still('wet-and-dry');
        show(start + duration);
        await expect.poll(markOpacity).toEqual([0.5, 0.5, 0.5, 0.5]);
      }

      view.room.matchId = '0' + seed;
      view.searchStartedAt = origin + 121000;
      view.deadlineAt = origin + 241000;
      show(122000);
      await expect.poll(() => art.innerHTML()).toBe(ordinary);
      show(121000 + lateStart + 1400);
      await expect.poll(() => art.innerHTML()).not.toBe(ordinary);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect.poll(() => art.innerHTML()).toBe(ordinary);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await expect.poll(() => art.innerHTML()).not.toBe(ordinary);
      show(240000);
      await expect(panel).toHaveAttribute('data-final-beat', '5');
      const frozen = await art.innerHTML();
      expect(await canvas.boundingBox()).toEqual(picture);
      await still('held');

      view.room.phase = 'settling';
      view.deadlineAt = origin + 241150;
      show(241000);
      await expect(page.getByTestId('gameplay-status')).toContainText(
        'Checking the last guesses',
      );
      await page.clock.runFor(149);
      expect(await art.innerHTML()).toBe(frozen);
      view.room.matchId = null;
      view.room.phase = 'lobby';
      view.searchStartedAt = null;
      view.deadlineAt = null;
      show(243000);
      await expect(art).toHaveCount(0);
    });
  }
}
