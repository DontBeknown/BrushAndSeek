import { expect, test } from '@playwright/test';
import { PRESETS } from '@brush-and-seek/protocol';
import type { LobbyAction, View } from '@brush-and-seek/protocol';

for (const count of [2, 6])
  for (const width of [1366, 375, 812, 768]) {
    test(`08: ${count} seats paint and move at ${width}px`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        ignoreHTTPSErrors: true,
        hasTouch: true,
        viewport: {
          width,
          height:
            width === 375
              ? 812
              : width === 812
                ? 375
                : width === 768
                  ? 1024
                  : 768,
        },
      });
      const page = await context.newPage(),
        sent: LobbyAction[] = [];
      const at = Date.now();
      const view: View = {
        room: {
          roomId: 'TESTROOM',
          selfId: 'p1',
          hostPlayerId: 'p1',
          players: Array.from({ length: count }, (_, i) => ({
            playerId: `p${i + 1}`,
            displayName: `Guest ${i + 1}`,
            connected: true,
          })),
          seekerSlots: count === 2 ? 1 : 2,
          hiderSlots: count === 2 ? 1 : 4,
          phase: 'hiding',
          matchId: 'paint',
          revision: 1,
        },
        assignments: Array.from({ length: count }, (_, i) => ({
          playerId: `p${i + 1}`,
          role: i < (count === 2 ? 1 : 4) ? 'hider' : 'seeker',
        })),
        pickerId: `p${count}`,
        pictures: PRESETS.map((p, i) => ({
          ...p,
          slot: i + 1,
          kind: 'preset',
        })),
        filledSlots: [1, 2, 3, 4],
        deadlineAt: at + 90_000,
        searchStartedAt: null,
        uvMapVersion: 'v1',
        graceUntil: null,
        readyIds: [],
        caughtIds: [],
        hiders: Array.from({ length: count === 2 ? 1 : 4 }, (_, i) => ({
          playerId: `p${i + 1}`,
          slot: i + 1,
          x: 0.5,
          y: 0.5,
          z: i,
          pose: 'standing',
          facing: 'right',
          spinAngle: 0,
          strokes: [],
          pendingSwitch: null,
        })),
        self: { nextSeq: 1, viewedSlot: null, cooldownUntil: null },
        winner: null,
      };
      await page.routeWebSocket('**/socket', (socket) => {
        socket.onMessage((message) => {
          const action = JSON.parse(String(message)) as LobbyAction;
          sent.push(action);
          if (action.type === 'hider.update') {
            view.self.nextSeq = action.data.seq + 1;
            view.hiders[0]!.strokes.push(
              ...action.data.strokes.map((f) => ({
                ...f,
                drawingPose: 'standing' as const,
              })),
            );
            view.room.revision++;
            socket.send(
              JSON.stringify({
                type: 'state.snapshot',
                matchId: 'paint',
                revision: view.room.revision,
                serverAt: Date.now(),
                data: view,
              }),
            );
          }
        });
        socket.send(
          JSON.stringify({
            type: 'state.snapshot',
            matchId: 'paint',
            revision: 1,
            serverAt: at,
            data: view,
          }),
        );
      });
      try {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/?room=TESTROOM');
        const panel = page.getByTestId('gameplay-canvas').locator('canvas');
        await expect(panel).toBeVisible();
        const selectedBrush = page.getByRole('button', {
          name: 'Brush',
          exact: true,
        });
        await selectedBrush.focus();
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
        await expect(selectedBrush).toBeFocused();
        await expect(selectedBrush).toHaveCSS('outline-style', 'solid');
        await expect(selectedBrush).toHaveCSS(
          'outline-color',
          'rgb(242, 238, 220)',
        );
        await page.screenshot({
          fullPage: true,
          path: `test-results/ui-04/focus-${count}-${width}.png`,
        });
        await page
          .getByRole('button', {
            name: 'Color and brush settings',
            exact: true,
          })
          .click();
        const size = page.getByLabel('Brush size');
        const cursor = page.locator('.paint-cursor');
        await size.fill('50');
        await panel.hover();
        await expect(cursor).toBeVisible();
        await expect(panel).toHaveCSS('cursor', 'none');
        const large = (await cursor.boundingBox())!.width;
        await size.fill('25');
        await panel.hover();
        expect((await cursor.boundingBox())!.width).toBeCloseTo(large / 2, 1);
        await page.getByLabel('Brush opacity').fill('50');
        await page.getByLabel('Brush color').fill('#547a39');
        const dropper = page
          .getByRole('group', { name: 'Hider tools' })
          .getByRole('button', { name: 'Pick color' });
        await dropper.click();
        await expect(dropper).toHaveAttribute('aria-pressed', 'true');
        const palette = page.locator('#brush-palette');
        expect(
          await palette.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true);
        await panel.click();
        await expect(dropper).toHaveAttribute('aria-pressed', 'false');
        await expect(page.getByLabel('Brush color')).not.toHaveValue('#547a39');
        expect(
          sent.some((a) => a.type === 'hider.update' && a.data.strokes.length),
        ).toBe(false);
        const picked = await page.getByLabel('Brush color').inputValue();
        await page.screenshot({
          fullPage: true,
          path: `test-results/ui-04/brush-${count}-${width}.png`,
        });
        await panel.scrollIntoViewIfNeeded();
        const box = (await panel.boundingBox())!;
        await page
          .getByTestId('gameplay-canvas')
          .evaluate((el) => el.focus({ preventScroll: true }));
        await page.keyboard.down('ArrowRight');
        await page.mouse.move(
          box.x + box.width / 2,
          box.y + box.height / 2 - 3,
        );
        await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
          steps: 8,
        });
        await page.mouse.up();
        await expect(dropper).toBeVisible();
        await expect
          .poll(
            () =>
              sent.filter(
                (a) => a.type === 'hider.update' && a.data.strokes.length > 0,
              ).length,
          )
          .toBeGreaterThan(0);
        await page.keyboard.up('ArrowRight');
        const paint = sent
          .filter((a) => a.type === 'hider.update')
          .flatMap((a) => a.data.strokes);
        expect(paint[0]).toMatchObject({
          color: picked,
          size: 0.25,
          opacity: 0.5,
        });
        expect(
          sent.some(
            (a) =>
              a.type === 'hider.update' &&
              a.data.move[0] === 1 &&
              a.data.strokes.length,
          ),
        ).toBe(true);
        await page.getByRole('button', { name: 'Eraser', exact: true }).click();
        await panel.click({
          position: { x: box.width / 2, y: box.height / 2 },
        });
        await expect
          .poll(() =>
            sent.some(
              (a) =>
                a.type === 'hider.update' &&
                a.data.strokes.some(
                  (s) => s.color === '#FFFFFF' && s.opacity === 1,
                ),
            ),
          )
          .toBe(true);
        const normalCursor = await page
          .locator('.paint-cursor')
          .evaluate((el) => parseFloat((el as HTMLElement).style.width));
        await page
          .getByRole('button', { name: 'Zoom around Hider', exact: true })
          .click();
        await expect(
          page.getByRole('button', { name: 'Zoom around Hider', exact: true }),
        ).toHaveAttribute('aria-pressed', 'true');
        await expect
          .poll(() =>
            page
              .locator('.paint-cursor')
              .evaluate((el) => parseFloat((el as HTMLElement).style.width)),
          )
          .toBeCloseTo(normalCursor * 3, 1);
        await panel.click({
          position: { x: box.width / 2, y: box.height / 2 },
        });
        await page.keyboard.press('z');
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        await page.getByTestId('gameplay-canvas').screenshot({
          path: `test-results/ticket-08/main-${count}-${width}.png`,
        });
        await page.screenshot({
          path: `test-results/ticket-08/tools-${count}-${width}.png`,
        });
        // Keep the first Move contact captured while a second contact paints.
        if (width === 1366) {
          await page.setViewportSize({ width, height: 1100 });
          await page.getByTestId('gameplay-canvas').scrollIntoViewIfNeeded();
          const main = (await page
            .getByTestId('gameplay-canvas')
            .locator('canvas')
            .boundingBox())!;
          await page.getByRole('button', { name: 'Move', exact: true }).click();
          const cdp = await context.newCDPSession(page);
          const contact = {
            id: 1,
            x: main.x + main.width / 2,
            y: main.y + main.height / 2,
          };
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [contact],
          });
          await page.keyboard.press('b');
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [contact, { id: 2, x: contact.x, y: contact.y - 5 }],
          });
          await expect
            .poll(() =>
              sent.some(
                (a) =>
                  a.type === 'hider.update' &&
                  a.data.dragTarget &&
                  a.data.strokes.length,
              ),
            )
            .toBe(true);
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchEnd',
            touchPoints: [],
          });
          await cdp.detach();
        } else {
          await panel.scrollIntoViewIfNeeded();
          const touch = (await panel.boundingBox())!;
          const previous = sent
            .filter((a) => a.type === 'hider.update')
            .flatMap((a) => a.data.strokes)
            .filter((s) => s.begin).length;
          await page.touchscreen.tap(
            touch.x + touch.width / 2,
            touch.y + touch.height / 2,
          );
          await expect
            .poll(
              () =>
                sent
                  .filter((a) => a.type === 'hider.update')
                  .flatMap((a) => a.data.strokes)
                  .filter((s) => s.begin).length,
            )
            .toBeGreaterThan(previous);
        }
      } finally {
        await context.close();
      }
    });
  }
