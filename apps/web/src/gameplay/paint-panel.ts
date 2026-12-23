import {
  HIP,
  MASK_SIZE,
  STANDING_WIDTH,
  bodyScale,
  paintPoint,
} from '@brush-and-seek/geometry';
import type { GameClient } from '../client/game-client';
import type { View } from '@brush-and-seek/protocol';
import { PaintGesture } from './paint-gesture';
import type { Brush } from './paint-gesture';

export const PANEL_SCALE = 1.5;
export type PanelBody = View['hiders'][number];
/** The GameplayScene owns the panel canvas texture, its drawing and its input. */
export class PaintPanel {
  private gesture: PaintGesture | null = null;
  private pointerId: number | null = null;
  private transform: PanelBody | null = null;
  private lastSampleMs = 0;
  private readonly abort = new AbortController();
  private readonly unsubscribe: () => void;
  private erasing = false;
  private paintSize = 10;
  private eraserSize = 10;
  private readonly resize: ResizeObserver;
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly client: GameClient,
  ) {
    const tools = canvas.closest<HTMLElement>('[data-paint-tools]')!;
    const brush = tools.querySelector<HTMLButtonElement>('[data-brush]')!,
      eraser = tools.querySelector<HTMLButtonElement>('[data-eraser]')!;
    const select = (erase: boolean) => {
      const size = tools.querySelector<HTMLInputElement>('[data-paint-size]')!;
      if (this.erasing) this.eraserSize = Number(size.value);
      else this.paintSize = Number(size.value);
      this.erasing = erase;
      size.value = String(erase ? this.eraserSize : this.paintSize);
      brush.setAttribute('aria-pressed', String(!erase));
      eraser.setAttribute('aria-pressed', String(erase));
      preview();
    };
    const options = { signal: this.abort.signal };
    brush.addEventListener('click', () => select(false), options);
    eraser.addEventListener('click', () => select(!this.erasing), options);
    window.addEventListener(
      'keydown',
      (e) => {
        if (
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement ||
          (e.target instanceof HTMLElement && e.target.isContentEditable) ||
          e.repeat ||
          !client.canPaint()
        )
          return;
        if (e.key.toLowerCase() === 'r') {
          e.preventDefault();
          select(!this.erasing);
        }
        if (e.key.toLowerCase() === 'b') {
          e.preventDefault();
          select(false);
        }
      },
      options,
    );
    const preview = () => {
      const size = this.settings().size;
      tools.querySelector<HTMLOutputElement>('[data-size-value]')!.value =
        `${Math.round(size * 100)}%`;
      tools.querySelector<HTMLOutputElement>('[data-opacity-value]')!.value =
        `${Math.round(this.settings().opacity * 100)}%`;
      const dot = tools.querySelector<HTMLElement>('[data-brush-preview]')!;
      dot.style.width =
        dot.style.height = `${((STANDING_WIDTH * size * PANEL_SCALE) / 512) * canvas.getBoundingClientRect().width}px`;
      dot.style.background = this.settings().color;
      dot.style.opacity = String(this.settings().opacity);
    };
    for (const input of tools.querySelectorAll('input'))
      input.addEventListener('input', preview, options);
    for (const swatch of tools.querySelectorAll<HTMLButtonElement>(
      '[data-color]',
    ))
      swatch.addEventListener(
        'click',
        () => {
          tools.querySelector<HTMLInputElement>('[data-paint-color]')!.value =
            swatch.dataset.color!;
          preview();
        },
        options,
      );
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (
          !client.canPaint() ||
          !this.transform ||
          this.pointerId !== null ||
          e.button !== 0
        )
          return;
        e.preventDefault();
        this.pointerId = e.pointerId;
        canvas.setPointerCapture(e.pointerId);
        this.gesture = new PaintGesture(
          this.transform.pose,
          this.settings(),
          (f) => client.paint(f),
        );
        this.lastSampleMs = e.timeStamp;
        this.gesture.sample(this.point(e));
      },
      options,
    );
    canvas.addEventListener(
      'pointermove',
      (e) => {
        if (
          this.pointerId !== e.pointerId ||
          !this.gesture ||
          e.timeStamp - this.lastSampleMs < 1000 / 60
        )
          return;
        this.lastSampleMs = e.timeStamp;
        this.gesture.sample(this.point(e));
      },
      options,
    );
    canvas.addEventListener(
      'pointerup',
      (e) => {
        if (e.pointerId === this.pointerId) {
          this.gesture?.sample(this.point(e));
          this.stop();
        }
      },
      options,
    );
    for (const type of ['pointercancel', 'lostpointercapture'])
      canvas.addEventListener(
        type,
        (e) => {
          if ((e as PointerEvent).pointerId === this.pointerId) this.stop();
        },
        options,
      );
    window.addEventListener('blur', () => this.stop(), options);
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) this.stop();
      },
      options,
    );
    let poseKey = '';
    this.unsubscribe = client.subscribe((state) => {
      const own = state.view?.hiders.find(
        (h) => h.playerId === state.room?.selfId,
      );
      const nextKey = own
        ? state.room?.matchId + ':' + (own.poseRevision ?? 0)
        : '';
      if (poseKey !== nextKey) this.stop(false);
      poseKey = nextKey;
      if (!client.canPaint()) this.stop(false);
    });
    this.resize = new ResizeObserver(preview);
    this.resize.observe(canvas);
    preview();
  }
  private settings(): Brush {
    const tools = this.canvas.closest('[data-paint-tools]')!;
    return {
      color: this.erasing
        ? '#FFFFFF'
        : tools.querySelector<HTMLInputElement>('[data-paint-color]')!.value,
      opacity: this.erasing
        ? 1
        : Number(
            tools.querySelector<HTMLInputElement>('[data-paint-opacity]')!
              .value,
          ) / 100,
      size:
        Number(
          tools.querySelector<HTMLInputElement>('[data-paint-size]')!.value,
        ) / 100,
    };
  }
  private point(e: PointerEvent): [number, number] {
    const rect = this.canvas.getBoundingClientRect(),
      h = this.transform!;
    const dx =
      (((e.clientX - rect.left) / rect.width) * 512 - 256) / PANEL_SCALE;
    const dy =
      (((e.clientY - rect.top) / rect.height) * 512 - 256) / PANEL_SCALE;
    const angle = (-h.spinAngle * Math.PI) / 180;
    return paintPoint(
      (dx * Math.cos(angle) - dy * Math.sin(angle)) *
        (h.facing === 'left' ? -1 : 1) +
        HIP.x,
      dx * Math.sin(angle) + dy * Math.cos(angle) + HIP.y,
    );
  }
  stop(flush = true): void {
    const gesture = this.gesture;
    this.gesture = null;
    const pointerId = this.pointerId;
    this.pointerId = null;
    if (flush) gesture?.end();
    if (pointerId !== null && this.canvas.hasPointerCapture(pointerId))
      this.canvas.releasePointerCapture(pointerId);
  }
  draw(
    h: PanelBody | null,
    body: HTMLCanvasElement | null,
    background: HTMLImageElement | undefined,
    width: number,
    height: number,
  ): void {
    this.transform = h;
    const ctx = this.canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 512, 512);
    if (!h || !body) return;
    if (background) {
      const scale = PANEL_SCALE / bodyScale(width, height);
      ctx.drawImage(
        background,
        256 - h.x * width * scale,
        256 - h.y * height * scale,
        width * scale,
        height * scale,
      );
    }
    ctx.save();
    ctx.translate(256, 256);
    ctx.rotate((h.spinAngle * Math.PI) / 180);
    ctx.scale(h.facing === 'left' ? -PANEL_SCALE : PANEL_SCALE, PANEL_SCALE);
    ctx.drawImage(body, -HIP.x, -HIP.y, MASK_SIZE, MASK_SIZE);
    ctx.restore();
  }
  destroy(): void {
    this.stop();
    this.unsubscribe();
    this.abort.abort();
    this.resize.disconnect();
  }
}
