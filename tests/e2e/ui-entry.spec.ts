import { expect, test } from '@playwright/test';
for (const viewport of [
  { width: 1366, height: 768 },
  { width: 375, height: 812 },
  { width: 812, height: 375 },
  { width: 768, height: 1024 },
]) {
  test(`UI01: mockup home and guest entry at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.getByRole('img', { name: 'Brush & Seek' })).toBeVisible();
    await expect(page.getByLabel('Your name', { exact: true })).toBeHidden();
    await page.screenshot({
      fullPage: true,
      path: `test-results/ui-01/home-${viewport.width}.png`,
    });
    await page
      .getByRole('button', { name: 'Create room', exact: true })
      .click();
    await expect(
      page.getByRole('heading', { name: 'Create a room', exact: true }),
    ).toBeVisible();
    await page
      .getByRole('button', { name: 'Create room', exact: true })
      .click();
    await expect(page.getByLabel('Your name', { exact: true })).toBeFocused();
    await page.screenshot({
      fullPage: true,
      path: `test-results/ui-01/create-${viewport.width}.png`,
    });
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.getByRole('button', { name: 'Join room', exact: true }).click();
    await expect(page.getByLabel('Room code', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page
      .getByRole('button', { name: 'How to play', exact: true })
      .click();
    await expect(page.getByRole('dialog')).toContainText('90 seconds');
    await page.keyboard.press('Escape');
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}

test('17: capacity rejection preserves entry and explains the retry delay', async ({
  page,
}) => {
  await page.route('**/api/v1/rooms', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({
        error: {
          code: 'CAPACITY_LIMIT',
          message: 'The player limit is reached.',
          retryAfterMs: 30000,
        },
      }),
    }),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Create room', exact: true }).click();
  await page.getByLabel('Your name', { exact: true }).fill('Fixture');
  await page.getByRole('button', { name: 'Create room', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Try again in 30 seconds',
  );
  await expect(page.getByLabel('Your name', { exact: true })).toHaveValue(
    'Fixture',
  );
});
