import { expect, test } from '@playwright/test';
import { PRESETS } from '@brush-and-seek/protocol';
import type { LobbyAction, View } from '@brush-and-seek/protocol';

for (const count of [2, 6])
  for (const width of [1366, 375]) {
    test(`10: ${count} seats flip and spin with keyboard and touch controls at ${width}px`, async ({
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
          x: 0.5,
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
          const action = JSON.parse(String(message)) as LobbyAction;
          sent.push(action);
          const own = view.hiders[0]!;
          if (action.type === 'hider.flip')
            own.facing = own.facing === 'left' ? 'right' : 'left';
          if (action.type === 'hider.update') {
            view.self.nextSeq = action.data.seq + 1;
            own.spinAngle =
              (own.spinAngle +
                Math.sign(action.data.turn ?? 0) *
                  Math.min(
                    Math.abs(action.data.turn ?? 0) * 0.05,
                    action.data.turnDegrees ?? Infinity,
                  ) +
                360) %
              360;
          }
          if (action.type === 'hider.flip' || action.type === 'hider.update') {
            emit();
            socket.send(
              JSON.stringify({
                type: 'action.ack',
                replyTo: action.id,
                matchId: 'pose',
                revision: view.room.revision,
                serverAt: Date.now(),
                data: {},
              }),
            );
          }
        });
        emit();
      });
      try {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/?room=TESTROOM');
        const flip = page.getByRole('button', {
          name: 'Flip horizontally',
          exact: true,
        });
        await flip.click();
        await expect
          .poll(() => sent.filter((a) => a.type === 'hider.flip').length)
          .toBe(1);
        const canvas = page.getByTestId('gameplay-canvas').locator('canvas');
        await canvas.focus();
        await page.keyboard.press('f');
        await expect
          .poll(() => sent.filter((a) => a.type === 'hider.flip').length)
          .toBe(2);
        await page.keyboard.down('e');
        await expect
          .poll(() =>
            sent.some((a) => a.type === 'hider.update' && a.data.turn === 360),
          )
          .toBe(true);
        await page.keyboard.up('e');
        await expect
          .poll(() => sent.filter((a) => a.type === 'hider.update').at(-1))
          .toMatchObject({ data: { turn: 0 } });
        await page.getByRole('button', { name: 'Pose', exact: true }).click();
        const dial = page.getByRole('button', { name: 'Spin', exact: true });
        await expect(dial).toBeVisible();
        const box = (await dial.boundingBox())!;
        const touch = width === 375 ? await context.newCDPSession(page) : null;
        if (touch) {
          await touch.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [{ x: box.x + box.width / 2, y: box.y + 5, id: 1 }],
          });
          await touch.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [
              { x: box.x + box.width - 5, y: box.y + box.height / 2, id: 1 },
            ],
          });
        } else {
          await page.mouse.move(box.x + box.width / 2, box.y + 5);
          await page.mouse.down();
          await page.mouse.move(box.x + box.width - 5, box.y + box.height / 2, {
            steps: 5,
          });
        }
        await expect
          .poll(() =>
            sent.some(
              (a) =>
                a.type === 'hider.update' && a.data.turnDegrees !== undefined,
            ),
          )
          .toBe(true);
        if (touch)
          await touch.send('Input.dispatchTouchEvent', {
            type: 'touchEnd',
            touchPoints: [],
          });
        else await page.mouse.up();
        await expect
          .poll(() => sent.filter((a) => a.type === 'hider.update').at(-1))
          .toMatchObject({ data: { turn: 0 } });
        if (width === 1366) {
          // A legacy 960x600 picture stretches to the 960x540 scene: rotation
          // must happen in picture pixels before the display stretch.
          const original = view.pictures.map((p) => ({ ...p }));
          view.pictures = view.pictures.map((p) => ({
            ...p,
            height: 600,
            url: p.url.replace('/v2/', '/v1/').replace('.png', '.svg'),
          }));
          view.hiders[0]!.spinAngle = 90;
          emit!();
          await expect(page.locator('[data-spin-value]')).toHaveText('90°');
          await page.getByRole('button', { name: 'Pose', exact: true }).click();
          const shot = await canvas.screenshot();
          const white = await page.evaluate(
            async ({ png, x, y }) => {
              const image = new Image();
              image.src = 'data:image/png;base64,' + png;
              await image.decode();
              const c = document.createElement('canvas');
              c.width = image.width;
              c.height = image.height;
              const ctx = c.getContext('2d')!;
              ctx.drawImage(image, 0, 0);
              const pixel = ctx.getImageData(
                Math.floor(x * image.width),
                Math.floor(y * image.height),
                1,
                1,
              ).data;
              return pixel[0]! > 245 && pixel[1]! > 245 && pixel[2]! > 245;
            },
            {
              png: shot.toString('base64'),
              x: 0.5 + (112 * (90 / 201)) / 960,
              y: 0.5,
            },
          );
          expect(white).toBe(true);
          view.pictures = original;
          emit!();
          await page.getByRole('button', { name: 'Pose', exact: true }).click();
        }
        await dial.focus();
        await page.keyboard.down('ArrowRight');
        await expect
          .poll(() => sent.filter((a) => a.type === 'hider.update').at(-1))
          .toMatchObject({ data: { turn: 360, move: [0, 0] } });
        await page.keyboard.up('ArrowRight');
        await expect
          .poll(() => sent.filter((a) => a.type === 'hider.update').at(-1))
          .toMatchObject({ data: { turn: 0, move: [0, 0] } });
        await page.screenshot({
          fullPage: true,
          path: `test-results/ticket-10/controls-${count}-${width}.png`,
        });
        view.room.phase = 'search';
        view.searchStartedAt = Date.now();
        view.deadlineAt = Date.now() + 120000;
        view.hiders[0]!.pendingPose = {
          toPose: 'crouching',
          completesAt: Date.now() + 2000,
        };
        emit!();
        await expect(flip).toBeDisabled();
        await expect(dial).toBeDisabled();
        view.hiders[0]!.pendingPose = null;
        view.hiders[0]!.flipUntil = Date.now() + 500;
        emit!();
        await expect(page.locator('[data-flip-countdown]')).toBeVisible();
        await expect(page.locator('[data-flip-countdown]')).toHaveText(
          /0\.[1-5]/,
        );
        await page.screenshot({
          fullPage: true,
          path: `test-results/ticket-10/cooldown-${count}-${width}.png`,
        });
        view.hiders[0]!.pendingPose = {
          toPose: 'crouching',
          completesAt: Date.now() + 2000,
        };
        emit!();
        const spins = sent.filter(
          (a) => a.type === 'hider.update' && !!a.data.turn,
        ).length;
        await page.keyboard.press('e');
        await page.keyboard.press('f');
        expect(
          sent.filter((a) => a.type === 'hider.update' && !!a.data.turn),
        ).toHaveLength(spins);
        await expect
          .poll(async () =>
            page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          )
          .toBe(true);
      } finally {
        await context.close();
      }
    });
  }
