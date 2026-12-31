import { expect, test } from '@playwright/test';
import type { LobbyAction } from '@brush-and-seek/protocol';
import { searchView } from './helpers/ui-view';

test.use({ hasTouch: true, video: 'on' });

for (const [seed, kind, seats] of [
  ['H', 'flowers', 2],
  ['I', 'grass', 6],
  ['X', 'flowers', 6],
  ['Y', 'grass', 2],
] as const) {
  test(`H15: ${seed} ${kind} stay outside the searchable picture`, async ({
    page,
  }) => {
    const view = searchView(seats);
    view.room.matchId = seed;
    const origin = view.searchStartedAt!;
    const late = seed === 'X' || seed === 'Y';
    const portrait = seats === 6;
    await page.setViewportSize(
      portrait ? { width: 375, height: 812 } : { width: 1366, height: 768 },
    );
    await page.clock.install({ time: origin });
    let show: (elapsed: number) => void;
    let guesses = 0;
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
      show = (time) => {
        elapsed = time;
        send();
      };
      socket.onMessage((message) => {
        const action = JSON.parse(String(message)) as LobbyAction;
        if (action.type === 'seeker.guess') guesses++;
        if (action.type === 'seeker.view') {
          view.self.viewedSlot = action.data.slot;
          send();
        }
      });
      send();
    });
    await page.goto('/?room=TESTROOM');
    const panel = page.locator('#gameplay-panel');
    const art = page.locator(`[data-detail='${kind}'] svg`);
    const canvas = page.getByTestId('gameplay-canvas');
    await expect(art).toBeVisible();
    await page.clock.pauseAt(origin + 10000);
    const picture = (await canvas.boundingBox())!;
    const bounds = (await art.boundingBox())!;
    if (portrait) expect(bounds.y).toBeGreaterThan(picture.y + picture.height);
    else expect(bounds.x + bounds.width).toBeLessThan(picture.x - 3);
    const still = (label: string) =>
      page.screenshot({ path: `test-results/h15/${seed}-${label}.png` });
    const visible = art.locator(
      kind === 'flowers' ? '.meadow-pollen' : '.meadow-hollow',
    );
    const amounts = () =>
      visible.evaluateAll((nodes) =>
        nodes.map((node) => Number(node.getAttribute('opacity'))),
      );
    const ordinary = kind === 'flowers' ? [0, 0, 0] : [0, 0, 0, 0];
    await expect.poll(amounts).toEqual(ordinary);
    await still('ordinary');

    if (!late && kind === 'flowers') {
      show!(86328);
      await expect.poll(async () => (await amounts())[1]).toBeGreaterThan(0);
      const [left, center, right] = await amounts();
      expect([left, right]).toEqual([0, 0]);
      expect(center).toBeLessThan(1);
      const stem = art.locator('.meadow-stem').nth(2);
      const sway = await stem.getAttribute('transform');
      await page.clock.runFor(80);
      await expect(stem).not.toHaveAttribute('transform', sway!);
      await still('one-turned');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect.poll(amounts).toEqual(ordinary);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await expect.poll(async () => (await amounts())[1]).toBeGreaterThan(0);
      show!(89500);
      await expect.poll(amounts).toEqual([1, 1, 1]);
    } else if (!late) {
      show!(99600);
      await expect.poll(async () => (await amounts())[1]).toBeGreaterThan(0);
      expect((await amounts()).slice(2)).toEqual([0, 0]);
      show!(101400);
      await expect.poll(amounts).toEqual([0.8, 0.8, 0.8, 0.8]);
      await page.clock.runFor(300);
      expect(await amounts()).toEqual([0.8, 0.8, 0.8, 0.8]);
      await still('paused-trail');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect.poll(amounts).toEqual(ordinary);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await expect.poll(amounts).toEqual([0.8, 0.8, 0.8, 0.8]);
      show!(104400);
      await expect.poll(async () => (await amounts())[0]).toBe(0);
      expect((await amounts())[2]).toBeGreaterThan(0);
      show!(105000);
      await expect.poll(amounts).toEqual([0, 0, 0, 0.8]);
    }

    show!(119000);
    await expect(panel).toHaveAttribute('data-final-beat', '5');
    if (late && kind === 'flowers') {
      const [left, center, right] = await amounts();
      expect(center).toBe(1);
      expect(left).toBeLessThan(1);
      expect(right).toBeGreaterThan(0);
    } else if (late) {
      const [, second, , last] = await amounts();
      expect(second).toBeGreaterThan(0);
      expect(second).toBeLessThan(0.8);
      expect(last).toBe(0.8);
    }
    const frozen = await art.innerHTML();
    await page.locator('[data-slot="2"]').tap();
    await expect(page.locator('[data-slot="2"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await canvas.locator('canvas').tap();
    await expect.poll(() => guesses).toBe(1);
    expect(await canvas.boundingBox()).toEqual(picture);
    expect(await art.innerHTML()).toBe(frozen);
    await still('last-beat');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(amounts).toEqual(ordinary);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(() => art.innerHTML()).toBe(frozen);
    view.room.phase = 'settling';
    view.deadlineAt = origin + 120150;
    show!(120000);
    await expect(page.getByTestId('gameplay-status')).toContainText(
      'Checking the last guesses',
    );
    await page.clock.runFor(149);
    expect(await art.innerHTML()).toBe(frozen);
    await expect(panel.locator('.flowers')).toHaveCSS(
      'animation-play-state',
      'paused',
    );

    view.room.matchId = 'A';
    view.room.phase = 'search';
    view.searchStartedAt = origin + 121000;
    view.deadlineAt = origin + 241000;
    show!(122000);
    await expect(art).toHaveCount(0);
  });
}
