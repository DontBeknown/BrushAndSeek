import { expect, test } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { PRESETS, viewSchema } from '@brush-and-seek/protocol';
import type { View } from '@brush-and-seek/protocol';

test('06: touch guesses use picture coordinates after a portrait resize', async ({
  browser,
}) => {
  const context = await browser.newContext({
    hasTouch: true,
    ignoreHTTPSErrors: true,
    viewport: { width: 1366, height: 768 },
  });
  const page = await context.newPage();
  const sent: Array<{
    type: string;
    data: { x: number; y: number; touch?: { displayShortCssPx: number } };
  }> = [];
  const at = Date.now();
  const view: View = {
    room: {
      roomId: 'TESTROOM',
      selfId: 'p1',
      hostPlayerId: 'p1',
      players: ['p1', 'p2'].map((playerId) => ({
        playerId,
        displayName: 'Fixture',
        connected: true,
      })),
      seekerSlots: 1,
      hiderSlots: 1,
      phase: 'search',
      matchId: 'm1',
      revision: 1,
    },
    assignments: [
      { playerId: 'p1', role: 'seeker' },
      { playerId: 'p2', role: 'hider' },
    ],
    pickerId: 'p1',
    pictures: PRESETS.map((p, i) => ({ ...p, kind: 'preset', slot: i + 1 })),
    filledSlots: [1, 2, 3, 4],
    deadlineAt: at + 120_000,
    searchStartedAt: at,
    uvMapVersion: 'v1',
    graceUntil: null,
    readyIds: ['p1'],
    caughtIds: [],
    hiders: [],
    self: { nextSeq: null, viewedSlot: 1, cooldownUntil: null },
    winner: null,
  };
  await page.routeWebSocket('**/socket', (socket) => {
    socket.onMessage((message) => {
      sent.push(JSON.parse(String(message)) as (typeof sent)[number]);
    });
    socket.send(
      JSON.stringify({
        type: 'state.snapshot',
        data: view,
        matchId: 'm1',
        revision: 1,
        serverAt: at,
      }),
    );
  });
  try {
    await page.goto('/?room=TESTROOM');
    const canvas = page.getByTestId('gameplay-canvas').locator('canvas');
    await expect(canvas).toBeVisible();
    await page.setViewportSize({ width: 375, height: 812 });
    await canvas.scrollIntoViewIfNeeded();
    const box = (await canvas.boundingBox())!;
    await page.touchscreen.tap(box.x + 10, box.y + 10);
    await expect
      .poll(() => sent.filter((a) => a.type === 'seeker.guess').length)
      .toBe(1);
    const guess = sent.find((a) => a.type === 'seeker.guess')!.data;
    expect(guess.x).toBeCloseTo(10 / box.width, 2);
    expect(guess.y).toBeCloseTo(10 / box.height, 2);
    expect(guess.touch!.displayShortCssPx).toBeCloseTo(
      Math.min(box.width, box.height),
      1,
    );
  } finally {
    await context.close();
  }
});

