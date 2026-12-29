import { expect } from '@playwright/test';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import {
  PRESETS,
  lobbyActionSchema,
  seatSchema,
  serverEventSchema,
  viewSchema,
} from '@brush-and-seek/protocol';
import type { View } from '@brush-and-seek/protocol';
import { configureTeams } from './ui-actions.ts';

function readFrame(payload: string | Buffer): unknown {
  try {
    return JSON.parse(String(payload));
  } catch {
    return undefined;
  }
}

export async function playtest(
  browser: Browser,
  baseURL: string,
  count: 2 | 6,
  options: {
    repeat?: boolean;
    playRound?: (
      host: Page,
      seeker: Page,
      hider: Page,
      slot: number,
    ) => Promise<void>;
    record?: (kind: 'request' | 'message') => void;
    guess?: (roundTripMs: number | null) => void;
    rejection?: (code: string) => void;
  } = {},
) {
  const contexts: BrowserContext[] = [],
    pages: Page[] = [],
    views = new Map<Page, View>(),
    pendingGuesses = new Set<Map<string, number>>();
  let privacyFailure = false;
  const own = (page: Page) =>
    views
      .get(page)
      ?.hiders.find((h) => h.playerId === views.get(page)?.room.selfId);
  const canvas = (page: Page) =>
    page.getByTestId('gameplay-canvas').locator('canvas');
  async function continuousInput(page: Page, untilAt: number) {
    let key = '';
    const surface = canvas(page);
    await surface.scrollIntoViewIfNeeded();
    const initial = own(page)!,
      bounds = (await surface.boundingBox())!;
    await page.mouse.move(
      bounds.x + initial.x * bounds.width,
      bounds.y + initial.y * bounds.height,
    );
    await page.mouse.down();
    try {
      while (views.get(page)?.room.phase === 'hiding' && Date.now() < untilAt) {
        const body = own(page)!;
        const next =
          !key || body.x < 0.2
            ? 'ArrowRight'
            : body.x > 0.8
              ? 'ArrowLeft'
              : key;
        if (next !== key) {
          if (key) await page.keyboard.up(key);
          await page.keyboard.down(next);
          key = next;
        }
        const box = (await surface.boundingBox())!;
        await page.mouse.move(
          box.x + body.x * box.width,
          box.y + body.y * box.height,
          { steps: 3 },
        );
        await page.waitForTimeout(50);
      }
    } finally {
      if (key) await page.keyboard.up(key).catch(() => {});
      await page.mouse.up().catch(() => {});
    }
  }
  async function player(index: number) {
    const context = await browser.newContext({
      baseURL,
      ignoreHTTPSErrors: new URL(baseURL).hostname === 'localhost',
      hasTouch: !!options.playRound && index % 2 === 1,
      viewport: { width: index % 2 ? 375 : 1366, height: 812 },
    });
    contexts.push(context);
    await context.route('**/*', async (route) => {
      options.record?.('request');
      await route.continue();
    });
    const page = await context.newPage();
    const guesses = new Map<string, number>();
    pendingGuesses.add(guesses);
    page.on('websocket', (socket) => {
      socket.on('framesent', ({ payload }) => {
        options.record?.('message');
        const action = lobbyActionSchema.safeParse(readFrame(payload));
        if (action.success && action.data.type === 'seeker.guess')
          guesses.set(action.data.id, performance.now());
      });
      socket.on('framereceived', ({ payload }) => {
        const event = serverEventSchema.safeParse(readFrame(payload));
        if (!event.success) {
          privacyFailure = true;
          return;
        }
        if (event.data.type === 'error')
          options.rejection?.(event.data.data.code);
        if (event.data.type === 'guess.result' && event.data.replyTo) {
          const sentAt = guesses.get(event.data.replyTo);
          if (sentAt !== undefined) {
            options.guess?.(performance.now() - sentAt);
            guesses.delete(event.data.replyTo);
          }
        }
        if (
          /historyFromAt|checkpoint|motion|historyRecorded|completedMatches/.test(
            String(payload),
          )
        )
          privacyFailure = true;
        const parsed = viewSchema.safeParse(event.data.data);
        if (!parsed.success) return;
        const view = parsed.data;
        const seeker = view.assignments.some(
          (a) => a.playerId === view.room.selfId && a.role === 'seeker',
        );
        if (
          seeker &&
          (['hiding', 'loading'].includes(view.room.phase) ||
            (view.room.phase === 'search' &&
              !view.readyIds.includes(view.room.selfId))) &&
          view.hiders.length
        )
          privacyFailure = true;
        views.set(page, view);
      });
    });
    pages.push(page);
    return { context, page };
  }
  try {
    const host = await player(0);
    options.record?.('request');
    const created = await host.context.request.post('/api/v1/rooms', {
      headers: { Origin: baseURL },
      data: { displayName: 'Playtest host' },
    });
    expect(created.status()).toBe(201);
    const { roomId } = seatSchema.parse(await created.json());
    await host.page.goto('/?room=' + roomId);
    await expect(
      host.page.getByRole('button', { name: 'More Seekers', exact: true }),
    ).toBeEnabled();
    if (count === 6) await configureTeams(host.page);
    if (options.playRound) {
      for (const id of ['hiding-time', 'search-time']) {
        await host.page
          .locator('#' + id)
          .selectOption(id === 'hiding-time' ? '30000' : '60000');
        await expect(host.page.locator('#' + id)).toBeEnabled();
      }
    }
    for (let index = 1; index < count; index++) {
      const guest = await player(index);
      options.record?.('request');
      const joined = await guest.context.request.post(
        `/api/v1/rooms/${roomId}/join`,
        {
          headers: { Origin: baseURL },
          data: { displayName: 'Playtest guest ' + index },
        },
      );
      expect(joined.status()).toBe(201);
      await guest.page.goto('/?room=' + roomId);
      await expect(
        guest.page.getByRole('heading', { name: 'Your Lobby', exact: true }),
      ).toBeVisible();
    }
    await host.page
      .getByRole('button', { name: 'Start match', exact: true })
      .click();
    do {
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
      await expect.poll(() => views.get(host.page)?.pickerId).toBeTruthy();
      const matchId = views.get(host.page)!.room.matchId;
      const picker = pages.find(
        (p) => views.get(p)?.room.selfId === views.get(host.page)?.pickerId,
      )!;
      for (const [index, preset] of PRESETS.entries()) {
        options.record?.('request');
        const saved = await picker
          .context()
          .request.put(
            `/api/v1/rooms/${roomId}/matches/${matchId}/pictures/${index + 1}`,
            { headers: { Origin: baseURL }, data: { presetId: preset.id } },
          );
        expect(saved.status()).toBe(200);
      }
      await picker.reload();
      await picker
        .getByRole('button', { name: 'Confirm pictures', exact: true })
        .click();
      await expect
        .poll(() => pages.every((p) => views.get(p)?.room.phase === 'hiding'))
        .toBe(true);
      const hider = pages.find((p) => own(p))!;
      const seekers = pages.filter((p) =>
        views
          .get(p)!
          .assignments.some(
            (a) =>
              a.playerId === views.get(p)!.room.selfId && a.role === 'seeker',
          ),
      );
      expect(seekers.length).toBe(count === 2 ? 1 : 2);
      const body = own(hider)!;
      if (options.playRound) {
        await options.playRound(host.page, seekers[0]!, hider, body.slot);
        expect(privacyFailure).toBe(false);
        return;
      }
      const surface = canvas(hider);
      await expect(surface).toBeVisible();
      await surface.scrollIntoViewIfNeeded();
      await surface.hover();
      await expect(hider.locator('.paint-cursor')).toBeVisible({
        timeout: 15000,
      });
      // A fixed offset from the Hip Anchor can miss the lying Pose on narrow screens.
      const bounds = (await surface.boundingBox())!;
      await surface.click({
        position: { x: body.x * bounds.width, y: body.y * bounds.height },
      });
      await expect
        .poll(() => own(hider)?.strokes.length ?? 0, { timeout: 15000 })
        .toBeGreaterThan(0);
      const key = body.x < 0.5 ? 'ArrowRight' : 'ArrowLeft';
      await hider.mouse.move(
        bounds.x + body.x * bounds.width,
        bounds.y + body.y * bounds.height,
      );
      await hider.mouse.down();
      await hider.keyboard.down(key);
      try {
        await expect
          .poll(() => own(hider)?.strokes.length ?? 0)
          .toBeGreaterThan(0);
        await expect
          .poll(() => Math.abs((own(hider)?.x ?? body.x) - body.x))
          .toBeGreaterThan(0.002);
      } finally {
        await hider.keyboard.up(key);
        await hider.mouse.up();
      }
      await hider.getByRole('button', { name: 'Pose', exact: true }).click();
      await hider
        .getByRole('combobox', { name: 'Pose', exact: true })
        .selectOption('crouching');
      await expect.poll(() => own(hider)?.pose).toBe('crouching');
      await hider.getByRole('button', { name: 'Pose', exact: true }).click();
      const facing = own(hider)!.facing;
      await hider.keyboard.press('f');
      await expect.poll(() => own(hider)?.facing !== facing).toBe(true);
      const angle = own(hider)!.spinAngle;
      await hider.keyboard.down('e');
      try {
        await expect.poll(() => own(hider)?.spinAngle !== angle).toBe(true);
      } finally {
        await hider.keyboard.up('e');
      }
      const paint = JSON.stringify(own(hider)!.strokes),
        deadline = views.get(hider)!.deadlineAt;
      views.delete(hider);
      await hider.reload();
      await expect
        .poll(() => JSON.stringify(own(hider)?.strokes) === paint)
        .toBe(true);
      expect(views.get(hider)!.deadlineAt === deadline).toBe(true);
      await Promise.all([
        expect
          .poll(() => views.get(seekers[0]!)?.room.phase, { timeout: 105000 })
          .toBe('search'),
        ...pages
          .filter((p) => !seekers.includes(p))
          .map((p) =>
            continuousInput(p, Date.now() + (options.repeat ? 105000 : 1000)),
          ),
      ]);
      const destination = (own(hider)!.slot % 4) + 1;
      await hider
        .getByRole('button', { name: 'Picture ' + destination, exact: true })
        .click();
      await expect.poll(() => own(hider)?.pendingSwitch !== null).toBe(true);
      views.delete(hider);
      await hider.reload();
      await expect.poll(() => own(hider)?.slot).toBe(destination);
      await expect.poll(() => own(hider)?.pendingSwitch).toBeNull();
      const seeker = seekers[0]!;
      const searchDeadline = views.get(seeker)!.deadlineAt;
      views.delete(seeker);
      await seeker.reload();
      await expect
        .poll(() =>
          views.get(seeker)?.readyIds.includes(views.get(seeker)!.room.selfId),
        )
        .toBe(true);
      expect(views.get(seeker)!.deadlineAt === searchDeadline).toBe(true);
      await expect(canvas(seeker)).toBeVisible();
      await canvas(seeker).click({ position: { x: 3, y: 3 } });
      await expect(seeker.getByTestId('guess-feedback')).toContainText('Miss');
      await expect
        .poll(() => (views.get(seeker)?.self.cooldownUntil ?? 0) <= Date.now())
        .toBe(true);
      while (views.get(seeker)!.room.phase === 'search') {
        const target = [...views.get(seeker)!.hiders].sort(
          (a, b) => b.z - a.z,
        )[0]!;
        await seeker
          .getByRole('button', { name: 'Picture ' + target.slot, exact: true })
          .click();
        await expect
          .poll(() => views.get(seeker)?.self.viewedSlot)
          .toBe(target.slot);
        const box = (await canvas(seeker).boundingBox())!;
        await canvas(seeker).click({
          position: { x: target.x * box.width, y: target.y * box.height },
        });
        await expect
          .poll(() => views.get(seeker)?.caughtIds.includes(target.playerId))
          .toBe(true);
      }
      for (const page of pages)
        await expect(
          page.getByRole('heading', { name: 'Seekers win!', exact: true }),
        ).toBeVisible();
      expect(privacyFailure).toBe(false);
      await host.page
        .getByRole('button', { name: 'Rematch', exact: true })
        .click();
      await expect
        .poll(() => views.get(host.page)?.room.matchId !== matchId)
        .toBe(true);
    } while (options.repeat);
  } finally {
    for (const guesses of pendingGuesses)
      guesses.forEach(() => options.guess?.(null));
    await Promise.all(contexts.map((c) => c.close().catch(() => {})));
  }
}
