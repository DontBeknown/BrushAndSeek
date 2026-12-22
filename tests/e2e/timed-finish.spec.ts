import { expect, test } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { PRESETS, viewSchema } from '@brush-and-seek/protocol';
import type { View } from '@brush-and-seek/protocol';

test('05: a two-picture Reveal uses one canvas row on touch and the Host can return to Lobby', async ({
  page,
}) => {
  const serverAt = 1_900_000_000_000;
  let revision = 1;
  let emit: ((view: View) => void) | undefined;
  const room = {
    roomId: 'TESTROOM',
    selfId: 'p1',
    hostPlayerId: 'p1',
    players: ['p1', 'p2', 'p3'].map((playerId) => ({
      playerId,
      displayName: 'Fixture',
      connected: true,
    })),
    seekerSlots: 1,
    hiderSlots: 2,
    phase: 'reveal' as const,
    matchId: 'm1',
    revision,
  };
  const reveal: View = {
    room,
    assignments: [
      { playerId: 'p1', role: 'seeker' },
      { playerId: 'p2', role: 'hider' },
      { playerId: 'p3', role: 'hider' },
    ],
    pickerId: 'p1',
    pictures: PRESETS.map((p, index) => ({
      ...p,
      kind: 'preset',
      slot: index + 1,
    })),
    filledSlots: [1, 2, 3, 4],
    deadlineAt: serverAt + 10_000,
    searchStartedAt: serverAt - 120_150,
    uvMapVersion: 'v1',
    graceUntil: null,
    readyIds: [],
    caughtIds: [],
    hiders: [1, 2].map((slot) => ({
      playerId: `p${slot + 1}`,
      slot,
      x: 0.5,
      y: 0.5,
      z: slot,
      pose: 'standing',
      facing: 'right',
      spinAngle: 0,
      strokes: [],
      pendingSwitch: null,
    })),
    self: { nextSeq: null, viewedSlot: null, cooldownUntil: null },
    winner: 'hiders',
  };
  await page.routeWebSocket('**/socket', (socket) => {
    emit = (view) =>
      socket.send(
        JSON.stringify({
          type: 'state.snapshot',
          data: view,
          matchId: view.room.matchId,
          revision: revision++,
          serverAt,
        }),
      );
    socket.onMessage((message) => {
      const action = JSON.parse(String(message)) as {
        type: string;
        id: string;
      };
      if (action.type === 'lobby.return') {
        emit?.({
          ...reveal,
          room: { ...room, phase: 'lobby', matchId: null, revision },
          assignments: [],
          pickerId: null,
          pictures: [],
          filledSlots: [],
          hiders: [],
          deadlineAt: null,
          searchStartedAt: null,
          uvMapVersion: null,
          winner: null,
        });
        socket.send(
          JSON.stringify({
            type: 'action.ack',
            data: {},
            replyTo: action.id,
            matchId: null,
            revision,
            serverAt,
          }),
        );
      }
    });
    emit(reveal);
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/?room=TESTROOM');
  await expect(
    page.getByRole('heading', { name: 'Hiders win!', exact: true }),
  ).toBeVisible();
  const canvas = page.getByTestId('gameplay-canvas').locator('canvas');
  await expect(canvas).toHaveAttribute('height', '300');
  await expect(canvas).toHaveAttribute('width', '960');
  await expect(
    page.getByRole('button', { name: 'Retry picture loading', exact: true }),
  ).toBeHidden();
  await expect
    .poll(async () => {
      const bounds = await canvas.boundingBox();
      return Math.round((bounds!.width / bounds!.height) * 10) / 10;
    })
    .toBe(3.2);
  await page.locator('#gameplay-panel').screenshot({
    path: 'test-results/ticket-05/two-picture-reveal-touch.png',
  });
  emit?.({
    ...reveal,
    room: { ...room, phase: 'complete', revision },
    pictures: [],
    hiders: [],
    deadlineAt: null,
  });
  await page
    .getByRole('button', { name: 'Back to Lobby', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Start match', exact: true }),
  ).toBeVisible();
  await expect(page.getByTestId('gameplay-canvas')).toBeHidden();
});

test('05: both layouts finish on the server clock, show Reveal and rematch or return with unchanged seats', async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const contexts: BrowserContext[] = [];
  const latest = new Map<Page, View>();
  function observe(page: Page) {
    page.on('websocket', (socket) =>
      socket.on('framereceived', ({ payload }) => {
        const frame = JSON.parse(String(payload)) as { data?: unknown };
        const parsed = viewSchema.safeParse(frame.data);
        if (parsed.success) latest.set(page, parsed.data);
      }),
    );
    return page;
  }
  async function context() {
    const result = await browser.newContext({
      baseURL: 'https://localhost:8787',
      ignoreHTTPSErrors: true,
      viewport: { width: 1366, height: 768 },
    });
    contexts.push(result);
    return result;
  }
  const rooms: Array<{
    pages: Page[];
    matchId: string;
    seats: string[];
    count: number;
  }> = [];
  try {
    for (const count of [2, 6]) {
      const hostContext = await context();
      const created = await hostContext.request.post('/api/v1/rooms', {
        headers: { Origin: 'https://localhost:8787' },
        data: { displayName: 'Host fixture' },
      });
      expect(created.status()).toBe(201);
      const seat = (await created.json()) as { roomId: string };
      const host = observe(await hostContext.newPage());
      await host.goto(`/?room=${seat.roomId}`);
      await expect(
        host.getByRole('button', { name: 'Start match', exact: true }),
      ).toBeVisible();
      if (count === 6) {
        await host
          .getByRole('group', { name: 'Seekers', exact: true })
          .getByRole('radio', { name: '2', exact: true })
          .check();
        await host
          .getByRole('group', { name: 'Hiders', exact: true })
          .getByRole('radio', { name: '4', exact: true })
          .check();
        await expect(
          host
            .getByRole('group', { name: 'Seekers', exact: true })
            .getByRole('radio', { name: '2', exact: true }),
        ).toBeChecked();
        await expect(
          host
            .getByRole('group', { name: 'Hiders', exact: true })
            .getByRole('radio', { name: '4', exact: true }),
        ).toBeChecked();
        await host
          .getByRole('button', { name: 'Apply team sizes', exact: true })
          .click();
        await expect(host.getByTestId('team-summary')).toHaveText(
          '2 Seekers · 4 Hiders',
        );
      }
      const pages = [host];
      for (let index = 1; index < count; index++) {
        const guestContext = await context();
        const joined = await guestContext.request.post(
          `/api/v1/rooms/${seat.roomId}/join`,
          {
            headers: { Origin: 'https://localhost:8787' },
            data: { displayName: `Guest fixture ${index}` },
          },
        );
        expect(joined.status()).toBe(201);
        const page = observe(await guestContext.newPage());
        await page.goto(`/?room=${seat.roomId}`);
        await expect(
          page.getByRole('heading', { name: 'Your Lobby' }),
        ).toBeVisible();
        pages.push(page);
      }
      await expect(
        host.getByRole('button', { name: 'Start match', exact: true }),
      ).toBeEnabled();
      await host
        .getByRole('button', { name: 'Start match', exact: true })
        .click();
      if (count === 6) {
        await host
          .getByRole('group', { name: 'Image picker', exact: true })
          .getByRole('radio')
          .first()
          .check();
        await host
          .getByRole('button', { name: 'Appoint picker', exact: true })
          .click();
      }
      await expect.poll(() => latest.get(host)?.pickerId).toBeTruthy();
      const view = latest.get(host)!;
      await expect
        .poll(
          () =>
            pages.find(
              (page) => latest.get(page)?.room.selfId === view.pickerId,
            ) !== undefined,
        )
        .toBe(true);
      const picker = pages.find(
        (page) => latest.get(page)?.room.selfId === view.pickerId,
      )!;
      const matchId = view.room.matchId!;
      for (const [index, preset] of PRESETS.entries()) {
        const saved = await picker
          .context()
          .request.put(
            `/api/v1/rooms/${seat.roomId}/matches/${matchId}/pictures/${index + 1}`,
            {
              headers: { Origin: 'https://localhost:8787' },
              data: { presetId: preset.id },
            },
          );
        expect(saved.status()).toBe(200);
      }
      // Refresh the authorized view after the HTTP writes through the existing socket.
      await picker.reload();
      await expect(
        picker.getByRole('button', { name: 'Confirm pictures', exact: true }),
      ).toBeEnabled();
      await picker
        .getByRole('button', { name: 'Confirm pictures', exact: true })
        .click();
      await expect
        .poll(() => latest.get(host)?.readyIds.length)
        .toBe(count === 6 ? 2 : 1);
      rooms.push({
        pages,
        count,
        matchId,
        seats: view.room.players.map((p) => p.playerId),
      });
    }
    for (const room of rooms) {
      const host = room.pages[0]!;
      await expect
        .poll(() => latest.get(host)?.room.phase, { timeout: 105_000 })
        .toBe('search');
      await expect(host.getByTestId('gameplay-status')).toContainText('Search');
    }
    for (const room of rooms) {
      const host = room.pages[0]!,
        guest = room.pages[1]!;
      await expect
        .poll(() => latest.get(host)?.room.phase, {
          timeout: 125_000,
          intervals: [100],
        })
        .toBe('reveal');
      for (const page of room.pages) {
        await expect(
          page.getByRole('heading', { name: 'Hiders win!', exact: true }),
        ).toBeVisible();
        expect(latest.get(page)?.hiders).toHaveLength(room.count === 6 ? 4 : 1);
        expect(latest.get(page)?.winner).toBe('hiders');
      }
      const folder = 'test-results/ticket-05';
      await host
        .locator('#gameplay-panel')
        .screenshot({ path: `${folder}/reveal-${room.count}-desktop.png` });
      await guest.setViewportSize({ width: 375, height: 812 });
      await expect(
        guest.getByTestId('gameplay-canvas').locator('canvas'),
      ).toBeVisible();
      expect(
        await guest.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await guest
        .locator('#gameplay-panel')
        .screenshot({ path: `${folder}/reveal-${room.count}-touch.png` });
    }
    for (const room of rooms) {
      const host = room.pages[0]!,
        guest = room.pages[1]!;
      await expect(
        host.getByRole('button', { name: 'Rematch', exact: true }),
      ).toBeVisible({ timeout: 15_000 });
      await expect(
        guest.getByRole('button', { name: 'Rematch', exact: true }),
      ).toBeHidden();
      await expect(
        guest.getByText(
          'Waiting for the Host to choose a rematch or return to the Lobby.',
        ),
      ).toBeVisible();
      expect(latest.get(host)?.hiders).toEqual([]);
      await host.locator('#gameplay-panel').screenshot({
        path: `test-results/ticket-05/results-${room.count}-desktop.png`,
      });
      await guest.locator('#gameplay-panel').screenshot({
        path: `test-results/ticket-05/results-${room.count}-touch.png`,
      });
      await host.getByRole('button', { name: 'Rematch', exact: true }).click();
      await expect.poll(() => latest.get(host)?.room.phase).toBe('selection');
      const fresh = latest.get(host)!;
      expect(fresh.room.matchId).not.toBe(room.matchId);
      expect(fresh.room.players.map((p) => p.playerId)).toEqual(room.seats);
      expect(fresh).toMatchObject({
        winner: null,
        readyIds: [],
        hiders: [],
        pictures: [],
      });
      // The return control is exercised against a completed room in Worker tests.
    }
  } finally {
    for (const ctx of contexts) await ctx.close();
  }
});
