import Phaser from 'phaser';
import { PRESETS } from '@brush-and-seek/protocol';
import {
  HIP,
  MASK_SIZE,
  POSES,
  maskContains,
  bodyScale,
} from '@brush-and-seek/geometry';
import type { GameClient, ClientState } from '../client/game-client';

export class GameplayScene extends Phaser.Scene {
  private unsubscribe: (() => void) | undefined;
  private state: ClientState | null = null;
  private slot = 1;
  private matchId: string | null = null;
  private backgroundKeys = new Set<string>();
  private dirty = true;

  constructor(private readonly client: GameClient) {
    super('gameplay');
  }
  create(): void {
    for (const pose of POSES) {
      const texture = this.textures.createCanvas(
        `pose:${pose}`,
        MASK_SIZE,
        MASK_SIZE,
      );
      if (!texture) throw new Error('Could not create silhouette');
      const context = texture.context;
      context.fillStyle = '#ffffff';
      for (let y = 0; y < MASK_SIZE; y++)
        for (let x = 0; x < MASK_SIZE; x++)
          if (maskContains(pose, x, y)) context.fillRect(x, y, 1, 1);
      texture.refresh();
    }
    this.unsubscribe = this.client.subscribe((state) => {
      this.state = state;
      this.dirty = true;
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.unsubscribe?.();
      this.clearPictures();
    });
  }
  showSlot(slot: number): void {
    this.slot = slot;
    this.dirty = true;
  }
  private clearPictures(): void {
    this.children.removeAll(true);
    for (const key of this.backgroundKeys) this.textures.remove(key);
    this.backgroundKeys.clear();
  }
  update(): void {
    if (!this.dirty) return;
    this.dirty = false;
    this.children.removeAll(true);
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
      return;
    const slots =
      view.room.phase === 'reveal'
        ? [...new Set(view.hiders.map((h) => h.slot))].sort()
        : [this.slot];
    const grid = slots.length > 1;
    const height =
      view.room.phase === 'reveal' && slots.length === 2 ? 300 : 600;
    if (this.scale.gameSize.height !== height)
      this.scale.setGameSize(960, height);
    for (const [index, slot] of slots.entries()) {
      const scale = grid ? 0.5 : 1;
      const offsetX = grid ? (index % 2) * 480 : 0;
      const offsetY = grid ? Math.floor(index / 2) * 300 : 0;
      const picture = view.pictures.find((p) => p.slot === slot);
      const image = this.client.background(slot);
      if (!picture || !image) continue;
      const key = `${matchId}:${slot}`;
      if (!this.textures.exists(key)) {
        this.textures.addImage(key, image);
        this.backgroundKeys.add(key);
      }
      this.add
        .image(offsetX, offsetY, key)
        .setOrigin(0)
        .setDisplaySize(960 * scale, 600 * scale);
      for (const hider of [...view.hiders]
        .filter((h) => h.slot === slot)
        .sort((a, b) => a.z - b.z)) {
        const body = this.add
          .image(
            offsetX + hider.x * 960 * scale,
            offsetY + hider.y * 600 * scale,
            `pose:${hider.pose}`,
          )
          .setOrigin(HIP.x / MASK_SIZE, HIP.y / MASK_SIZE)
          .setScale(
            (bodyScale(picture.width, picture.height) * 960 * scale) /
              picture.width,
          )
          .setFlipX(hider.facing === 'left')
          .setAngle(hider.spinAngle);
        body.setData('playerId', hider.playerId);
        if (view.room.phase === 'reveal')
          this.add
            .circle(
              offsetX + hider.x * 960 * scale,
              offsetY + hider.y * 600 * scale,
              48 * scale,
            )
            .setStrokeStyle(3, 0x964129);
      }
      if (view.room.phase === 'reveal') {
        this.add
          .rectangle(
            offsetX + 480 * scale,
            offsetY + 300 * scale,
            960 * scale - 6,
            600 * scale - 6,
          )
          .setStrokeStyle(6, 0xfffdf3);
        this.add.text(
          offsetX + 10,
          offsetY + 600 * scale - 36,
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
  }
}

export function createGameplay(
  parent: HTMLElement,
  client: GameClient,
): GameplayScene {
  const scene = new GameplayScene(client);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: 960,
    height: 600,
    backgroundColor: '#ece4d7',
    audio: { noAudio: true },
    scene: [scene],
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: 960,
      height: 600,
    },
  });
  // A reconnect can reveal a scene that booted inside the hidden Lobby panel.
  const resize = new ResizeObserver(() => {
    if (game.isBooted) game.scale.refresh();
  });
  resize.observe(parent);
  game.events.once(Phaser.Core.Events.DESTROY, () => resize.disconnect());
  return scene;
}
