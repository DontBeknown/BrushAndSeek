import { expect, test } from '@playwright/test';

test('02 / I01: a replaced tab waits for manual resume and returning home preserves the other tab', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Create room', exact: true }).click();
  await page.getByLabel('Your name', { exact: true }).fill('Nok');
  await page.getByRole('button', { name: 'Create room', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your Lobby' })).toBeVisible();
  const address = page.url();
  const second = await context.newPage();
  await second.goto(address);
  await expect(
    second.getByRole('heading', { name: 'Your Lobby' }),
  ).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('another tab');
  await page.getByRole('button', { name: 'Resume here', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your Lobby' })).toBeVisible();
  await expect(second.getByRole('alert')).toContainText('another tab');
  await second
    .getByRole('link', { name: 'Return to home', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Your Lobby' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your Lobby' })).toBeVisible();
  await expect(page.getByTestId('roster').getByRole('listitem')).toHaveCount(1);
  await page.getByRole('button', { name: 'Leave Lobby', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your Lobby' })).toBeHidden();
  await expect
    .poll(async () =>
      (await context.cookies()).filter((cookie) => cookie.name === 'guest'),
    )
    .toHaveLength(0);
});

test('02 / I02: warning preserves focus, sends one confirmation and disables it at expiry', async ({
  page,
}) => {
  await page.clock.install();
  const sent: Array<{ type: string; id: string }> = [];
  let emit:
    ((type: string, data: unknown, replyTo?: string) => void) | undefined;
  const serverAt = 1_900_000_000_000;
  await page.routeWebSocket('**/socket', (socket) => {
    emit = (type, data, replyTo) =>
      socket.send(
        JSON.stringify({
          type,
          data,
          revision: 1,
          matchId: null,
          serverAt,
          ...(replyTo ? { replyTo } : {}),
        }),
      );
    socket.onMessage((message) => {
      const input: unknown = JSON.parse(String(message));
      if (
        typeof input === 'object' &&
        input !== null &&
        'type' in input &&
        'id' in input &&
        typeof input.type === 'string' &&
        typeof input.id === 'string'
      )
        sent.push({ type: input.type, id: input.id });
    });
    emit('state.snapshot', {
      room: {
        roomId: 'TESTROOM',
        selfId: 'p1',
        hostPlayerId: 'p1',
        players: [{ playerId: 'p1', displayName: 'Nok', connected: true }],
        seekerSlots: 1,
        hiderSlots: 1,
        phase: 'lobby',
        matchId: null,
        revision: 1,
      },
      assignments: [],
      pickerId: null,
      pictures: [],
      deadlineAt: null,
      searchStartedAt: null,
      graceUntil: null,
      readyIds: [],
      caughtIds: [],
      hiders: [],
      self: { nextSeq: null, viewedSlot: null, cooldownUntil: null },
      winner: null,
    });
  });
  await page.goto('/?room=TESTROOM');
  await expect(page.getByRole('heading', { name: 'Your Lobby' })).toBeVisible();
  await page.getByRole('button', { name: 'Copy room code' }).focus();
  emit?.('session.status', {
    idleExpiresAt: serverAt + 120_000,
    absoluteExpiresAt: serverAt + 360_000,
  });
  await expect(
    page.getByRole('button', { name: 'Stay Connected', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Copy room code' }),
  ).toBeFocused();
  await page
    .getByRole('button', { name: 'Stay Connected', exact: true })
    .click();
  await expect
    .poll(() => sent.filter((action) => action.type === 'session.stay').length)
    .toBe(1);
  await expect(
    page.getByRole('button', { name: 'Stay Connected', exact: true }),
  ).toBeDisabled();
  const confirmation = sent.find((action) => action.type === 'session.stay');
  emit?.(
    'session.status',
    {
      idleExpiresAt: serverAt + 1_800_000,
      absoluteExpiresAt: serverAt + 360_000,
    },
    confirmation?.id,
  );
  await expect(
    page.getByRole('button', { name: 'Stay Connected', exact: true }),
  ).toBeHidden();
  await expect(page.getByTestId('session-banner')).toContainText(
    'Your session ends',
  );
  await page.clock.runFor(361_000);
  await expect(page.getByTestId('session-banner')).toContainText(
    'Waiting for the server',
  );
});
