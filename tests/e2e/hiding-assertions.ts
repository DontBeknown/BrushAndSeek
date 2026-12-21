import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { viewSchema } from '@brush-and-seek/protocol';
import type { View } from '@brush-and-seek/protocol';

const observed = new WeakMap<
  Page,
  { latest: View | null; privateLeaks: boolean; readySent: number }
>();
export function observeHiding(page: Page): Page {
  const state = {
    latest: null as View | null,
    privateLeaks: false,
    readySent: 0,
  };
  observed.set(page, state);
  page.on('websocket', (socket) => {
    socket.on('framesent', ({ payload }) => {
      const action = JSON.parse(String(payload)) as { type?: string };
      if (action.type === 'pictures.ready') state.readySent++;
    });
    socket.on('framereceived', ({ payload }) => {
      const frame = JSON.parse(String(payload)) as { data?: unknown };
      const parsed = viewSchema.safeParse(frame.data);
      if (!parsed.success) return;
      const view = parsed.data;
      state.latest = view;
      const seeker = view.assignments.some(
        (p) => p.playerId === view.room.selfId && p.role === 'seeker',
      );
      if (
        seeker &&
        ['hiding', 'loading'].includes(view.room.phase) &&
        view.hiders.length !== 0
      )
        state.privateLeaks = true;
    });
  });
  return page;
}
export async function verifyHiding(pages: Page[]) {
  for (const page of pages) {
    const state = observed.get(page)!;
    await expect(page.getByTestId('gameplay-status')).toContainText('Hiding');
    const seeker = (
      await page.getByTestId('self-role').textContent()
    )?.includes('Seeker');
    if (seeker) {
      await expect(page.getByTestId('seeker-waiting')).toBeVisible();
      await expect(page.getByTestId('gameplay-canvas')).toBeHidden();
      await expect.poll(() => state.readySent).toBe(1);
      expect(state.privateLeaks).toBe(false);
      expect(state.latest?.hiders).toHaveLength(0);
    } else {
      const self = state.latest?.hiders.find(
        (h) => h.playerId === state.latest?.room.selfId,
      );
      expect(self).toBeDefined();
      await expect(
        page.getByTestId('gameplay-canvas').locator('canvas'),
      ).toBeVisible();
      await expect(
        page.getByRole('button', {
          name: `Picture ${self!.slot}`,
          exact: true,
        }),
      ).toHaveAttribute('aria-pressed', 'true');
      // Read the rendered result, rather than only checking that a canvas exists.
      await expect
        .poll(async () => {
          const screenshot = await page
            .getByTestId('gameplay-canvas')
            .screenshot();
          return page.evaluate(
            async ({ png, x, y }) => {
              const image = new Image();
              image.src = `data:image/png;base64,${png}`;
              await image.decode();
              const canvas = document.createElement('canvas');
              canvas.width = image.width;
              canvas.height = image.height;
              const context = canvas.getContext('2d')!;
              context.drawImage(image, 0, 0);
              return [
                ...context.getImageData(
                  Math.floor(x * image.width),
                  Math.floor(y * image.height),
                  1,
                  1,
                ).data,
              ];
            },
            { png: screenshot.toString('base64'), x: self!.x, y: self!.y },
          );
        })
        .toEqual([255, 255, 255, 255]);
    }
  }
}
