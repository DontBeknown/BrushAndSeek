import { observeHiding, verifyHiding } from './hiding-assertions';
import { expect, test } from '@playwright/test';
import type { Page, BrowserContext } from '@playwright/test';
import { PRESETS } from '@brush-and-seek/protocol';

async function choosePictures(page: Page) {
  for (const [index, preset] of PRESETS.entries()) {
    const group = page.getByRole('group', {
      name: `Picture ${index + 1}`,
      exact: true,
    });
    await group.getByRole('radio', { name: preset.name, exact: true }).check();
    await group
      .getByRole('button', { name: `Save picture ${index + 1}`, exact: true })
      .click();
    await expect(
      group.getByText(`Accepted: ${preset.name}`, { exact: true }),
    ).toBeVisible();
  }
  const loaded = await page.evaluate(
    async (urls) =>
      Promise.all(
        urls.map(
          (url) =>
            new Promise<boolean>((resolve) => {
              const image = new Image();
              image.onload = () =>
                resolve(
                  image.naturalWidth === 960 && image.naturalHeight === 600,
                );
              image.onerror = () => resolve(false);
              image.src = url;
            }),
        ),
      ),
    PRESETS.map((preset) => preset.url),
  );
  expect(loaded.every(Boolean)).toBe(true);
  await page
    .getByRole('button', { name: 'Confirm pictures', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Pictures locked', exact: true }),
  ).toBeVisible();
}

test('03: two players select presets and restore the same locked set on reload', async ({
  browser,
}) => {
  const contexts: BrowserContext[] = [];
  try {
    const hostContext = await browser.newContext({
      baseURL: 'https://localhost:8787',
      ignoreHTTPSErrors: true,
    });
    contexts.push(hostContext);
    const guestContext = await browser.newContext({
      baseURL: 'https://localhost:8787',
      ignoreHTTPSErrors: true,
    });
    contexts.push(guestContext);
    const host = observeHiding(await hostContext.newPage()),
      guest = observeHiding(await guestContext.newPage());
    await host.goto('/');
    await host
      .getByRole('button', { name: 'Create room', exact: true })
      .click();
    await host.getByLabel('Your name', { exact: true }).fill('Nok');
    await host
      .getByRole('button', { name: 'Create room', exact: true })
      .click();
    await expect(
      host.getByRole('heading', { name: 'Your Lobby' }),
    ).toBeVisible();
    const code = await host.getByTestId('room-code').textContent();
    if (!code) throw new Error('Missing room code');
    await guest.goto('/');
    await guest.getByRole('button', { name: 'Join room', exact: true }).click();
    await guest.getByLabel('Your name', { exact: true }).fill('Mali');
    await guest.getByLabel('Room code').fill(code);
    await guest.getByRole('button', { name: 'Join room', exact: true }).click();
    await expect(host.getByTestId('roster').getByRole('listitem')).toHaveCount(
      2,
    );
    await expect(
      guest.getByRole('button', { name: 'Apply team sizes', exact: true }),
    ).toBeDisabled();
    await host
      .getByRole('button', { name: 'Start match', exact: true })
      .click();
    for (const page of [host, guest])
      await expect(
        page.getByRole('heading', { name: 'Picture selection', exact: true }),
      ).toBeVisible();
    const picker = (await host.getByTestId('picker-controls').isVisible())
      ? host
      : guest;
    const waiting = picker === host ? guest : host;
    await expect(waiting.getByTestId('picker-controls')).toBeHidden();
    await choosePictures(picker);
    for (const page of [host, guest]) {
      await expect(
        page.getByRole('heading', { name: 'Pictures locked', exact: true }),
      ).toBeVisible();
      await expect(
        page.getByTestId('locked-manifest').getByRole('listitem'),
      ).toHaveCount(4);
      await expect(
        page.getByRole('button', { name: 'Leave Lobby', exact: true }),
      ).toBeHidden();
    }
    await verifyHiding([host, guest]);
    await picker.reload();
    await expect(
      picker.getByRole('heading', { name: 'Pictures locked', exact: true }),
    ).toBeVisible();
    await expect(picker.getByTestId('locked-manifest')).toContainText('Shrine');
    await picker.setViewportSize({ width: 375, height: 812 });
    expect(
      await picker.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  } finally {
    for (const context of contexts) await context.close();
  }
});

test('03: six players use the 2-Seeker 4-Hider layout and the Host appoints one picker', async ({
  browser,
}) => {
  const contexts: BrowserContext[] = [];
  try {
    const hostContext = await browser.newContext({
      baseURL: 'https://localhost:8787',
      ignoreHTTPSErrors: true,
    });
    contexts.push(hostContext);
    const host = observeHiding(await hostContext.newPage());
    await host.goto('/');
    await host
      .getByRole('button', { name: 'Create room', exact: true })
      .click();
    await host.getByLabel('Your name', { exact: true }).fill('Nok');
    await host
      .getByRole('button', { name: 'Create room', exact: true })
      .click();
    await expect(
      host.getByRole('heading', { name: 'Your Lobby' }),
    ).toBeVisible();
    await host
      .getByRole('group', { name: 'Seekers', exact: true })
      .getByRole('radio', { name: '2', exact: true })
      .check();
    await host
      .getByRole('group', { name: 'Hiders', exact: true })
      .getByRole('radio', { name: '4', exact: true })
      .check();
    await host
      .getByRole('button', { name: 'Apply team sizes', exact: true })
      .click();
    await expect(host.getByTestId('team-summary')).toHaveText(
      '2 Seekers · 4 Hiders',
    );
    const code = await host.getByTestId('room-code').textContent();
    if (!code) throw new Error('Missing room code');
    const pages = [host];
    for (let index = 1; index < 6; index++) {
      const context = await browser.newContext({
        baseURL: 'https://localhost:8787',
        ignoreHTTPSErrors: true,
      });
      contexts.push(context);
      const joined = await context.request.post(`/api/v1/rooms/${code}/join`, {
        headers: { Origin: 'https://localhost:8787' },
        data: { displayName: `Guest ${index}` },
      });
      if (joined.status() !== 201) {
        const failure: unknown = await joined.json();
        const code =
          typeof failure === 'object' &&
          failure !== null &&
          'error' in failure &&
          typeof failure.error === 'object' &&
          failure.error !== null &&
          'code' in failure.error
            ? String(failure.error.code)
            : 'UNKNOWN';
        throw new Error(`Seat ${index} join was rejected with ${code}`);
      }
      const page = observeHiding(await context.newPage());
      await page.goto(`/?room=${code}`);
      pages.push(page);
      await expect(
        page.getByRole('heading', { name: 'Your Lobby' }),
      ).toBeVisible();
    }
    await expect(
      host.getByTestId('roster').getByText('Connected', { exact: true }),
    ).toHaveCount(6);
    await host
      .getByRole('button', { name: 'Start match', exact: true })
      .click();
    const pickerGroup = host.getByRole('group', {
      name: 'Image picker',
      exact: true,
    });
    await expect(pickerGroup.getByRole('radio')).toHaveCount(2);
    await expect
      .poll(async () => {
        const roles = await Promise.all(
          pages.map((page) => page.getByTestId('self-role').textContent()),
        );
        return [
          roles.filter((role) => role?.includes('Seeker')).length,
          roles.filter((role) => role?.includes('Hider')).length,
        ];
      })
      .toEqual([2, 4]);
    await pickerGroup.getByRole('radio').last().check();
    await host
      .getByRole('button', { name: 'Appoint picker', exact: true })
      .click();
    await expect(pickerGroup).toBeHidden();
    await expect
      .poll(async () => {
        const flags = await Promise.all(
          pages.map((page) => page.getByTestId('picker-controls').isVisible()),
        );
        return flags.filter(Boolean).length;
      })
      .toBe(1);
    const visible: Page[] = [];
    for (const page of pages) {
      if (await page.getByTestId('picker-controls').isVisible())
        visible.push(page);
    }
    expect(visible).toHaveLength(1);
    await choosePictures(visible[0]!);
    await verifyHiding(pages);
    for (const page of pages) {
      await expect(
        page.getByRole('heading', { name: 'Pictures locked', exact: true }),
      ).toBeVisible();
      await expect(
        page.getByTestId('locked-manifest').getByRole('listitem'),
      ).toHaveCount(4);
    }
  } finally {
    for (const context of contexts) await context.close();
  }
});
