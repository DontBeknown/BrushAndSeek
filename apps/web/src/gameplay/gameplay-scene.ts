import Phaser from 'phaser';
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
    if (matchId !== this.matchId || state?.connection !== 'connected') {
      this.clearPictures();
      this.matchId = matchId;
    }
    if (!view || state?.connection !== 'connected') return;
    const selfRole = view.assignments.find(
      (p) => p.playerId === view.room.selfId,
    )?.role;
    const visible =
      selfRole === 'hider' ||
      (view.room.phase === 'search' &&
        view.readyIds.includes(view.room.selfId));
    if (!visible || !['hiding', 'loading', 'search'].includes(view.room.phase))
      return;
    const picture = view.pictures.find((p) => p.slot === this.slot);
    const image = this.client.background(this.slot);
    if (!picture || !image) return;
    const key = `${matchId}:${this.slot}`;
    if (!this.textures.exists(key)) {
      this.textures.addImage(key, image);
      this.backgroundKeys.add(key);
    }
    this.add.image(0, 0, key).setOrigin(0).setDisplaySize(960, 600);
    for (const hider of [...view.hiders]
      .filter((h) => h.slot === this.slot)
      .sort((a, b) => a.z - b.z)) {
      const body = this.add
        .image(hider.x * 960, hider.y * 600, `pose:${hider.pose}`)
        .setOrigin(HIP.x / MASK_SIZE, HIP.y / MASK_SIZE)
        .setScale(
          (bodyScale(picture.width, picture.height) * 960) / picture.width,
        )
        .setFlipX(hider.facing === 'left')
        .setAngle(hider.spinAngle);
      body.setData('playerId', hider.playerId);
    }
  }
}

export function createGameplay(
  parent: HTMLElement,
  client: GameClient,
): GameplayScene {
  const scene = new GameplayScene(client);
  new Phaser.Game({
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
  return scene;
}
