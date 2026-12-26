import { PaintTexture, posePixels } from '@brush-and-seek/geometry';
import { cuePan } from './sound-cues';
import type { CueAudio } from './sound-cues';
import { PaintPanel } from './paint-panel';
import Phaser from 'phaser';
import { PRESETS } from '@brush-and-seek/protocol';
import { HIP, MASK_SIZE, bodyScale } from '@brush-and-seek/geometry';
import type { GameClient, ClientState } from '../client/game-client';
import { installHiderControls } from './hider-controls';

type Fragment = ReturnType<GameClient['paintHistory']>[number];
function samePaint(a: Fragment, b: Fragment) {
  return (
    a === b ||
    (a.strokeId === b.strokeId &&
      a.begin === b.begin &&
      a.end === b.end &&
      a.color === b.color &&
      a.size === b.size &&
      a.opacity === b.opacity &&
      a.drawingPose === b.drawingPose &&
      a.points.length === b.points.length &&
      a.points.every(
        ([x, y], i) => x === b.points[i]![0] && y === b.points[i]![1],
      ))
  );
}

export class GameplayScene extends Phaser.Scene {
  private paintPanel: PaintPanel | undefined;
  private paintCache = new Map<
    string,
    {
      pose: string;
      key: string;
      atlas: PaintTexture;
      fragments: Fragment[];
      image: ImageData;
    }
  >();
  private unsubscribe: (() => void) | undefined;
  private state: ClientState | null = null;
  private slot = 1;
  private matchId: string | null = null;
  private backgroundKeys = new Set<string>();
  private layout = '';
  private bodies = new Map<string, Phaser.GameObjects.Image>();
  private paintVersion = 0;
  private dirty = true;
  private feedbackKey = '';
  private catchKey = '';
  private predictionVersion = -1;
  private zoomed = false;
  private displayedHip: { x: number; y: number } | null = null;
  private correction = { x: 0, y: 0, atMs: 0, durationMs: 0 };

