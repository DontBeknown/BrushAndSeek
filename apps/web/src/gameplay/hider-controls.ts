import { silhouetteDistance } from '@brush-and-seek/geometry';
import type { GameClient } from '../client/game-client';

/** A contact stays assigned to movement until release or cancellation. */
export function installHiderControls(
  canvas: HTMLCanvasElement,
  client: GameClient,
  viewedSlot: () => number,
  mapPoint?: (e: PointerEvent) => { x: number; y: number },
): () => void {
  const held = new Set<string>();
  let pointerId: number | null = null;
  let offset = { x: 0, y: 0 };
  const abort = new AbortController(),
    options = { signal: abort.signal };
  const stop = () => {
    held.clear();
    if (pointerId !== null && canvas.hasPointerCapture(pointerId))
      canvas.releasePointerCapture(pointerId);
    pointerId = null;
    client.move([0, 0]);
    client.turn(0);
  };
  const keys = [
    'q',
    'e',
    'f',
    'w',
    'a',
    's',
    'd',
    'arrowup',
    'arrowleft',
    'arrowdown',
    'arrowright',
  ];
  const direction = () => {
    client.turn((Number(held.has('e')) - Number(held.has('q'))) * 360);
    if (pointerId === null)
      client.move([
        Number(held.has('d') || held.has('arrowright')) -
          Number(held.has('a') || held.has('arrowleft')),
        Number(held.has('s') || held.has('arrowdown')) -
          Number(held.has('w') || held.has('arrowup')),
      ]);
  };
  window.addEventListener(
    'keydown',
    (e) => {
      if (
        !keys.includes(e.key.toLowerCase()) ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable) ||
        !client.canMove()
      )
        return;
      if (client.predictedHider()?.slot !== viewedSlot()) return;
      e.preventDefault();
      if (e.key.toLowerCase() === 'f') {
        if (!e.repeat) void client.flip();
        return;
      }
      if (
        e.repeat ||
        (pointerId !== null && !['q', 'e'].includes(e.key.toLowerCase()))
      )
        return;
      held.add(e.key.toLowerCase());
      direction();
    },
    options,
  );
  window.addEventListener(
    'keyup',
    (e) => {
      if (held.delete(e.key.toLowerCase())) {
        e.preventDefault();
        direction();
      }
    },
    options,
  );
  window.addEventListener('blur', stop, options);
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) stop();
    },
    options,
  );
  const point = (e: PointerEvent) => {
    if (mapPoint) return mapPoint(e);
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  };
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      const h = client.predictedHider();
      if (
        !client.canMove() ||
        canvas.dataset.tool !== 'move' ||
        !h ||
        h.slot !== viewedSlot() ||
        pointerId !== null ||
        held.size ||
        e.button !== 0
      )
        return;
      const p = point(e);
      const picture = client.picture(h.slot);
      if (
        !picture ||
        silhouetteDistance(h, p, picture.width, picture.height) !== 0
      )
        return;
      e.preventDefault();
      pointerId = e.pointerId;
      offset = { x: p.x - h.x, y: p.y - h.y };
      canvas.setPointerCapture(pointerId);
      client.move([0, 0], [h.x, h.y]);
    },
    options,
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerId !== pointerId) return;
      if (client.predictedHider()?.slot !== viewedSlot()) {
        stop();
        return;
      }
      const p = point(e);
      client.move(
        [0, 0],
        [
          Math.max(0, Math.min(1, p.x - offset.x)),
          Math.max(0, Math.min(1, p.y - offset.y)),
        ],
      );
    },
    options,
  );
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (e.pointerId === pointerId) stop();
    },
    options,
  );
  canvas.addEventListener(
    'pointercancel',
    (e) => {
      if (e.pointerId === pointerId) stop();
    },
    options,
  );
  canvas.addEventListener(
    'lostpointercapture',
    (e) => {
      if (e.pointerId === pointerId) stop();
    },
    options,
  );
  let movementEpoch = client.movementEpoch;
  const unsubscribe = client.subscribe(() => {
    if (
      movementEpoch !== client.movementEpoch ||
      !client.canMove() ||
      client.predictedHider()?.slot !== viewedSlot()
    ) {
      const changed = movementEpoch !== client.movementEpoch;
      movementEpoch = client.movementEpoch;
      held.clear();
      if (pointerId !== null || changed) stop();
    }
  });
  return () => {
    stop();
    unsubscribe();
    abort.abort();
  };
}
