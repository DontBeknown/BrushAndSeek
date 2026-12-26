import { STANDING_WIDTH, bodyScale } from '@brush-and-seek/geometry';
import type { GameClient } from '../client/game-client';
import { picturePaintPoint } from './paint-input';
import type { View } from '@brush-and-seek/protocol';
import { PaintGesture } from './paint-gesture';
import type { Brush } from './paint-gesture';

export type PanelBody = View['hiders'][number];
/** Owns a captured brush contact on the shared GameplayScene canvas. */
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
  private readonly cursor: HTMLElement;
  private previewZoom = 1;
  private updatePreview = () => {};
  private picture = { width: 960, height: 540 };
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly client: GameClient,
    private readonly tools: HTMLElement,
    private readonly worldPoint: (e: PointerEvent) => { x: number; y: number },
    private readonly zoom: () => number = () => 1,
  ) {
    canvas.dataset.tool = 'brush';
    this.cursor = tools.querySelector<HTMLElement>('[data-brush-preview]')!;
    this.cursor.parentElement!.remove();
    this.cursor.className = 'paint-cursor';
    this.cursor.hidden = true;
    this.cursor.setAttribute('aria-hidden', 'true');
    canvas.parentElement!.append(this.cursor);
    const brush = tools.querySelector<HTMLButtonElement>('[data-brush]')!,
      eraser = tools.querySelector<HTMLButtonElement>('[data-eraser]')!;
    const dropper = tools.querySelector<HTMLButtonElement>('[data-dropper]')!;
    const color = tools.querySelector<HTMLInputElement>('[data-paint-color]')!;
    const select = (erase: boolean) => {
      dropper.setAttribute('aria-pressed', 'false');
      const size = tools.querySelector<HTMLInputElement>('[data-paint-size]')!;
      if (this.erasing) this.eraserSize = Number(size.value);
      else this.paintSize = Number(size.value);
      this.erasing = erase;
      canvas.dataset.tool = erase ? 'eraser' : 'brush';
      tools.querySelector('[data-move]')?.setAttribute('aria-pressed', 'false');
      size.value = String(erase ? this.eraserSize : this.paintSize);
      brush.setAttribute('aria-pressed', String(!erase));
      eraser.setAttribute('aria-pressed', String(erase));
      preview();
    };
    const options = { signal: this.abort.signal };
    dropper.addEventListener(
      'click',
      () => {
        const picking = canvas.dataset.tool === 'dropper';
        this.stop();
        select(false);
        if (!picking) {
          canvas.dataset.tool = 'dropper';
          dropper.setAttribute('aria-pressed', 'true');
          brush.setAttribute('aria-pressed', 'false');
          this.cursor.hidden = true;
        }
      },
      options,
    );
    tools.addEventListener(
      'click',
      () => {
        if (
          canvas.dataset.tool === 'dropper' &&
          dropper.closest<HTMLElement>('.palette')!.hidden
        )
          select(false);
      },
      options,
    );
    tools.querySelector('[data-move]')!.addEventListener(
      'click',
      () => {
        this.stop();
        dropper.setAttribute('aria-pressed', 'false');
        canvas.dataset.tool = 'move';
        this.cursor.hidden = true;
        brush.setAttribute('aria-pressed', 'false');
        eraser.setAttribute('aria-pressed', 'false');
        tools
          .querySelector('[data-move]')!
          .setAttribute('aria-pressed', 'true');
      },
      options,
    );
    brush.addEventListener('click', () => select(false), options);
    eraser.addEventListener('click', () => select(!this.erasing), options);
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape' && canvas.dataset.tool === 'dropper')
          select(false);
        if (
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement ||
          e.target instanceof HTMLSelectElement ||
          (e.target instanceof HTMLElement && e.target.isContentEditable) ||
          e.repeat ||
          !client.canPaint()
        )
          return;
        if (e.key.toLowerCase() === 'r') {
          e.preventDefault();
          select(!this.erasing);
        }
        if (e.key.toLowerCase() === 'v') {
          e.preventDefault();
          (tools.querySelector('[data-move]') as HTMLButtonElement).click();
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
      const bounds = canvas.getBoundingClientRect();
      const diameter =
        STANDING_WIDTH *
        size *
        bodyScale(this.picture.width, this.picture.height) *
        this.zoom();
      this.cursor.style.width =
        (diameter / this.picture.width) * bounds.width + 'px';
      this.cursor.style.height =
        (diameter / this.picture.height) * bounds.height + 'px';
      tools.querySelector<HTMLElement>('.current-color')!.style.background =
        tools.querySelector<HTMLInputElement>('[data-paint-color]')!.value;
    };
    this.updatePreview = preview;
    canvas.addEventListener(
      'pointermove',
      (e) => {
        this.cursor.hidden =
          !client.canPaint() ||
          !this.transform ||
          canvas.dataset.tool === 'move' ||
          canvas.dataset.tool === 'dropper';
        const bounds = canvas.parentElement!.getBoundingClientRect();
        this.cursor.style.left = e.clientX - bounds.left + 'px';
        this.cursor.style.top = e.clientY - bounds.top + 'px';
      },
      options,
    );
    canvas.addEventListener(
      'pointerleave',
      () => {
        this.cursor.hidden = true;
      },
      options,
    );
    for (const input of tools.querySelectorAll('input'))
      input.addEventListener('input', preview, options);
    for (const swatch of tools.querySelectorAll<HTMLButtonElement>(
      '[data-color]',
    ))
      swatch.addEventListener(
        'click',
        () => {
          color.value = swatch.dataset.color!;
          select(false);
        },
        options,
      );
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (
          !client.canPaint() ||
          canvas.dataset.tool === 'move' ||
          !this.transform ||
          this.pointerId !== null ||
          e.button !== 0
        )
          return;
        e.preventDefault();
        if (canvas.dataset.tool === 'dropper') {
          const image = client.background(this.transform.slot);
          const point = this.worldPoint(e);
          if (
            !image ||
            point.x < 0 ||
            point.x > 1 ||
            point.y < 0 ||
            point.y > 1
          )
            return;
          const sample = document.createElement('canvas');
          sample.width = sample.height = 1;
          const ctx = sample.getContext('2d')!;
          ctx.drawImage(
            image,
            Math.min(
              image.naturalWidth - 1,
              Math.floor(point.x * image.naturalWidth),
            ),
            Math.min(
              image.naturalHeight - 1,
              Math.floor(point.y * image.naturalHeight),
            ),
            1,
            1,
            0,
            0,
            1,
            1,
          );
          color.value =
            '#' +
            Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3), (c) =>
              c.toString(16).padStart(2, '0'),
            ).join('');
          select(false);
          return;
        }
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
        ? state.room?.matchId +
          ':' +
          (own.poseRevision ?? 0) +
          ':' +
          own.slot +
          ':' +
          (own.switchRevision ?? 0)
        : '';
      if (poseKey !== nextKey) {
        this.stop(false);
        if (canvas.dataset.tool === 'dropper') select(false);
      }
      poseKey = nextKey;
      if (!client.canPaint()) this.stop(false);
    });
    this.resize = new ResizeObserver(preview);
    this.resize.observe(canvas);
    preview();
  }
  private settings(): Brush {
    const tools = this.tools;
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
    return picturePaintPoint(this.worldPoint(e), this.transform!, this.picture);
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
  draw(h: PanelBody | null, width: number, height: number): void {
    this.transform = h;
    if (
      width !== this.picture.width ||
      height !== this.picture.height ||
      this.previewZoom !== this.zoom()
    ) {
      this.previewZoom = this.zoom();
      this.picture = { width, height };
      this.updatePreview();
    }
    if (!h || !this.client.canPaint()) this.cursor.hidden = true;
  }
  destroy(): void {
    this.stop();
    this.unsubscribe();
    this.abort.abort();
    this.resize.disconnect();
    this.cursor.remove();
  }
}