test('06/07: both layouts move by keyboard and touch, stop and win on the last find', async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const contexts: BrowserContext[] = [],
    latest = new Map<Page, View>();
  const guesses = new Map<
    Page,
    Array<{ slot: number; x: number; y: number; touch?: unknown }>
  >();
  async function player() {
    const context = await browser.newContext({
      baseURL: 'https://localhost:8787',
      ignoreHTTPSErrors: true,
      hasTouch: true,
      viewport: { width: 1366, height: 768 },
    });
    contexts.push(context);
    const page = await context.newPage();
    guesses.set(page, []);
    page.on('websocket', (socket) => {
      socket.on('framereceived', ({ payload }) => {
        const frame = JSON.parse(String(payload)) as { data?: unknown };
        const parsed = viewSchema.safeParse(frame.data);
        if (parsed.success) latest.set(page, parsed.data);
      });
      socket.on('framesent', ({ payload }) => {
        const action = JSON.parse(String(payload)) as {
          type?: string;
          data: { slot: number; x: number; y: number; touch?: unknown };
        };
        if (action.type === 'seeker.guess')
          guesses.get(page)!.push(action.data);
      });
    });
    return { context, page };
  }
  const rooms: Array<{ count: number; pages: Page[]; seekers: Page[] }> = [];
  async function moveHider(page: Page, touch: boolean, label: string) {
    const view = latest.get(page)!;
    const body = view.hiders.find((h) => h.playerId === view.room.selfId)!;
    const surface = page.getByTestId('gameplay-canvas').locator('canvas');
    await surface.scrollIntoViewIfNeeded();
    const direction = body.x < 0.5 ? 1 : -1;
    if (touch) {
      await page.setViewportSize({ width: 375, height: 812 });
      await surface.scrollIntoViewIfNeeded();
      const box = (await surface.boundingBox())!;
      const session = await page.context().newCDPSession(page);
      const point = {
        x: box.x + body.x * box.width,
        y: box.y + body.y * box.height,
      };
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [point],
      });
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: point.x + direction * 30, y: point.y }],
      });
      try {
        await expect
          .poll(() =>
            Math.abs(
              (latest
                .get(page)
                ?.hiders.find((h) => h.playerId === body.playerId)?.x ??
                body.x) - body.x,
            ),
          )
          .toBeGreaterThan(0.002);
      } finally {
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchEnd',
          touchPoints: [],
        });
        await session.detach();
      }
    } else {
      const key = direction > 0 ? 'ArrowRight' : 'ArrowLeft';
      await page.keyboard.down(key);
      try {
        await expect
          .poll(() =>
            Math.abs(
              (latest
                .get(page)
                ?.hiders.find((h) => h.playerId === body.playerId)?.x ??
                body.x) - body.x,
            ),
          )
          .toBeGreaterThan(0.002);
      } finally {
        await page.keyboard.up(key);
      }
    }
    await expect
      .poll(() => latest.get(page)?.self.nextSeq ?? 1)
      .toBeGreaterThan(view.self.nextSeq ?? 1);
    await page
      .locator('#gameplay-panel')
      .screenshot({ path: `test-results/ticket-07/${label}.png` });
  }
  try {
    for (const count of [2, 6]) {
      const host = await player();
      const created = await host.context.request.post('/api/v1/rooms', {
        headers: { Origin: 'https://localhost:8787' },
        data: { displayName: 'Host fixture' },
      });
      expect(created.status()).toBe(201);
      const { roomId } = (await created.json()) as { roomId: string };
      await host.page.goto(`/?room=${roomId}`);
      await expect(
        host.page.getByRole('button', {
          name: 'Apply team sizes',
          exact: true,
        }),
      ).toBeEnabled();
      if (count === 6) {
        await host.page
          .getByRole('group', { name: 'Seekers', exact: true })
          .getByRole('radio', { name: '2', exact: true })
          .check();
        await host.page
          .getByRole('group', { name: 'Hiders', exact: true })
          .getByRole('radio', { name: '4', exact: true })
          .check();
        await host.page
          .getByRole('button', { name: 'Apply team sizes', exact: true })
          .click();
        await expect(host.page.getByTestId('team-summary')).toHaveText(
          '2 Seekers · 4 Hiders',
        );
      }
      const pages = [host.page];
      for (let index = 1; index < count; index++) {
        const guest = await player();
        const response = await guest.context.request.post(
          `/api/v1/rooms/${roomId}/join`,
          {
            headers: { Origin: 'https://localhost:8787' },
            data: { displayName: `Guest fixture ${index}` },
          },
        );
        expect(response.status()).toBe(201);
        await guest.page.goto(`/?room=${roomId}`);
        await expect(
          guest.page.getByRole('heading', { name: 'Your Lobby' }),
        ).toBeVisible();
        pages.push(guest.page);
      }
      await expect(
        host.page.getByRole('button', { name: 'Start match', exact: true }),
      ).toBeEnabled();
      await host.page
        .getByRole('button', { name: 'Start match', exact: true })
        .click();
      if (count === 6) {
        await host.page
          .getByRole('group', { name: 'Image picker', exact: true })
          .getByRole('radio')
          .first()
          .check();
        await host.page
          .getByRole('button', { name: 'Appoint picker', exact: true })
          .click();
      }
      await expect.poll(() => latest.get(host.page)?.pickerId).toBeTruthy();
      const view = latest.get(host.page)!;
      await expect
        .poll(() =>
          pages.some((p) => latest.get(p)?.room.selfId === view.pickerId),
        )
        .toBe(true);
      const picker = pages.find(
        (p) => latest.get(p)?.room.selfId === view.pickerId,
      )!;
      for (const [index, preset] of PRESETS.entries()) {
        const response = await picker
          .context()
          .request.put(
            `/api/v1/rooms/${roomId}/matches/${view.room.matchId}/pictures/${index + 1}`,
            {
              headers: { Origin: 'https://localhost:8787' },
              data: { presetId: preset.id },
            },
          );
        expect(response.status()).toBe(200);
      }
      await picker.reload();
      await expect(
        picker.getByRole('button', { name: 'Confirm pictures', exact: true }),
      ).toBeEnabled();
      await picker
        .getByRole('button', { name: 'Confirm pictures', exact: true })
        .click();
      await expect
        .poll(() => latest.get(host.page)?.readyIds.length)
        .toBe(count === 6 ? 2 : 1);
      const seekers = pages.filter((p) =>
        latest
          .get(p)
          ?.assignments.some(
            (a) =>
              a.playerId === latest.get(p)?.room.selfId && a.role === 'seeker',
          ),
      );
      expect(seekers).toHaveLength(count === 6 ? 2 : 1);
      await moveHider(
        pages.find((p) => !seekers.includes(p))!,
        count === 6,
        `hiding-${count}`,
      );
      expect(latest.get(seekers[0]!)?.hiders).toEqual([]);
      rooms.push({ count, pages, seekers });
    }
    for (const room of rooms) {
      const seeker = room.seekers[0]!;
      await expect
        .poll(() => latest.get(seeker)?.room.phase, { timeout: 105_000 })
        .toBe('search');
      await moveHider(
        room.pages.find((p) => !room.seekers.includes(p))!,
        room.count === 6,
        `search-${room.count}`,
      );
      const miss = room.seekers[1] ?? seeker;
      if (room.count === 6)
        await miss.setViewportSize({ width: 375, height: 812 });
      const canvas = miss.getByTestId('gameplay-canvas').locator('canvas');
      await expect(canvas).toBeVisible();
      await canvas.scrollIntoViewIfNeeded();
      const box = (await canvas.boundingBox())!;
      if (room.count === 6) await miss.touchscreen.tap(box.x + 10, box.y + 10);
      else await canvas.click({ position: { x: 10, y: 10 } });
      await expect.poll(() => guesses.get(miss)!.length).toBe(1);
      await expect(miss.getByTestId('guess-feedback')).toContainText('Miss');
      await miss
        .locator('#gameplay-panel')
        .screenshot({ path: `test-results/ticket-06/miss-${room.count}.png` });
      const sent = guesses.get(miss)!;
      expect(sent).toHaveLength(1);
      expect(Boolean(sent[0]!.touch)).toBe(room.count === 6);
      if (miss === seeker)
        await expect
          .poll(
            () => (latest.get(seeker)?.self.cooldownUntil ?? 0) - Date.now(),
          )
          .toBeLessThanOrEqual(0);
      else expect(latest.get(seeker)?.self.cooldownUntil).toBeNull();
      const targets = [...latest.get(seeker)!.hiders].sort((a, b) => b.z - a.z);
      for (const target of targets) {
        await seeker
          .getByRole('button', { name: `Picture ${target.slot}`, exact: true })
          .click();
        await expect
          .poll(() => latest.get(seeker)?.self.viewedSlot)
          .toBe(target.slot);
        const surface = seeker.getByTestId('gameplay-canvas').locator('canvas');
        const bounds = (await surface.boundingBox())!;
        await surface.click({
          position: { x: target.x * bounds.width, y: target.y * bounds.height },
        });
        await expect
          .poll(() => latest.get(seeker)?.caughtIds.includes(target.playerId))
          .toBe(true);
      }
      for (const page of room.pages) {
        await expect(
          page.getByRole('heading', { name: 'Seekers win!', exact: true }),
        ).toBeVisible();
        expect(latest.get(page)?.room.phase).toBe('complete');
        expect(latest.get(page)?.hiders).toEqual([]);
      }
      // CSS backgrounds and masks can still be decoding after the result text
      // appears. Wait for the actual artwork before taking visual evidence.
      await seeker.evaluate(async () => {
        await Promise.all(
          [
            '/sketchbook/stillwater.png',
            '/sketchbook/watercolor.png',
            '/sketchbook/stroke.svg',
          ].map(async (url) => {
            const image = new Image();
            image.src = url;
            await image.decode();
          }),
        );
      });
      await seeker.locator('#gameplay-panel').screenshot({
        path: `test-results/ticket-06/win-${room.count}-desktop.png`,
      });
      await seeker.setViewportSize({ width: 375, height: 812 });
      expect(
        await seeker.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await seeker.locator('#gameplay-panel').screenshot({
        path: `test-results/ticket-06/win-${room.count}-touch.png`,
      });
      expect(
        guesses
          .get(seeker)!
          .slice(miss === seeker ? 1 : 0)
          .every((g) => !g.touch),
      ).toBe(true);
    }
  } finally {
    for (const context of contexts) await context.close();
  }
});
