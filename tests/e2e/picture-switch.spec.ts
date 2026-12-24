import { expect, test } from '@playwright/test';
import { PRESETS } from '@brush-and-seek/protocol';
import type { LobbyAction, View } from '@brush-and-seek/protocol';

for (const count of [2, 6])
  for (const width of [1366, 375]) {
    test(`11: ${count} seats switch pictures and paint in the source during pursuit at ${width}px`, async ({
      browser,
    }) => {
      const context = await browser.newContext({
        ignoreHTTPSErrors: true,
        hasTouch: true,
        viewport: { width, height: width === 375 ? 812 : 768 },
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
          matchId: 'pose',
          revision: 1,
        },
        assignments: Array.from({ length: count }, (_, i) => ({
          playerId: `p${i + 1}`,
          role: i < (count === 2 ? 1 : 4) ? 'hider' : 'seeker',
        })),
        pickerId: `p${count}`,
        pictures: PRESETS.map((p, i) => ({
          ...p,
          kind: 'preset',
          slot: i + 1,
        })),
        filledSlots: [1, 2, 3, 4],
        deadlineAt: at + 90000,
        searchStartedAt: null,
        uvMapVersion: 'v1',
        graceUntil: null,
        readyIds: [],
        caughtIds: [],
        hiders: Array.from({ length: count === 2 ? 1 : 4 }, (_, i) => ({
          playerId: `p${i + 1}`,
          slot: i + 1,
          x: i === 0 ? 0.5 : 0.25,
          y: 0.5,
          z: i,
          pose: 'standing',
          poseRevision: 0,
          pendingPose: null,
          facing: 'right',
          spinAngle: 0,
          strokes: [],
          pendingSwitch: null,
        })),
        self: { nextSeq: 1, viewedSlot: null, cooldownUntil: null },
        winner: null,
      };
      let emit: () => void;
      await page.routeWebSocket('**/socket', (socket) => {
        emit = () => {
          view.room.revision++;
          socket.send(
            JSON.stringify({
              type: 'state.snapshot',
              matchId: 'pose',
              revision: view.room.revision,
              serverAt: Date.now(),
              data: view,
            }),
          );
        };
        socket.onMessage((message) => {
          const a = JSON.parse(String(message)) as LobbyAction;
          sent.push(a);
          const own = view.hiders[0]!;
          if (a.type === 'hider.switch') {
            if (view.room.phase === 'hiding') {
              own.slot = a.data.slot;
              own.switchRevision = (own.switchRevision ?? 0) + 1;
            } else
              own.pendingSwitch = {
                toSlot: a.data.slot,
                completesAt: Date.now() + 2000,
              };
            emit();
            socket.send(
              JSON.stringify({
                type: 'action.ack',
                replyTo: a.id,
                matchId: 'pose',
                revision: view.room.revision,
                serverAt: Date.now(),
                data: {},
              }),
            );
          }
          if (a.type === 'hider.update') {
            own.strokes.push(
              ...a.data.strokes.map((s) => ({ ...s, drawingPose: own.pose })),
            );
            view.self.nextSeq = a.data.seq + 1;
            emit();
          }
        });
        emit();
      });
      try {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/?room=TESTROOM');
        const canvas = page.getByTestId('gameplay-canvas').locator('canvas');
        await expect(canvas).toBeVisible();
        await canvas.focus();
        await page.keyboard.press('2');
        const picture2 = page.getByRole('button', {
          name: 'Picture 2',
          exact: true,
        });
        await expect(picture2).toHaveAttribute('aria-pressed', 'true');
        expect(sent.filter((a) => a.type === 'hider.switch')).toMatchObject([
          { data: { slot: 2 } },
        ]);
        view.room.phase = 'search';
        view.searchStartedAt = Date.now();
        view.deadlineAt = Date.now() + 120000;
        emit!();
        const target = page.getByRole('button', {
          name: 'Picture 3',
          exact: true,
        });
        if (width === 375) {
          const r = (await target.boundingBox())!;
          await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
        } else await target.click();
        await expect(page.getByTestId('guess-feedback')).toContainText(
          'Still visible',
        );
        await expect(target).toHaveClass(/switching/);
        await expect(picture2).toHaveAttribute('aria-pressed', 'true');
        await expect(
          page.getByRole('button', { name: 'Flip horizontally', exact: true }),
        ).toBeDisabled();
        await page.screenshot({
          fullPage: true,
          path: `test-results/ticket-11/pending-${count}-${width}.png`,
        });
        await canvas.focus();
        await page.keyboard.press('4');
        expect(sent.filter((a) => a.type === 'hider.switch')).toHaveLength(2);
        await canvas.click({
          position: {
            x: (await canvas.boundingBox())!.width / 2,
            y: (await canvas.boundingBox())!.height / 2,
          },
        });
        await expect
          .poll(() =>
            sent.some(
              (a) =>
                a.type === 'hider.update' &&
                a.data.switchRevision === 1 &&
                a.data.strokes.length > 0,
            ),
          )
          .toBe(true);
        const deadline = view.hiders[0]!.pendingSwitch!.completesAt;
        await page.reload();
        await expect(page.getByTestId('guess-feedback')).toContainText(
          'Still visible',
        );
        expect(view.hiders[0]!.pendingSwitch!.completesAt).toBe(deadline);
        const heldBox = (await canvas.boundingBox())!;
        await page.mouse.move(
          heldBox.x + heldBox.width / 2,
          heldBox.y + heldBox.height / 2,
        );
        await page.mouse.down();
        const beforeArrival = sent.length;
        await expect
          .poll(() =>
            sent
              .slice(beforeArrival)
              .some(
                (a) => a.type === 'hider.update' && a.data.strokes.length > 0,
              ),
          )
          .toBe(true);
        const own = view.hiders[0]!;
        own.slot = 3;
        own.switchRevision = 2;
        own.pendingSwitch = null;

        emit!();
        await expect(target).toHaveAttribute('aria-pressed', 'true');
        await expect(target).not.toHaveClass(/switching/);
        await page.mouse.move(
          heldBox.x + heldBox.width / 2 + 10,
          heldBox.y + heldBox.height / 2,
        );
        await page.mouse.up();
        // Observe two complete batching intervals after releasing the old contact.
        await page.waitForTimeout(120);
        await expect
          .poll(
            () =>
              sent
                .slice(beforeArrival)
                .filter(
                  (a) =>
                    a.type === 'hider.update' &&
                    a.data.switchRevision === 2 &&
                    a.data.strokes.length > 0,
                ).length,
          )
          .toBe(0);
        await expect(
          page.getByRole('button', { name: 'Flip horizontally', exact: true }),
        ).toBeEnabled();
        await page.screenshot({
          fullPage: true,
          path: `test-results/ticket-11/arrived-${count}-${width}.png`,
        });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
      } finally {
        await context.close();
      }
    });
  }
