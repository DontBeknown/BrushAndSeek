import { HIP, bodyScale, paintPoint } from '@brush-and-seek/geometry';
import type { View } from '@brush-and-seek/protocol';

/** Invert the displayed Hip Anchor transform after the camera mapping. */
export function picturePaintPoint(
  point: { x: number; y: number },
  hider: View['hiders'][number],
  picture: { width: number; height: number },
): [number, number] {
  const scale = bodyScale(picture.width, picture.height);
  const dx = ((point.x - hider.x) * picture.width) / scale;
  const dy = ((point.y - hider.y) * picture.height) / scale;
  const angle = (-hider.spinAngle * Math.PI) / 180;
  return paintPoint(
    (dx * Math.cos(angle) - dy * Math.sin(angle)) *
      (hider.facing === 'left' ? -1 : 1) +
      HIP.x,
    dx * Math.sin(angle) + dy * Math.cos(angle) + HIP.y,
  );
}
