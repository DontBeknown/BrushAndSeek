import { expect, test, type Page } from '@playwright/test';
import { searchView } from './helpers/ui-view';

test.use({ hasTouch: true, video: 'on' });

async function openFamily(
  page: Page,
  seed: string,
  seats: 2 | 6,
  initialAt = 0,
) {
  const view = searchView(seats);
  view.room.matchId = seed;
  const origin = view.searchStartedAt!;
  await page.clock.install({ time: origin });
  let show: (elapsed: number) => void;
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
    show(initialAt);
  });
  await page.goto('/?room=TESTROOM');
  const canvas = page.getByTestId('gameplay-canvas');
  await expect(canvas.locator('canvas')).toBeVisible();
  await page.clock.pauseAt(origin + 10000);
  return {
    view,
    origin,
    show: show!,
    canvas,
    art: page.locator('[data-detail="family"] svg'),
  };
}

for (const [seed, seats, cutAt, liftAt, size] of [
  ['J', 2, 88726, 99074, { width: 1366, height: 768 }],
  ['Z', 6, 88710, 116555, { width: 375, height: 812 }],
] as const) {
  test(`H16: ${seed} reveals the same drawing under a curling corner`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const { view, origin, show, art, canvas } = await openFamily(
      page,
      seed,
      seats,
    );
    const child = art.locator('.family-child');
    const under = art.locator('.family-under');
    const edge = art.locator('.family-edge');
    const shadow = art.locator('.family-shadow');
    const marks = await art.locator('.family-marks').innerHTML();
    const flat = await edge.getAttribute('d');
    const picture = (await canvas.boundingBox())!;
    const sheet = (await art.boundingBox())!;
    if (seats === 2) expect(sheet.x + sheet.width).toBeLessThan(picture.x - 3);
    else expect(sheet.y).toBeGreaterThan(picture.y + picture.height);
    const still = (label: string) =>
      page.screenshot({ path: `test-results/h16/${seed}-${label}.png` });
    await expect(child).toBeVisible();
    const coveredByPaper = () =>
      edge.evaluate((path) =>
        (path as SVGPathElement).isPointInFill(new DOMPoint(155, 105)),
      );
    expect(await coveredByPaper()).toBe(true);
    await still('intact');

    show(cutAt - 1);
    await expect(art.locator('.family-cover')).toBeVisible();
    await expect(child).toBeVisible();
    show(cutAt);
    await expect(child).toHaveAttribute('visibility', 'hidden');
    expect(
      await art.locator('.family-cover path:first-child').evaluate((node) =>
        [
          [-14, -7],
          [0, -21],
          [14, -8],
          [5, 20],
          [-5, 20],
        ].every(([x, y]) =>
          (node as SVGPathElement).isPointInFill(new DOMPoint(x, y)),
        ),
      ),
    ).toBe(true);
    await still('covered');

    show(cutAt + 2000);
    await expect(art.locator('.family-cover')).toBeHidden();
    await expect(edge).toHaveAttribute('d', flat!);
    expect(await art.locator('.family-marks').innerHTML()).toBe(marks);
    await still('gap');
    view.self.viewedSlot = 2;
    if (seats === 6) {
      const caught = view.hiders.at(-1)!;
      view.caughtIds.push(caught.playerId);
      view.hiders.pop();
    }
    show(cutAt + 2000);
    await expect(page.locator('[data-slot="2"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(await art.locator('.family-marks').innerHTML()).toBe(marks);
    await expect(child).toBeHidden();

    show(liftAt + 1900);
    await expect(edge).not.toHaveAttribute('d', flat!);
    const movingShadow = await shadow.getAttribute('transform');
    await page.clock.runFor(80);
    await expect(shadow).not.toHaveAttribute('transform', movingShadow!);
    await still('lifting');
    show(119000);
    await expect(page.locator('#gameplay-panel')).toHaveAttribute(
      'data-final-beat',
      '5',
    );
    expect(await coveredByPaper()).toBe(false);
    expect(await under.getAttribute('href')).toBe(
      await child.getAttribute('href'),
    );
    const frozen = await art.innerHTML();
    expect(await canvas.boundingBox()).toEqual(picture);
    await still('held');
    view.room.phase = 'settling';
    view.deadlineAt = origin + 120150;
    show(120000);
    await expect(page.getByTestId('gameplay-status')).toContainText(
      'Checking the last guesses',
    );
    await page.clock.runFor(149);
    expect(await art.innerHTML()).toBe(frozen);

    view.room.matchId = seed === 'J' ? 'Z' : 'J';
    view.room.phase = 'search';
    view.searchStartedAt = origin + 121000;
    view.deadlineAt = origin + 241000;
    show(239000);
    await expect(child).toBeHidden();
    await expect(edge).toHaveAttribute('d', flat!);
    expect(await coveredByPaper()).toBe(true);
  });
}

test('H16: reduced motion interrupts the lift and restores the whole family', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  const { show, art } = await openFamily(page, 'J', 2);
  const child = art.locator('.family-child');
  const edge = art.locator('.family-edge');
  const flat = await edge.getAttribute('d');
  await expect(child).toBeVisible();
  show(91000);
  await expect(child).toBeHidden();
  show(100500);
  await expect(edge).not.toHaveAttribute('d', flat!);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(child).toBeVisible();
  await expect(edge).toHaveAttribute('d', flat!);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(child).toBeHidden();
  await expect(edge).toHaveAttribute('d', flat!);
});

for (const scenario of [
  'Act II arrival',
  'arrival after the cut',
  'cropped sheet',
  'skipped gap',
]) {
  test(`H16: ${scenario} leaves the corner flat`, async ({ page }) => {
    const cropped = scenario === 'cropped sheet';
    await page.setViewportSize({ width: cropped ? 960 : 1366, height: 768 });
    const { show, art } = await openFamily(
      page,
      'J',
      2,
      scenario === 'Act II arrival'
        ? 63000
        : scenario === 'arrival after the cut'
          ? 91000
          : 0,
    );
    if (cropped) {
      await expect(art).toBeHidden();
      show(91000);
      await page.clock.runFor(300);
      await page.setViewportSize({ width: 1366, height: 768 });
    }
    const child = art.locator('.family-child');
    if (scenario === 'Act II arrival' || scenario === 'skipped gap')
      await expect(child).toBeVisible();
    else await expect(child).toBeHidden();
    const edge = art.locator('.family-edge');
    const flat = await edge.getAttribute('d');
    if (scenario === 'Act II arrival') {
      show(91000);
      await expect(child).toBeHidden();
    }
    show(107000);
    await expect(page.locator('#gameplay-panel')).toHaveAttribute(
      'data-act',
      'feeding',
    );
    await expect(child).toBeHidden();
    await expect(edge).toHaveAttribute('d', flat!);
    await expect(art.locator('.family-shadow')).toHaveAttribute('opacity', '0');
  });
}
