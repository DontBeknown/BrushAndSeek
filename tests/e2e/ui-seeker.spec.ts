import { expect, test } from '@playwright/test';
import type { LobbyAction } from '@brush-and-seek/protocol';
import { searchView } from './helpers/ui-view';

for (const count of [2, 6] as const)
  for (const [width, height] of [
    [1366, 768],
    [375, 812],
    [812, 375],
    [768, 1024],
  ])
    test(`UI05: ${count} seats search at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width: width!, height: height! });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const view = searchView(count),
        sent: LobbyAction[] = [];
      await page.routeWebSocket('**/socket', (s) => {
        const emit = () => {
          view.room.revision++;
          s.send(
            JSON.stringify({
              type: 'state.snapshot',
              matchId: 'visual',
              revision: view.room.revision,
              serverAt: Date.now(),
              data: view,
            }),
          );
        };
        s.onMessage((m) => {
          const a = JSON.parse(String(m)) as LobbyAction;
          sent.push(a);
          if (a.type === 'seeker.view') {
            view.self.viewedSlot = a.data.slot;
            emit();
          }
          if (a.type === 'seeker.guess') {
            view.self.cooldownUntil = Date.now() + 1000;
            emit();
            s.send(
              JSON.stringify({
                type: 'guess.result',
                matchId: 'visual',
                revision: view.room.revision,
                serverAt: Date.now(),
                replyTo: a.id,
                data: {
                  outcome: 'miss',
                  caughtId: null,
                  cooldownUntil: view.self.cooldownUntil,
                },
              }),
            );
          }
        });
        emit();
      });
      await page.goto('/?room=TESTROOM');
      await expect(page.getByTestId('gameplay-status')).toContainText(
        `${count === 2 ? 1 : 4} hidden`,
      );
      const canvas = page.getByTestId('gameplay-canvas').locator('canvas');
      await expect(canvas).toBeVisible();
      await expect(
        page.getByRole('group', { name: 'Hider tools' }),
      ).toBeHidden();
      await page
        .getByRole('button', { name: 'Picture 2', exact: true })
        .click();
      await expect(
        page.getByRole('button', { name: 'Picture 2', exact: true }),
      ).toHaveAttribute('aria-pressed', 'true');
      await canvas.click({ position: { x: 10, y: 10 } });
      await expect
        .poll(() => sent.filter((a) => a.type === 'seeker.guess').length)
        .toBe(1);
      await expect(page.getByTestId('guess-feedback')).toContainText('Miss');
      await canvas.click({ position: { x: 12, y: 12 } });
      expect(sent.filter((a) => a.type === 'seeker.guess')).toHaveLength(1);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        fullPage: true,
        path: `test-results/ui-05/search-${count}-${width}.png`,
      });
    });

for (const touch of [false, true])
  test(
    '12: ' +
      (touch ? 'touch' : 'mouse') +
      ' maps a live cue and never replays it',
    async ({ browser }) => {
      const context = await browser.newContext({
          ignoreHTTPSErrors: true,
          hasTouch: touch,
          viewport: { width: touch ? 375 : 1366, height: touch ? 812 : 768 },
        }),
        page = await context.newPage();
      await page.addInitScript(() => {
        const trace: number[] = [];
        (window as unknown as { soundStops: number }).soundStops = 0;
        (window as unknown as { soundPans: number[] }).soundPans = trace;
        class FakeAudioContext {
          state = 'running';
          currentTime = 1;
          destination = {};
          latest = { pan: { value: 0 } };
          async resume() {}
          async decodeAudioData() {
            return {};
          }
          createBufferSource() {
            return {
              buffer: null,
              onended: null,
              connect: (node: unknown) => node,
              start: () => trace.push(this.latest.pan.value),
              stop: () => {
                (window as unknown as { soundStops: number }).soundStops++;
              },
              disconnect: () => {},
            };
          }
          createGain() {
            return {
              gain: { value: 0 },
              channelCount: 1,
              channelCountMode: 'explicit',
              connect: (node: unknown) => node,
              disconnect: () => {},
            };
          }
          createStereoPanner() {
            const node = {
              pan: { value: 0 },
              connect: (to: unknown) => to,
              disconnect: () => {},
            };
            this.latest = node;
            return node;
          }
        }
        window.AudioContext =
          FakeAudioContext as unknown as typeof AudioContext;
      });
      await page.route('**/audio/hider-cue.wav', (r) =>
        r.fulfill({ status: 200, body: 'test decoder fixture' }),
      );
      let at = Date.now();
      const view = searchView(6);
      view.searchStartedAt = at - 60000;
      view.deadlineAt = at + 60000;
      let cue: () => void = () => {};
      let finish: () => void = () => {};
      await page.routeWebSocket('**/socket', (socket) => {
        socket.send(
          JSON.stringify({
            type: 'state.snapshot',
            matchId: 'visual',
            revision: 1,
            serverAt: at,
            data: view,
          }),
        );
        finish = () => {
          view.room.phase = 'complete';
          view.winner = 'seekers';
          view.caughtIds = view.hiders.map((h) => h.playerId);
          view.hiders = [];
          socket.send(
            JSON.stringify({
              type: 'state.snapshot',
              matchId: 'visual',
              revision: 3,
              serverAt: at,
              data: view,
            }),
          );
        };
        let sampled = false;
        cue = () => {
          if (!sampled) {
            sampled = true;
            at = Date.now();
            view.searchStartedAt = at - 60000;
            view.deadlineAt = at + 60000;
            socket.send(
              JSON.stringify({
                type: 'state.snapshot',
                matchId: 'visual',
                revision: 2,
                serverAt: at,
                data: view,
              }),
            );
          }
          socket.send(
            JSON.stringify({
              type: 'sound.cue',
              matchId: 'visual',
              revision: 2,
              serverAt: at,
              data: { slot: 1, sources: [{ x: 0.4 }] },
            }),
          );
        };
      });
      try {
        await page.goto('/?room=TESTROOM');
        const canvas = page.getByTestId('gameplay-canvas').locator('canvas');
        await expect(canvas).toBeVisible();
        await page
          .getByRole('button', { name: 'Enable sound', exact: true })
          .click();
        await expect(
          page.getByRole('button', { name: 'Mute sound', exact: true }),
        ).toBeVisible();
        const box = (await canvas.boundingBox())!;
        if (touch)
          await test.step('Touch picture at 20%', () =>
            page.touchscreen.tap(
              box.x + box.width * 0.2,
              box.y + box.height * 0.1,
            ));
        else
          await page.mouse.move(
            box.x + box.width * 0.2,
            box.y + box.height * 0.1,
          );
        cue();
        await expect
          .poll(() =>
            page.evaluate(
              () =>
                (window as unknown as { soundPans: number[] }).soundPans.length,
            ),
          )
          .toBe(1);
        const pan = await page.evaluate(
          () => (window as unknown as { soundPans: number[] }).soundPans[0]!,
        );
        expect(touch ? pan < 0 : pan > 0).toBe(true);
        finish();
        await expect(
          page.getByRole('heading', { name: 'Seekers win!', exact: true }),
        ).toBeVisible();
        expect(
          await page.evaluate(
            () => (window as unknown as { soundStops: number }).soundStops,
          ),
        ).toBe(0);
        cue();
        await test.step('Mute the cue', () =>
          page
            .getByRole('button', { name: 'Mute sound', exact: true })
            .click());
        await expect(
          page.getByRole('button', { name: 'Enable sound', exact: true }),
        ).toBeVisible();
        expect(
          await page.evaluate(
            () =>
              (window as unknown as { soundPans: number[] }).soundPans.length,
          ),
        ).toBe(1);
        await page.screenshot({
          fullPage: true,
          path:
            'test-results/ticket-12/' + (touch ? 'touch' : 'mouse') + '.png',
        });
      } finally {
        await context.close();
      }
    },
  );