  constructor(
    private readonly client: GameClient,
    private readonly tools?: HTMLElement,
    private readonly cueAudio?: CueAudio,
  ) {
    super('gameplay');
  }
  create(): void {
    let inputMode: 'mouse' | 'touch' = matchMedia('(pointer:coarse)').matches
        ? 'touch'
        : 'mouse',
      cursorX: number | null = null;
    const track = (e: PointerEvent) => {
      inputMode = e.pointerType === 'mouse' ? 'mouse' : 'touch';
      if (inputMode === 'mouse') cursorX = e.clientX;
    };
    window.addEventListener('pointermove', track);
    window.addEventListener('pointerdown', track);
    const removeCues = this.client.onSoundCue((cue) => {
      const rect = this.game.canvas.getBoundingClientRect();
      this.cueAudio?.play(
        cue.sources.map((s) =>
          cuePan(
            rect.left + s.x * rect.width,
            innerWidth,
            inputMode,
            cursorX ?? innerWidth / 2,
          ),
        ),
      );
    });
    const point = (e: PointerEvent) => {
      const rect = this.game.canvas.getBoundingClientRect();
      const world = this.cameras.main.getWorldPoint(
        ((e.clientX - rect.left) / rect.width) * 960,
        ((e.clientY - rect.top) / rect.height) * 540,
      );
      return { x: world.x / 960, y: world.y / 540 };
    };
    if (this.tools)
      this.paintPanel = new PaintPanel(
        this.game.canvas,
        this.client,
        this.tools,
        point,
        () => this.cameras.main.zoom,
      );
    const removeControls = installHiderControls(
      this.game.canvas,
      this.client,
      () => this.slot,
      point,
    );
    this.input.on(
      Phaser.Input.Events.POINTER_DOWN,
      (pointer: Phaser.Input.Pointer) => {
        const source = pointer.event;
        if (source instanceof MouseEvent && source.button !== 0) return;
        const x = pointer.x / 960,
          y = pointer.y / 540;
        if (x < 0 || x > 1 || y < 0 || y > 1) return;
        const bounds = this.game.canvas.getBoundingClientRect();
        const touch =
          (typeof TouchEvent !== 'undefined' && source instanceof TouchEvent) ||
          (typeof PointerEvent !== 'undefined' &&
            source instanceof PointerEvent &&
            source.pointerType === 'touch');
        this.client.guess(
          this.slot,
          x,
          y,
          touch ? Math.min(bounds.width, bounds.height) : undefined,
        );
      },
    );
    this.unsubscribe = this.client.subscribe((state) => {
      if (
        state.connection !== 'connected' ||
        this.state?.room?.matchId !== state.room?.matchId
      )
        this.cueAudio?.cancel();
      this.state = state;
      this.dirty = true;
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.unsubscribe?.();
      removeCues();
      window.removeEventListener('pointermove', track);
      window.removeEventListener('pointerdown', track);
      this.cueAudio?.cancel();
      removeControls();
      this.paintPanel?.destroy();
      this.clearPictures();
    });
    // The authorized snapshot may reveal the parent before Phaser finishes
    // booting, after ResizeObserver's initial notification has already run.
    this.scale.getParentBounds();
    this.scale.refresh();
  }
  toggleZoom(): void {
    this.paintPanel?.stop();
    this.zoomed = !this.zoomed;
    this.dirty = true;
    this.tools
      ?.querySelector('[data-zoom]')
      ?.setAttribute('aria-pressed', String(this.zoomed));
  }
  showSlot(slot: number): void {
    if (this.slot !== slot) this.paintPanel?.stop(false);
    if (this.slot !== slot) this.client.move([0, 0]);
    this.slot = slot;
    this.dirty = true;
  }
  private paintedBody(
    hider: NonNullable<ClientState['view']>['hiders'][number],
  ): string {
    const history = this.client.paintHistory(hider.playerId);
    const old = this.paintCache.get(hider.playerId);
    const extendsPrevious =
      old &&
      old.fragments.length <= history.length &&
      old.fragments.every((f, i) => samePaint(f, history[i]!));
    if (
      old &&
      extendsPrevious &&
      old.pose === hider.pose &&
      old.fragments.length === history.length
    ) {
      old.fragments = history;
      return old.key;
    }
    const atlas = old && extendsPrevious ? old.atlas : new PaintTexture();
    atlas.append(
      old && extendsPrevious ? history.slice(old.fragments.length) : history,
    );
    const key = old?.key ?? 'paint:' + hider.playerId;
    const texture = old
      ? (this.textures.get(key) as Phaser.Textures.CanvasTexture)
      : this.textures.createCanvas(key, 512, 512)!;
    const image = old?.image ?? new ImageData(512, 512);
    posePixels(atlas, hider.pose, image.data);
    texture.context.putImageData(image, 0, 0);
    texture.refresh();
    this.paintCache.set(hider.playerId, {
      pose: hider.pose,
      key,
      atlas,
      fragments: history,
      image,
    });
    return key;
  }
  private clearLayout(): void {
    this.layout = '';
    this.bodies.clear();
    this.children.removeAll(true);
  }
  private clearPictures(): void {
    this.clearLayout();
    for (const key of this.backgroundKeys) this.textures.remove(key);
    this.backgroundKeys.clear();
    for (const cache of this.paintCache.values())
      this.textures.remove(cache.key);
    this.paintCache.clear();
  }
  update(): void {
    if (
      this.client.animatingMovement() ||
      performance.now() < this.correction.atMs + this.correction.durationMs
    )
      this.dirty = true;
    if (!this.dirty && this.paintVersion === this.client.paintVersion) return;
    this.paintVersion = this.client.paintVersion;
    this.dirty = false;
    const state = this.state,
      view = state?.view;
    const matchId = view?.room.matchId ?? null;
    if (
      matchId !== this.matchId ||
      state?.connection !== 'connected' ||
      view?.room.phase === 'complete'
    ) {
      this.clearPictures();
      this.matchId = matchId;
    }
    if (!view || state?.connection !== 'connected') return;
    const selfRole = view.assignments.find(
      (p) => p.playerId === view.room.selfId,
    )?.role;
    const visible =
      selfRole === 'hider' ||
      view.room.phase === 'reveal' ||
      (['search', 'settling'].includes(view.room.phase) &&
        view.readyIds.includes(view.room.selfId));
    if (
      !visible ||
      !['hiding', 'loading', 'search', 'settling', 'reveal'].includes(
        view.room.phase,
      )
    )
      return this.clearLayout();
    const camera = this.cameras.main;
    const zoomOwn = this.client.predictedHider();
    const zoom =
      this.zoomed &&
      selfRole === 'hider' &&
      this.client.canPaint() &&
      zoomOwn?.slot === this.slot
        ? 3
        : 1;
    camera.setZoom(zoom);
    if (zoom === 3 && zoomOwn)
      camera.centerOn(
        Math.max(1 / 6, Math.min(5 / 6, zoomOwn.x)) * 960,
        Math.max(1 / 6, Math.min(5 / 6, zoomOwn.y)) * 540,
      );
    else camera.setScroll(0, 0);
    const slots =
      view.room.phase === 'reveal'
        ? [...new Set(view.hiders.map((h) => h.slot))].sort()
        : [this.slot];
    const grid = slots.length > 1;
    const height =
      view.room.phase === 'reveal' && slots.length === 2 ? 270 : 540;
    if (this.scale.gameSize.height !== height)
      this.scale.setGameSize(960, height);
    const hiders = [...this.client.renderedHiders()].sort((a, b) => a.z - b.z);
    // Rebuild only when the visible layers change. Reveal and transient feedback own extra layers.
    const layout =
      view.room.phase === 'reveal' ||
      (state.guessFeedback &&
        this.client.serverNow() - state.guessFeedback.at < 1000) ||
      (state.catchFeedback &&
        this.client.serverNow() - state.catchFeedback.at < 300)
        ? ''
        : JSON.stringify([
            this.slot,
            !!this.client.background(this.slot),
            view.pictures.find((p) => p.slot === this.slot)?.url,
            hiders.filter((h) => h.slot === this.slot).map((h) => h.playerId),
          ]);
    const reuse = layout !== '' && layout === this.layout;
    if (!reuse) this.clearLayout();
    this.layout = layout;
    for (const [index, slot] of slots.entries()) {
      const scale = grid ? 0.5 : 1;
      const offsetX = grid ? (index % 2) * 480 : 0;
      const offsetY = grid ? Math.floor(index / 2) * 270 : 0;
      const picture = view.pictures.find((p) => p.slot === slot);
      const image = this.client.background(slot);
      if (!picture || !image) continue;
      const key = `${matchId}:${slot}`;
      if (!this.textures.exists(key)) {
        this.textures.addImage(key, image);
        this.backgroundKeys.add(key);
      }
      if (!reuse)
        this.add
          .image(offsetX, offsetY, key)
          .setOrigin(0)
          .setDisplaySize(960 * scale, 540 * scale);
      let predicted = this.client.predictedHider();
      if (predicted && this.client.canMove()) {
        if (this.predictionVersion !== this.client.predictionVersion) {
          const old = this.displayedHip;
          const x = old ? old.x - predicted.x : 0,
            y = old ? old.y - predicted.y : 0;
          const fraction =
            Math.hypot(x * picture.width, y * picture.height) /
            (0.15 * Math.min(picture.width, picture.height));
          this.correction = {
            x,
            y,
            atMs: performance.now(),
            durationMs: fraction > 0.2 ? 0 : fraction < 0.05 ? 50 : 100,
          };
          this.predictionVersion = this.client.predictionVersion;
        }
        const fade = this.correction.durationMs
          ? Math.max(
              0,
              1 -
                (performance.now() - this.correction.atMs) /
                  this.correction.durationMs,
            )
          : 0;
        predicted = {
          ...predicted,
          x: predicted.x + this.correction.x * fade,
          y: predicted.y + this.correction.y * fade,
        };
        this.displayedHip = predicted;
      } else {
        this.displayedHip = null;
        this.correction.durationMs = 0;
      }
      for (const current of hiders) {
        const hider =
          current.playerId === view.room.selfId && predicted
            ? predicted
            : current;
        if (hider.slot !== slot) continue;
        const textureKey = this.paintedBody(hider);
        let body = this.bodies.get(hider.playerId);
        if (!body) {
          // Rotate before stretching legacy pictures to the scene aspect ratio.
          body = this.add
            .image(0, 0, textureKey)
            .setOrigin(HIP.x / MASK_SIZE, HIP.y / MASK_SIZE)
            .setScale(bodyScale(picture.width, picture.height) / 2);
          this.add
            .container(0, 0, body)
            .setScale(
              (960 * scale) / picture.width,
              (540 * scale) / picture.height,
            );
          this.bodies.set(hider.playerId, body);
        }
        body.parentContainer.setPosition(
          offsetX + hider.x * 960 * scale,
          offsetY + hider.y * 540 * scale,
        );
        body.setFlipX(hider.facing === 'left').setAngle(hider.spinAngle);
        if (view.room.phase === 'reveal')
          this.add
            .circle(
              offsetX + hider.x * 960 * scale,
              offsetY + hider.y * 540 * scale,
              48 * scale,
            )
            .setStrokeStyle(3, 0x964129);
      }
      const own =
        predicted?.slot === slot
          ? predicted
          : (view.hiders.find(
              (h) => h.playerId === view.room.selfId && h.slot === slot,
            ) ?? null);
      this.paintPanel?.draw(own, picture.width, picture.height);
      if (view.room.phase === 'reveal') {
        this.add
          .rectangle(
            offsetX + 480 * scale,
            offsetY + 270 * scale,
            960 * scale - 6,
            540 * scale - 6,
          )
          .setStrokeStyle(6, 0xfffdf3);
        this.add.text(
          offsetX + 10,
          offsetY + 540 * scale - 36,
          PRESETS.find((p) => p.url === picture.url)?.name ?? `Picture ${slot}`,
          {
            fontFamily: 'Caveat, cursive',
            fontSize: '26px',
            color: '#193e46',
            backgroundColor: '#faf5e7',
          },
        );
      }
    }
    const feedback = state.guessFeedback;
    if (
      view.room.phase === 'search' &&
      feedback?.slot === this.slot &&
      this.client.serverNow() - feedback.at < 1000
    ) {
      this.add
        .text(
          feedback.x * 960,
          feedback.y * 540,
          feedback.outcome === 'find' ? '✓' : '×',
          {
            fontFamily: 'Caveat, cursive',
            fontSize: '48px',
            color: feedback.outcome === 'find' ? '#aed9c7' : '#ffad79',
            stroke: '#193e46',
            strokeThickness: 2,
          },
        )
        .setOrigin(0.5);
      if (this.feedbackKey !== feedback.id) {
        this.feedbackKey = feedback.id;
        this.time.delayedCall(1000, () => {
          this.dirty = true;
        });
      }
    }
    const caught = state.catchFeedback;
    if (
      view.room.phase === 'search' &&
      caught?.slot === this.slot &&
      this.client.serverNow() - caught.at < 300
    ) {
      this.add
        .circle(caught.x * 960, caught.y * 540, 48)
        .setStrokeStyle(3, 0xaed9c7);
      if (this.catchKey !== caught.id) {
        this.catchKey = caught.id;
        this.time.delayedCall(300, () => {
          this.dirty = true;
        });
      }
    }
  }
}

export function createGameplay(
  parent: HTMLElement,
  client: GameClient,
  tools?: HTMLElement,
  cueAudio?: CueAudio,
): GameplayScene {
  const scene = new GameplayScene(client, tools, cueAudio);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: 960,
    height: 540,
    backgroundColor: '#ece4d7',
    audio: { noAudio: true },
    scene: [scene],
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: 960,
      height: 540,
    },
  });
  // A reconnect can reveal a scene that booted inside the hidden Lobby panel.
  const resize = new ResizeObserver(() => {
    if (game.isBooted) {
      game.scale.getParentBounds();
      game.scale.refresh();
    }
  });
  resize.observe(parent);
  game.events.once(Phaser.Core.Events.DESTROY, () => resize.disconnect());
  return scene;
}
