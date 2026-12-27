import { expect, test } from '@playwright/test';
import { playtest } from './helpers/playtest';

for (const count of [2, 6] as const)
  test(`H01: the painting wakes and resets for rematch with ${count} players`, async ({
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
          const offset = await studio.evaluate(
            (el) =>
              parseFloat(getComputedStyle(el, '::after').marginTop) -
              el.querySelector('.gameplay-canvas')!.getBoundingClientRect()
                .height,
          );
          expect(Math.abs(offset)).toBeLessThan(1);
          expect(
            await studio.evaluate(
              (el) => getComputedStyle(el, '::before').backgroundImage,
            ),
          ).toContain('svg');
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
        if (count === 6) {
          await page.locator('[data-menu]').click();
          await expect(page.getByLabel('Horror volume')).toHaveValue('0');
          await expect(page.getByLabel('Reduced gore')).toBeChecked();
        }
      },
    });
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
