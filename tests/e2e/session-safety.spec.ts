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
  await page.getByRole('button', { name: 'Copy code' }).focus();
  emit?.('session.status', {
    idleExpiresAt: serverAt + 120_000,
    absoluteExpiresAt: serverAt + 360_000,
  });
  await expect(
    page.getByRole('button', { name: 'Stay Connected', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy code' })).toBeFocused();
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

for (const width of [1366, 375]) {
  test(
    '13: picker and locked-selection return countdowns at ' + width + 'px',
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 768 });
      await page.clock.install();
      const { searchView } = await import('./helpers/ui-view');
      const view = searchView(6),
        at = Date.now();
      view.room.selfId = 'p3';
      view.room.phase = 'selection';
      view.deadlineAt = at + 20000;
      view.graceUntil = at + 30000;
      view.searchStartedAt = null;
      view.readyIds = [];
      view.hiders = [];
      view.pictures = [];
      view.self = { nextSeq: 1, viewedSlot: null, cooldownUntil: null };
      let emit: () => void = () => {};
      let revision = 0;
      await page.routeWebSocket('**/socket', (socket) => {
        emit = () =>
          socket.send(
            JSON.stringify({
              type: 'state.snapshot',
              matchId: 'visual',
              revision: ++revision,
              serverAt: at,
              data: view,
            }),
          );
        emit();
      });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/?room=TESTROOM');
      await expect(page.locator('#selection-timer')).toContainText(
        'Picker return: 30s remaining',
      );
      await expect(
        page.getByRole('button', { name: 'Confirm pictures' }),
      ).toBeHidden();
      view.room.phase = 'selection_wait';
      view.deadlineAt = at + 30000;
      emit();
      await expect(
        page.getByRole('heading', { name: 'Waiting for a Seeker' }),
      ).toBeVisible();
      await page.clock.fastForward(1000);
      await expect(page.locator('#selection-timer')).toContainText(
        'Seeker return: 29s remaining',
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        fullPage: true,
        path: 'test-results/ticket-13/wait-' + width + '.png',
      });
      view.room.phase = 'lobby';
      view.room.matchId = null;
      view.pickerId = null;
      view.deadlineAt = null;
      view.graceUntil = null;
      view.assignments = [];
      emit();
      await expect(
        page.getByRole('heading', { name: 'Your Lobby' }),
      ).toBeVisible();
      await expect(page.locator('#selection-timer')).toBeHidden();
    },
  );

  test(
    '13: caught Hider reconnect at ' + width + 'px never restores controls',
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 768 });
      const { searchView } = await import('./helpers/ui-view');
      const view = searchView(6);
      view.room.selfId = 'p3';
      view.self = { nextSeq: 3, viewedSlot: null, cooldownUntil: null };
      let close: () => void = () => {},
        connections = 0;
      const gameplay: string[] = [];
      await page.routeWebSocket('**/socket', (socket) => {
        if (++connections > 1) {
          view.caughtIds = ['p3'];
          view.hiders = view.hiders.filter((h) => h.playerId !== 'p3');
        }
        socket.onMessage((message) => {
          const action = JSON.parse(String(message)) as { type: string };
          if (action.type.startsWith('hider.')) gameplay.push(action.type);
        });
        close = () => socket.close({ code: 1012, reason: 'Reconnect fixture' });
        socket.send(
          JSON.stringify({
            type: 'state.snapshot',
            matchId: 'visual',
            revision: connections,
            serverAt: Date.now(),
            data: view,
          }),
        );
      });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/?room=TESTROOM');
      await expect(page.getByTestId('gameplay-canvas')).toBeVisible();
      close();
      await expect(
        page.getByRole('heading', { name: 'You were found', exact: true }),
      ).toBeVisible();
      await expect(page.getByTestId('gameplay-canvas')).toBeHidden();
      await page.keyboard.press('w');
      await page.keyboard.press('f');
      await page.keyboard.press('e');
      expect(gameplay).toEqual([]);
      await page.screenshot({
        fullPage: true,
        path: 'test-results/ticket-13/caught-return-' + width + '.png',
      });
    },
  );
}
