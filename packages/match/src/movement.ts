import {
  moveHip,
  sweptBounds,
  turnWithinPicture,
  wrapAngle,
  angleDelta,
  POSES,
} from '@brush-and-seek/geometry';
import type { PaintFragment } from '@brush-and-seek/geometry';
import type { Hider } from './hiding-placement';
import { RuleError } from './rule-error';
export type HiderInput = {
  seq: number;
  turn?: number | undefined;
  turnDegrees?: number | undefined;
  poseRevision?: number | undefined;
  switchRevision?: number | undefined;
  move: [number, number];
  dragTarget?: [number, number] | undefined;
  strokes: PaintFragment[];
};
type Sample = { at: number; bodies: Hider[] };
export type Motion = {
  at: number;
  inputs: Array<{
    playerId: string;
    nextSeq: number;
    input: HiderInput | null;
    lastAt: number | null;
    creditMs?: number;
  }>;
  history: Sample[];
};
export function createMotion(at: number, bodies: Hider[]): Motion {
  return {
    at,
    inputs: bodies.map((h) => ({
      playerId: h.playerId,
      nextSeq: 1,
      input: null,
      lastAt: null,
    })),
    history: [],
  };
}
export function acceptInput(
  motion: Motion,
  playerId: string,
  input: HiderInput,
  at: number,
): boolean {
  const stream = motion.inputs.find((s) => s.playerId === playerId);
  if (!stream) throw new RuleError('FORBIDDEN');
  if (
    !Number.isSafeInteger(input.seq) ||
    input.seq < 1 ||
    !Number.isFinite(input.turn ?? 0) ||
    Math.abs(input.turn ?? 0) > 360 ||
    (input.turnDegrees !== undefined &&
      (!Number.isFinite(input.turnDegrees) ||
        input.turnDegrees < 0 ||
        input.turnDegrees > 180)) ||
    !input.move.every(Number.isFinite) ||
    Math.hypot(...input.move) > 1 + 1e-12 ||
    (input.dragTarget &&
      (!input.dragTarget.every((v) => Number.isFinite(v) && v >= 0 && v <= 1) ||
        input.move.some((v) => v !== 0)))
  )
    throw new RuleError('INVALID_INPUT');
  if (input.seq < stream.nextSeq) return false;
  if (input.seq > stream.nextSeq)
    throw new RuleError('SEQ_GAP', stream.nextSeq);
  const creditMs = Math.min(
    100,
    (stream.creditMs ?? 100) +
      (stream.lastAt === null ? 0 : Math.max(0, at - stream.lastAt)),
  );
  if (creditMs < 50) throw new RuleError('RATE_LIMITED');
  stream.input = {
    ...input,
    move: [...input.move],
    dragTarget: input.dragTarget ? [...input.dragTarget] : undefined,
    strokes: [],
  };
  stream.nextSeq++;
  stream.lastAt = at;
  stream.creditMs = creditMs - 50;
  return true;
}
export function recordMotion(
  motion: Motion,
  bodies: Hider[],
  at: number,
): void {
  motion.history.push({
    at,
    bodies: bodies.map((h) => ({
      ...h,
      strokes: [],
      pendingPose: null,
      pendingSwitch: null,
    })),
  });
  while (motion.history.length > 2 && motion.history[1]!.at < at - 200)
    motion.history.shift();
}
export function sampleMotion(
  motion: Motion | undefined,
  bodies: Hider[],
  at: number,
): Hider[] {
  const history = motion?.history ?? [];
  const a = [...history].reverse().find((s) => s.at <= at);
  if (!a) return history[0]?.bodies ?? bodies;
  const b = history.find((s) => s.at > at);
  if (!b) return a.bodies;
  const u = (at - a.at) / (b.at - a.at);
  return a.bodies.map((h) => {
    const next = b.bodies.find((n) => n.playerId === h.playerId);
    return !next || next.slot !== h.slot
      ? h
      : {
          ...h,
          x: h.x + (next.x - h.x) * u,
          y: h.y + (next.y - h.y) * u,
          spinAngle: wrapAngle(
            h.spinAngle + angleDelta(h.spinAngle, next.spinAngle) * u,
          ),
        };
  });
}
export function stepMotion(
  motion: Motion,
  bodies: Hider[],
  caught: string[],
  pictures: Array<{ slot: number; width: number; height: number }>,
  phase: string,
  at: number,
): boolean {
  let changed = false;
  const initial = bodies.map((h) => ({ ...h, strokes: [] as never[] }));
  const paths = new Map<
    string,
    Array<{ fraction: number; x: number; y: number }>
  >();
  const turns = new Map<string, { delta: number; fraction: number }>();
  const elapsedMs = Math.max(0, at - motion.at);
  for (const h of bodies) {
    const input = motion.inputs.find((s) => s.playerId === h.playerId)?.input;
    if (
      !input ||
      caught.includes(h.playerId) ||
      !!h.pendingPose ||
      !!h.pendingSwitch ||
      !['hiding', 'search'].includes(phase)
    )
      continue;
    const picture = pictures.find((p) => p.slot === h.slot)!;
    const { width, height } = picture;
    const budget =
      (0.15 *
        Math.min(width, height) *
        (phase === 'hiding' ? 3 : 1) *
        elapsedMs) /
      1000;
    const speed = Math.max(
      phase === 'hiding' ? -360 : -90,
      Math.min(phase === 'hiding' ? 360 : 90, input.turn ?? 0),
    );
    const requested =
      Math.sign(speed) *
      Math.min(
        Math.abs((speed * elapsedMs) / 1000),
        input.turnDegrees ?? Infinity,
      );
    const delta = turnWithinPicture(h, requested, width, height);
    if (input.turnDegrees !== undefined)
      input.turnDegrees = Math.max(0, input.turnDegrees - Math.abs(delta));
    turns.set(h.playerId, {
      delta,
      fraction: speed
        ? Math.min(1, Math.abs(delta / ((speed * elapsedMs) / 1000)))
        : 1,
    });
    if (Math.abs(delta) > 1e-9) {
      h.spinAngle = wrapAngle(h.spinAngle + delta);
      h.z = Math.max(...bodies.map((b) => b.z)) + 1;
      changed = true;
    }
    const bounds = sweptBounds(
      h.pose,
      h.facing,
      width,
      height,
      h.spinAngle - delta,
      delta,
    );
    let dx = input.move[0] * budget,
      dy = input.move[1] * budget;
    if (input.dragTarget) {
      dx =
        (Math.max(bounds.minX, Math.min(bounds.maxX, input.dragTarget[0])) -
          h.x) *
        width;
      dy =
        (Math.max(bounds.minY, Math.min(bounds.maxY, input.dragTarget[1])) -
          h.y) *
        height;
      const ratio = Math.min(1, budget / (Math.hypot(dx, dy) || 1));
      dx *= ratio;
      dy *= ratio;
    }
    const path = [{ fraction: 0, x: h.x, y: h.y }];
    const next = moveHip(
      h,
      { x: dx, y: dy },
      bounds,
      bodies.filter(
        (o) =>
          o.playerId !== h.playerId &&
          o.slot === h.slot &&
          !caught.includes(o.playerId),
      ),
      width,
      height,
      (point, fraction) => path.push({ ...point, fraction }),
    );
    path.push({ ...next, fraction: 1 });
    paths.set(h.playerId, path);
    if (Math.hypot((next.x - h.x) * width, (next.y - h.y) * height) > 1e-8) {
      h.x = next.x;
      h.y = next.y;
      h.z = Math.max(...bodies.map((b) => b.z)) + 1;
      changed = true;
    }
  }
  // Record contact times as well as endpoints so rewind follows a slide and
  // holds a blocked body from the instant it stopped, rather than cutting corners.
  const fractions = [
    ...new Set(
      [...paths.values()]
        .flatMap((path) => path.map((p) => p.fraction))
        .concat([...turns.values()].map((t) => t.fraction)),
    ),
  ]
    .filter((f) => f > 0 && f < 1)
    .sort((a, b) => a - b);
  for (const fraction of fractions) {
    const sample = initial.map((h) => {
      const path = paths.get(h.playerId);
      if (!path) return h;
      const a = [...path].reverse().find((p) => p.fraction <= fraction)!;
      const b = path.find((p) => p.fraction > fraction);
      const u = b ? (fraction - a.fraction) / (b.fraction - a.fraction) : 0;
      const turn = turns.get(h.playerId);
      return {
        ...h,
        spinAngle: wrapAngle(
          h.spinAngle +
            (turn?.delta ?? 0) * Math.min(1, fraction / (turn?.fraction || 1)),
        ),
        x: a.x + ((b?.x ?? a.x) - a.x) * u,
        y: a.y + ((b?.y ?? a.y) - a.y) * u,
      };
    });
    recordMotion(motion, sample, motion.at + elapsedMs * fraction);
  }
  motion.at = at;
  if (elapsedMs > 0) recordMotion(motion, bodies, at);
  return changed;
}
export function restoreMotion(
  input: unknown,
  bodies: Hider[],
): Motion | undefined {
  if (input === undefined) return undefined;
  // Checkpoint data is private, but still parsed from unknown before use.
  if (typeof input !== 'object' || !input)
    throw new Error('Invalid motion checkpoint');
  const m = input as Record<string, unknown>;
  if (
    !Number.isSafeInteger(m.at) ||
    Number(m.at) < 0 ||
    !Array.isArray(m.inputs) ||
    !Array.isArray(m.history) ||
    m.history.length > 1024
  )
    throw new Error('Invalid motion checkpoint');
  for (const value of m.inputs as unknown[]) {
    if (!isRecord(value)) throw new Error('Invalid motion stream');
    const s = value;
    if (
      s.creditMs !== undefined &&
      (typeof s.creditMs !== 'number' ||
        !Number.isFinite(s.creditMs) ||
        s.creditMs < 0 ||
        s.creditMs > 100)
    )
      throw new Error('Invalid movement budget');
    if (
      !s ||
      typeof s !== 'object' ||
      !bodies.some((h) => h.playerId === s.playerId) ||
      typeof s.nextSeq !== 'number' ||
      !Number.isSafeInteger(s.nextSeq) ||
      s.nextSeq < 1 ||
      !(
        s.lastAt === null ||
        (typeof s.lastAt === 'number' &&
          Number.isSafeInteger(s.lastAt) &&
          s.lastAt >= 0 &&
          s.lastAt <= Number(m.at))
      )
    )
      throw new Error('Invalid motion stream');
    if (s.input !== null) {
      if (
        !isRecord(s.input) ||
        !Array.isArray(s.input.move) ||
        s.input.move.length !== 2 ||
        !s.input.move.every(
          (v: unknown) => typeof v === 'number' && Number.isFinite(v),
        ) ||
        !Array.isArray(s.input.strokes) ||
        s.input.strokes.length !== 0 ||
        typeof s.input.seq !== 'number' ||
        s.input.seq !== s.nextSeq - 1
      )
        throw new Error('Invalid movement input');
      if (
        s.input.dragTarget !== undefined &&
        (!Array.isArray(s.input.dragTarget) ||
          s.input.dragTarget.length !== 2 ||
          !s.input.dragTarget.every(
            (v: unknown) =>
              typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1,
          ))
      )
        throw new Error('Invalid drag target');
      if (
        s.creditMs !== undefined &&
        (typeof s.creditMs !== 'number' ||
          !Number.isFinite(s.creditMs) ||
          s.creditMs < 0 ||
          s.creditMs > 100)
      )
        throw new Error('Invalid movement budget');
      if (
        s.input.turn !== undefined &&
        (typeof s.input.turn !== 'number' ||
          !Number.isFinite(s.input.turn) ||
          Math.abs(s.input.turn) > 360)
      )
        throw new Error('Invalid turn input');
      if (
        s.input.turnDegrees !== undefined &&
        (typeof s.input.turnDegrees !== 'number' ||
          !Number.isFinite(s.input.turnDegrees) ||
          s.input.turnDegrees < 0 ||
          s.input.turnDegrees > 180)
      )
        throw new Error('Invalid turn budget');
      const probe = createMotion(Number(m.at), bodies);
      const stream = probe.inputs.find((p) => p.playerId === s.playerId)!;
      stream.nextSeq = s.input.seq;
      acceptInput(
        probe,
        String(s.playerId),
        {
          seq: s.input.seq,
          turn: s.input.turn === undefined ? 0 : Number(s.input.turn),
          turnDegrees:
            s.input.turnDegrees === undefined
              ? undefined
              : Number(s.input.turnDegrees),
          move: [Number(s.input.move[0]), Number(s.input.move[1])],
          strokes: [],
          dragTarget: s.input.dragTarget
            ? [Number(s.input.dragTarget[0]), Number(s.input.dragTarget[1])]
            : undefined,
        },
        Number(m.at),
      );
    }
  }
  if (
    m.inputs.length !== bodies.length ||
    new Set(m.inputs.map((s) => s.playerId)).size !== bodies.length
  )
    throw new Error('Invalid motion streams');
  let previousAt = -1;
  for (const value of m.history as unknown[]) {
    if (!isRecord(value)) throw new Error('Invalid motion history');
    const sample = value;
    if (
      !sample ||
      typeof sample.at !== 'number' ||
      !Number.isFinite(sample.at) ||
      sample.at < previousAt ||
      sample.at < 0 ||
      sample.at > Number(m.at) ||
      !Array.isArray(sample.bodies) ||
      sample.bodies.length !== bodies.length ||
      sample.bodies.some(
        (h: unknown) =>
          !isRecord(h) ||
          typeof h.spinAngle !== 'number' ||
          !Number.isFinite(h.spinAngle) ||
          h.spinAngle < 0 ||
          h.spinAngle >= 360 ||
          h.pendingSwitch !== null ||
          !Array.isArray(h.strokes) ||
          h.strokes.length !== 0 ||
          !bodies.some(
            (b) =>
              b.playerId === h.playerId &&
              POSES.includes(h.pose as Hider['pose']) &&
              typeof h.slot === 'number' &&
              Number.isInteger(h.slot) &&
              h.slot >= 1 &&
              h.slot <= 4 &&
              (h.facing === 'left' || h.facing === 'right'),
          ) ||
          typeof h.x !== 'number' ||
          !Number.isFinite(h.x) ||
          h.x < 0 ||
          h.x > 1 ||
          typeof h.y !== 'number' ||
          !Number.isFinite(h.y) ||
          h.y < 0 ||
          h.y > 1 ||
          typeof h.z !== 'number' ||
          !Number.isSafeInteger(h.z) ||
          h.z < 0,
      )
    )
      throw new Error('Invalid motion history');
    previousAt = sample.at;
  }
  return JSON.parse(JSON.stringify(input)) as Motion;
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
