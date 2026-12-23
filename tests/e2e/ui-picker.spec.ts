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
