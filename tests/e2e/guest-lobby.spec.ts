import { expect, test } from '@playwright/test';

test('01 / I01: two isolated guests share the roster and keep their seats on reload', async ({
  browser,
}) => {
  const hostContext = await browser.newContext({ ignoreHTTPSErrors: true });
  const guestContext = await browser.newContext({ ignoreHTTPSErrors: true });
  try {
    const host = await hostContext.newPage();
    const guest = await guestContext.newPage();
    await host.goto('/');
    await host
      .getByRole('button', { name: 'Create room', exact: true })
      .click();
    await host.getByLabel('Your name', { exact: true }).fill('นก');
    await host
      .getByRole('button', { name: 'Create room', exact: true })
      .click();
    await expect(
      host.getByRole('heading', { name: 'Your Lobby' }),
    ).toBeVisible();
    const code = await host.getByTestId('room-code').textContent();
    if (!code) throw new Error('Room code missing');
    await guest.goto('/');
    await guest.getByRole('button', { name: 'Join room', exact: true }).click();
    await guest.getByLabel('Your name', { exact: true }).fill('Mali');
    await guest.getByLabel('Room code').fill(code);
    await guest.getByRole('button', { name: 'Join room', exact: true }).click();
    for (const page of [host, guest]) {
      await expect(
        page.getByTestId('roster').getByRole('listitem'),
      ).toHaveCount(2);
      await expect(page.getByTestId('roster')).toContainText('นก');
      await expect(page.getByTestId('roster')).toContainText('Mali');
      await expect(
        page.getByTestId('roster').getByText('Connected', { exact: true }),
      ).toHaveCount(2);
    }
    const before = await host.evaluate(async () => {
      const roomId = new URL(location.href).searchParams.get('room');
      const response = await fetch(`/api/v1/rooms/${roomId}`);
      return response.json() as Promise<{ selfId: string }>;
    });
    await host.reload();
    await expect(
      host.getByRole('heading', { name: 'Your Lobby' }),
    ).toBeVisible();
    await expect(host.getByTestId('roster').getByRole('listitem')).toHaveCount(
      2,
    );
    const after = await host.evaluate(async () => {
      const roomId = new URL(location.href).searchParams.get('room');
      return (await fetch(`/api/v1/rooms/${roomId}`)).json() as Promise<{
        selfId: string;
      }>;
    });
    expect(after.selfId === before.selfId).toBe(true);
    const [cookie] = await hostContext.cookies();
    expect(cookie).toMatchObject({
      name: 'guest',
      secure: true,
      httpOnly: true,
      sameSite: 'Strict',
    });
    expect(await host.evaluate(() => document.cookie)).toBe('');
    await host.setViewportSize({ width: 375, height: 812 });
    expect(
      await host.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
});

test('01 / I01: a full Lobby still restores a seated browser and rejects a seventh guest', async ({
  browser,
}) => {
  const hostContext = await browser.newContext({ ignoreHTTPSErrors: true });
  const otherContexts = [];
  try {
    const host = await hostContext.newPage();
    await host.goto('/');
    await host
      .getByRole('button', { name: 'Create room', exact: true })
      .click();
    await host.getByLabel('Your name', { exact: true }).fill('Host');
    await host
      .getByRole('button', { name: 'Create room', exact: true })
      .click();
    await expect(
      host.getByRole('heading', { name: 'Your Lobby' }),
    ).toBeVisible();
    const code = await host.getByTestId('room-code').textContent();
    if (!code) throw new Error('Room code missing');
    for (let index = 1; index <= 5; index++) {
      const context = await browser.newContext({ ignoreHTTPSErrors: true });
      otherContexts.push(context);
      const response = await context.request.post(
        `/api/v1/rooms/${code}/join`,
        {
          headers: { Origin: 'https://localhost:8787' },
          data: { displayName: `Guest ${index}` },
        },
      );
      expect(response.status()).toBe(201);
    }
    await expect(host.getByTestId('roster').getByRole('listitem')).toHaveCount(
      6,
    );
    await host.reload();
    await expect(
      host.getByRole('heading', { name: 'Your Lobby' }),
    ).toBeVisible();
    await expect(host.getByTestId('roster').getByRole('listitem')).toHaveCount(
      6,
    );
    const outsiderContext = await browser.newContext({
      ignoreHTTPSErrors: true,
    });
    otherContexts.push(outsiderContext);
    const outsider = await outsiderContext.newPage();
    await outsider.goto('/');
    await outsider
      .getByRole('button', { name: 'Join room', exact: true })
      .click();
    await outsider.getByLabel('Your name', { exact: true }).fill('Extra');
    await outsider.getByLabel('Room code').fill(code);
    await outsider
      .getByRole('button', { name: 'Join room', exact: true })
      .click();
    await expect(outsider.getByRole('alert')).toContainText('six seats');
    await expect(
      outsider.getByRole('heading', { name: 'Your Lobby' }),
    ).toBeHidden();
  } finally {
    await hostContext.close();
    for (const context of otherContexts) await context.close();
  }
});

test('01: guest names render as text and native form validation keeps focus on missing input', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Create room', exact: true }).click();
  await page.getByRole('button', { name: 'Create room', exact: true }).click();
  await expect(page.getByLabel('Your name', { exact: true })).toBeFocused();
  await page.getByLabel('Your name', { exact: true }).fill('<img src=x>');
  await page.getByRole('button', { name: 'Create room', exact: true }).click();
  await expect(page.getByTestId('roster')).toContainText('<img src=x>');
  await expect(page.getByTestId('roster').locator('img')).toHaveCount(0);
});
