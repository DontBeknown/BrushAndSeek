import { expect, test } from '@playwright/test';
import { PRESETS } from '@brush-and-seek/protocol';
import type { LobbyAction, View } from '@brush-and-seek/protocol';

for (const count of [2, 6])
  for (const width of [1366, 375]) {
    test(`09: ${count} seats choose Poses and paint during a Search delay at ${width}px`, async ({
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
      let emit: (() => void) | undefined;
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
          if (a.type === 'hider.pose') {
            if (view.room.phase === 'hiding') {
              own.pose = a.data.pose;
              own.poseRevision = (own.poseRevision ?? 0) + 1;
            } else
              own.pendingPose = {
                toPose: a.data.pose,
                completesAt: Date.now() + 2000,
              };
            emit!();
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
            emit!();
          }
        });
        emit();
      });
      try {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/?room=TESTROOM');
        await page.getByRole('button', { name: 'Pose', exact: true }).click();
        const crouch = page.getByRole('combobox', {
          name: 'Pose',
          exact: true,
        });
        await expect(crouch).toBeVisible();
        await crouch.selectOption('crouching');
        await expect(crouch).toHaveValue('crouching');
        view.room.phase = 'search';
        view.deadlineAt = Date.now() + 120000;
        view.searchStartedAt = Date.now();
        emit!();
        await crouch.selectOption('arms-raised');
        await expect(page.getByTestId('pose-status')).toContainText(
          'Changing to Arms raised',
        );
        await expect(crouch).toBeDisabled();
        const panel = page.getByTestId('gameplay-canvas').locator('canvas');
        await expect(panel).toBeVisible();
        await page.screenshot({
          fullPage: true,
          path: `test-results/ticket-09/pending-${count}-${width}.png`,
        });
        await page.getByRole('button', { name: 'Pose', exact: true }).click();
        await panel.click({
          position: {
            x: (await panel.boundingBox())!.width / 2,
            y: (await panel.boundingBox())!.height / 2,
          },
        });
        await expect
          .poll(() =>
            sent.some(
              (a) =>
                a.type === 'hider.update' &&
                a.data.poseRevision === 1 &&
                a.data.strokes.length > 0,
            ),
          )
          .toBe(true);
        const own = view.hiders[0]!;
        own.pose = 'arms-raised';
        own.poseRevision = 2;
        own.pendingPose = null;
        emit!();
        await page.getByRole('button', { name: 'Pose', exact: true }).click();
        await expect(crouch).toHaveValue('arms-raised');
        await page.screenshot({
          fullPage: true,
          path: `test-results/ticket-09/changed-${count}-${width}.png`,
        });
      } finally {
        await context.close();
      }
    });
  }
