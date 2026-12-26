import { expect, test } from '@playwright/test';
import { PRESETS } from '@brush-and-seek/protocol';
import type { View, LobbyAction } from '@brush-and-seek/protocol';
import { searchView } from './helpers/ui-view';

test('UI07: a restored v1 selection keeps its accepted gallery cards', async ({
  page,
}) => {
  const view = searchView(2);
  view.room.phase = 'selection';
  view.hiders = [];
  view.readyIds = [];
  view.pictures = PRESETS.map((p, i) => ({
    ...p,
    slot: i + 1,
    kind: 'preset',
    url: `/presets/v1/${p.id}.svg`,
    height: 600,
  }));
  await page.routeWebSocket('**/socket', (s) =>
    s.send(
      JSON.stringify({
        type: 'state.snapshot',
        matchId: 'visual',
        revision: 1,
        serverAt: Date.now(),
        data: view,
      }),
    ),
  );
  await page.goto('/?room=TESTROOM');
  await expect(
    page
      .getByRole('group', { name: 'Preset gallery' })
      .locator('[aria-pressed="true"]'),
  ).toHaveCount(4);
  await expect(
    page.getByRole('button', { name: 'Confirm pictures', exact: true }),
  ).toBeEnabled();
});

for (const width of [1366, 375])
  test(`UI03: numbered gallery restores accepted choices at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 768 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const view: View = {
      room: {
        roomId: 'TESTROOM',
        selfId: 'p1',
        hostPlayerId: 'p1',
        players: [
          { playerId: 'p1', displayName: 'Nok', connected: true },
          { playerId: 'p2', displayName: 'Mali', connected: true },
        ],
        seekerSlots: 1,
        hiderSlots: 1,
        phase: 'selection',
        matchId: 'gallery',
        revision: 1,
      },
      assignments: [
        { playerId: 'p1', role: 'seeker' },
        { playerId: 'p2', role: 'hider' },
      ],
      pickerId: 'p1',
      pictures: [],
      filledSlots: [],
      deadlineAt: Date.now() + 120000,
      searchStartedAt: null,
      uvMapVersion: 'v1',
      graceUntil: null,
      readyIds: [],
      caughtIds: [],
      hiders: [],
      self: { nextSeq: null, viewedSlot: 1, cooldownUntil: null },
      winner: null,
    };
    let emit = () => {};
    await page.route('**/pictures/*', async (route) => {
      const p = PRESETS.find(
        (p) =>
          p.id ===
          (route.request().postDataJSON() as { presetId: string }).presetId,
      )!;
      const slot = Number(route.request().url().split('/').at(-1));
      const picture = { ...p, kind: 'preset' as const, slot };
      view.pictures = view.pictures
        .filter((p) => p.slot !== slot)
        .concat(picture);
      view.filledSlots = view.pictures.map((p) => p.slot);
      emit();
      await route.fulfill({ json: picture });
    });
    await page.routeWebSocket('**/socket', (s) => {
      emit = () => {
        view.room.revision++;
        s.send(
          JSON.stringify({
            type: 'state.snapshot',
            revision: view.room.revision,
            matchId: 'gallery',
            serverAt: Date.now(),
            data: view,
          }),
        );
      };
      s.onMessage((m) => {
        const a = JSON.parse(String(m)) as LobbyAction;
        if (a.type === 'pictures.clear') {
          view.pictures = view.pictures.filter((p) => p.slot !== a.data.slot);
          view.filledSlots = view.pictures.map((p) => p.slot);
          emit();
          s.send(
            JSON.stringify({
              type: 'action.ack',
              replyTo: a.id,
              revision: view.room.revision,
              matchId: 'gallery',
              serverAt: Date.now(),
              data: {},
            }),
          );
        }
        if (a.type === 'state.sync') emit();
      });
      emit();
    });
    await page.goto('/?room=TESTROOM');
    const gallery = page.getByRole('group', { name: 'Preset gallery' });
    await expect(gallery.getByRole('button')).toHaveCount(4);
    await gallery.getByRole('button', { name: 'Meadow', exact: true }).click();
    await expect(
      gallery.getByRole('button', { name: 'Meadow', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await gallery.getByRole('button', { name: 'Meadow', exact: true }).click();
    await expect(
      gallery.getByRole('button', { name: 'Meadow', exact: true }),
    ).toHaveAttribute('aria-pressed', 'false');
    for (const p of PRESETS) {
      await gallery.getByRole('button', { name: p.name, exact: true }).click();
      await expect(
        gallery.getByRole('button', { name: p.name, exact: true }),
      ).toHaveAttribute('aria-pressed', 'true');
    }
    await expect(
      page.getByRole('button', { name: 'Confirm pictures', exact: true }),
    ).toBeEnabled();
    await page.screenshot({
      fullPage: true,
      path: `test-results/ui-03/picker-${width}.png`,
    });
  });

for (const width of [1366, 375])
  test(
    '16: serial custom picture upload at ' + width + 'px',
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 768 });
      await page.route('**/api/v1/config', (r) =>
        r.fulfill({ json: { uploadsEnabled: true } }),
      );
      const view = searchView(2);
      view.room.phase = 'selection';
      view.hiders = [];
      view.readyIds = [];
      view.searchStartedAt = null;
      let emit: () => void = () => {},
        revision = 1,
        uploads = 0;
      await page.routeWebSocket('**/socket', (socket) => {
        emit = () =>
          socket.send(
            JSON.stringify({
              type: 'state.snapshot',
              matchId: 'visual',
              revision: revision++,
              serverAt: Date.now(),
              data: view,
            }),
          );
        socket.onMessage(() => emit());
        emit();
      });
      await page.route(
        '**/api/v1/rooms/TESTROOM/matches/visual/pictures/1',
        async (route) => {
          const request = route.request();
          expect(request.headers()['content-type']).toBe('image/webp');
          expect(request.postDataBuffer()!.length).toBeLessThanOrEqual(1048576);
          uploads++;
          const picture = {
            slot: 1,
            kind: 'upload' as const,
            url: '/api/v1/rooms/TESTROOM/matches/visual/pictures/1?v=fixture',
            width: 32,
            height: 24,
          };
          view.pictures[0] = picture;
          await route.fulfill({ json: picture });
        },
      );
      let previewReads = 0;
      await page.route('**/pictures/1?v=fixture', (r) => {
        previewReads++;
        return r.fulfill({
          contentType: 'image/webp',
          path: 'apps/worker/test/fixtures/still.webp',
        });
      });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/?room=TESTROOM');
      const input = page.getByLabel('Upload picture', { exact: true });
      await expect(input).toBeEnabled();
      await expect(
        page.getByText('Other players can keep copies.', { exact: false }),
      ).toBeVisible();
      await input.setInputFiles('apps/worker/test/fixtures/still.webp');
      await expect(
        page.getByRole('button', { name: 'Picture 1 · Remove' }),
      ).toBeVisible();
      expect(uploads).toBe(1);
      await page
        .locator('[data-upload-previews] img')
        .evaluate((image) => image.setAttribute('data-identity', 'same'));
      view.pictures = view.pictures.slice(0, 3);
      view.filledSlots = [1, 2, 3];
      emit();
      emit();
      await expect(page.locator('#confirm-pictures')).toContainText('3/4');
      await expect(page.locator('[data-upload-previews] img')).toHaveAttribute(
        'data-identity',
        'same',
      );
      emit();
      await expect
        .poll(() =>
          page
            .locator('[data-upload-previews] img')
            .evaluate((image: HTMLImageElement) => image.naturalWidth),
        )
        .toBe(32);
      expect(previewReads).toBe(1);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        fullPage: true,
        path: 'test-results/ticket-16/upload-' + width + '.png',
      });
    },
  );
