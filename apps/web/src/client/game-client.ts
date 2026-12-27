import type { Pose } from '@brush-and-seek/geometry';
import type { PaintFragment, ConfirmedPaint } from '@brush-and-seek/geometry';
import { serverEventSchema } from '@brush-and-seek/protocol';
import type {
  RoomView,
  Seat,
  View,
  LobbyAction,
  PresetId,
} from '@brush-and-seek/protocol';
import type {
  RoomTransport,
  RoomConnection,
} from '../transport/room-transport';
import { GameStore } from './game-store';
import {
  moveHip,
  sweptBounds,
  turnWithinPicture,
  wrapAngle,
  angleDelta,
} from '@brush-and-seek/geometry';
import type { View as PlayerView } from '@brush-and-seek/protocol';

export type ClientState = {
  room: RoomView | null;
  connection:
    | 'idle'
    | 'connecting'
    | 'connected'
    | 'reconnecting'
    | 'offline'
    | 'replaced'
    | 'expired';
  error: string | null;
  session: {
    idleExpiresAt: number;
    absoluteExpiresAt: number;
    serverAt: number;
    idleWarning: boolean;
    absoluteWarning: boolean;
  } | null;
  confirmationPending: boolean;
  view: View | null;
  controlPending: boolean;
  // viewedSlot also includes optimistic local switches.
  confirmedViewedSlot?: number | null;
  guessFeedback?: {
    id: string;
    outcome: 'find' | 'miss';
    at: number;
    slot: number;
    x: number;
    y: number;
  } | null;
  catchFeedback?: {
    id: string;
    at: number;
    slot: number;
    x: number;
    y: number;
  } | null;
};
export type BackgroundDecoder = (url: string) => Promise<HTMLImageElement>;
const decodeBackground: BackgroundDecoder = async (url) => {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
};
export type LiveSoundCue = {
  slot: number;
  sources: Array<{ x: number }>;
  at: number;
};
export class GameClient {
  private cueBaselineAt = Infinity;
  private readonly heardCues = new Set<number>();
  private readonly cueListeners = new Set<(cue: LiveSoundCue) => void>();
  onSoundCue(listener: (cue: LiveSoundCue) => void): () => void {
    this.cueListeners.add(listener);
    return () => this.cueListeners.delete(listener);
  }

  private pendingPaint: Array<{
    seq: number | null;
    fragment: ConfirmedPaint;
  }> = [];
  paintVersion = 0;
  paint(fragment: PaintFragment): void {
    const own = this.store.current.view?.hiders.find(
      (h) => h.playerId === this.store.current.room?.selfId,
    );
    if (!this.canPaint() || !own) return;
    this.pendingPaint.push({
      seq: null,
      fragment: {
        ...fragment,
        points: fragment.points.map((p) => [...p]),
        drawingPose: own.pose,
      },
    });
    this.scheduleMovement();
    this.paintVersion++;
  }
  paintHistory(playerId: string): ConfirmedPaint[] {
    const confirmed =
      this.store.current.view?.hiders.find((h) => h.playerId === playerId)
        ?.strokes ?? [];
    return this.pendingPaint.length &&
      playerId === this.store.current.room?.selfId
      ? [...confirmed, ...this.pendingPaint.map((p) => p.fragment)]
      : confirmed;
  }
  private turnSpeed = 0;
  private turnDegrees: number | undefined;
  private movement: {
    move: [number, number];
    dragTarget?: [number, number] | undefined;
  } = { move: [0, 0] };
  private movementTimer: ReturnType<typeof setTimeout> | undefined;
  private nextSeq = 1;
  private stopAfterSync = false;
  private awaitingMovement = new Set<string>();
  private predictionAtMs = 0;
  private prediction: PlayerView['hiders'][number] | null = null;
  private renderSamples: Array<{ at: number; bodies: PlayerView['hiders'] }> =
    [];
  predictionVersion = 0;
  animatingMovement(): boolean {
    return (
      (this.canMove() &&
        (!!this.turnSpeed ||
          !!this.movement.dragTarget ||
          this.movement.move.some((v) => v !== 0))) ||
      (['hiding', 'search'].includes(this.store.current.room?.phase ?? '') &&
        this.serverNow() - (this.renderSamples.at(-1)?.at ?? 0) < 100)
    );
  }
  renderedHiders(): PlayerView['hiders'] {
    const view = this.store.current.view;
    if (!view) return [];
    if (!['hiding', 'search'].includes(view.room.phase)) return view.hiders;
    const at = this.serverNow() - 50;
    const a =
      [...this.renderSamples].reverse().find((s) => s.at <= at) ??
      this.renderSamples[0];
    if (!a) return view.hiders;
    const b = this.renderSamples.find((s) => s.at > at);
    return view.hiders.map((current) => {
      const from = a.bodies.find((h) => h.playerId === current.playerId);
      const to = b?.bodies.find((h) => h.playerId === current.playerId);
      if (!from) return current;
      if (!to || from.slot !== to.slot) return from;
      const u = Math.max(0, Math.min(1, (at - a.at) / (b!.at - a.at)));
      return {
        ...from,
        x: from.x + (to.x - from.x) * u,
        y: from.y + (to.y - from.y) * u,
        spinAngle: wrapAngle(
          from.spinAngle + angleDelta(from.spinAngle, to.spinAngle) * u,
        ),
      };
    });
  }
  movementEpoch = 0;
  canMove(): boolean {
    const own = this.store.current.view?.hiders.find(
      (h) => h.playerId === this.store.current.room?.selfId,
    );
    return this.canPaint() && !own?.pendingPose && !own?.pendingSwitch;
  }
  canPaint(): boolean {
    const { room, view, connection } = this.store.current;
    return (
      connection === 'connected' &&
      !this.stopAfterSync &&
      !!room &&
      ['hiding', 'search'].includes(room.phase) &&
      !!view?.assignments.some(
        (a) => a.playerId === room.selfId && a.role === 'hider',
      ) &&
      !view.caughtIds.includes(room.selfId) &&
      this.serverNow() < (view.deadlineAt ?? 0)
    );
  }
  move(direction: [number, number], dragTarget?: [number, number]): void {
    if (!this.canMove()) return;
    this.prediction = this.predictedHider();
    this.predictionAtMs = performance.now();
    const length = Math.max(1, Math.hypot(...direction));
    this.movement = {
      move: [direction[0] / length, direction[1] / length],
      dragTarget,
    };
    this.scheduleMovement();
  }
  turn(speed: number): void {
    if (!this.canMove() || !Number.isFinite(speed)) return;
    this.prediction = this.predictedHider();
    this.predictionAtMs = performance.now();
    this.turnDegrees = undefined;
    this.turnSpeed = Math.max(-360, Math.min(360, speed));
    this.scheduleMovement();
  }
  rotateBy(delta: number): void {
    if (!this.canMove() || !Number.isFinite(delta)) return;
    this.turnDegrees = Math.max(
      -180,
      Math.min(180, (this.turnDegrees ?? 0) + delta),
    );
    this.turnSpeed = Math.sign(this.turnDegrees) * 360;
    this.scheduleMovement();
  }
  flip(): Promise<boolean> {
    const room = this.store.current.room,
      own = this.store.current.view?.hiders.find(
        (h) => h.playerId === room?.selfId,
      );
    if (
      !this.canMove() ||
      !room?.matchId ||
      !own ||
      this.serverNow() < (own.flipUntil ?? 0)
    )
      return Promise.resolve(false);
    return this.sendControl({
      type: 'hider.flip',
      id: crypto.randomUUID(),
      matchId: room.matchId,
      data: {},
    });
  }
  private scheduleMovement(): void {
    if (this.movementTimer !== undefined) return;
    this.movementTimer = setTimeout(() => {
      this.movementTimer = undefined;
      if (!this.canPaint()) {
        this.clearMovement();
        return;
      }
      const id = crypto.randomUUID();
      this.awaitingMovement.add(id);
      const seq = this.nextSeq++;
      const pending = this.pendingPaint
        .filter((p) => p.seq === null)
        .slice(0, 16);
      for (const p of pending) p.seq = seq;
      this.socket?.send({
        type: 'hider.update',
        id,
        matchId: this.store.current.room!.matchId!,
        data: {
          ...this.movement,
          turn: this.turnSpeed,
          turnDegrees:
            this.turnDegrees === undefined
              ? undefined
              : Math.abs(this.turnDegrees),
          seq,
          switchRevision:
            this.store.current.view?.hiders.find(
              (h) => h.playerId === this.store.current.room?.selfId,
            )?.switchRevision ?? 0,
          poseRevision:
            this.store.current.view?.hiders.find(
              (h) => h.playerId === this.store.current.room?.selfId,
            )?.poseRevision ?? 0,
          strokes: pending.map(
            ({ fragment: { drawingPose: _pose, ...f } }) => f,
          ),
        },
      });
      const dialSent = this.turnDegrees !== undefined;
      if (dialSent) {
        this.turnDegrees = undefined;
        this.turnSpeed = 0;
      }
      if (
        dialSent ||
        this.pendingPaint.some((p) => p.seq === null) ||
        this.turnSpeed ||
        this.movement.dragTarget ||
        this.movement.move.some((v) => v !== 0)
      )
        this.scheduleMovement();
    }, 50);
  }
  private clearMovement(): void {
    clearTimeout(this.movementTimer);
    this.movementTimer = undefined;
    this.turnDegrees = undefined;
    this.turnSpeed = 0;
    this.movement = { move: [0, 0] };
    this.pendingPaint = [];
    this.awaitingMovement.clear();
    this.prediction = null;
  }
  predictedHider(): PlayerView['hiders'][number] | null {
    const view = this.store.current.view;
    const base =
      this.prediction ??
      view?.hiders.find((h) => h.playerId === view.room.selfId);
    if (!base || !view || !this.canMove()) return base ?? null;
    const picture = view.pictures.find((p) => p.slot === base.slot)!;
    const { width, height } = picture;
    const budget =
      (Math.max(0, performance.now() - this.predictionAtMs) / 1000) *
      0.15 *
      Math.min(width, height) *
      (view.room.phase === 'hiding' ? 3 : 1);
    let dx = this.movement.move[0] * budget,
      dy = this.movement.move[1] * budget;
    if (this.movement.dragTarget) {
      dx = (this.movement.dragTarget[0] - base.x) * width;
      dy = (this.movement.dragTarget[1] - base.y) * height;
      const ratio = Math.min(1, budget / (Math.hypot(dx, dy) || 1));
      dx *= ratio;
      dy *= ratio;
    }
    const limit = view.room.phase === 'hiding' ? 360 : 90;
    const speed = Math.max(-limit, Math.min(limit, this.turnSpeed));
    const requested =
      Math.sign(speed) *
      Math.min(
        (Math.abs(speed) *
          Math.max(0, performance.now() - this.predictionAtMs)) /
          1000,
        Math.abs(this.turnDegrees ?? Infinity),
      );
    const delta = turnWithinPicture(base, requested, width, height);
    const moved = {
      ...base,
      ...moveHip(
        base,
        { x: dx, y: dy },
        sweptBounds(
          base.pose,
          base.facing,
          width,
          height,
          base.spinAngle,
          delta,
        ),
        view.hiders.filter(
          (h) => h.playerId !== base.playerId && h.slot === base.slot,
        ),
        width,
        height,
      ),
    };
    moved.spinAngle = wrapAngle(base.spinAngle + delta);
    return moved;
  }
  private readonly guesses = new Map<
    string,
    { slot: number; x: number; y: number }
  >();
  private pendingView: number | null = null;
  private installedMatchId: string | null = null;
  private backgroundKey = '';
  private backgroundToken = 0;
  private readonly backgrounds = new Map<number, HTMLImageElement>();
  private readinessId: string | null = null;

  private readonly store = new GameStore();
  private socket: RoomConnection | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private generation = 0;
  private revision = -1;
  private attempt = 0;
  private clockReference: { serverAt: number; receivedAtMs: number } | null =
    null;
  private readonly pings = new Map<string, number>();
  private pendingConfirmation: string | null = null;
  private readonly controls = new Map<
    string,
    {
      resolve: (success: boolean) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  private pictureAbort: AbortController | null = null;

  constructor(
    private readonly transport: RoomTransport,
    private readonly decode: BackgroundDecoder = decodeBackground,
  ) {}
  background(slot: number): HTMLImageElement | undefined {
    return this.backgrounds.get(slot);
  }
  retryBackgrounds(): void {
    this.backgroundKey = '';
    this.loadBackgrounds();
  }
  private loadBackgrounds(): void {
    const view = this.store.current.view;
    if (
      !view ||
      !['hiding', 'loading', 'search', 'settling', 'reveal'].includes(
        view.room.phase,
      ) ||
      view.pictures.length !== 4
    ) {
      this.clearBackgrounds();
      return;
    }
    const key = JSON.stringify([
      this.generation,
      view.room.matchId,
      view.pictures,
    ]);
    if (this.backgroundKey === key) return;
    this.backgroundKey = key;
    const token = ++this.backgroundToken;
    this.backgrounds.clear();
    void Promise.all(
      view.pictures.map(async (picture) => {
        const image = await this.decode(picture.url);
        if (
          image.naturalWidth !== picture.width ||
          image.naturalHeight !== picture.height
        )
          throw new Error('Picture dimensions changed');
        return { slot: picture.slot, image };
      }),
    )
      .then((decoded) => {
        if (
          token !== this.backgroundToken ||
          this.store.current.connection !== 'connected'
        )
          return;
        for (const { slot, image } of decoded)
          this.backgrounds.set(slot, image);
        const seeker = view.assignments.some(
          (p) => p.playerId === view.room.selfId && p.role === 'seeker',
        );
        if (
          seeker &&
          this.store.current.view?.room.matchId === view.room.matchId &&
          ['hiding', 'loading', 'search'].includes(
            this.store.current.view.room.phase,
          ) &&
          !this.store.current.view.readyIds.includes(view.room.selfId) &&
          view.room.matchId
        ) {
          this.readinessId = crypto.randomUUID();
          this.socket?.send({
            type: 'pictures.ready',
            id: this.readinessId,
            matchId: view.room.matchId,
            data: {},
          });
        }
        this.store.update({});
      })
      .catch(() => {
        if (token === this.backgroundToken)
          this.store.update({
            error:
              'Could not load all four pictures. Retry picture loading to continue.',
          });
      });
  }
  private clearBackgrounds(): void {
    this.backgroundToken++;
    this.backgroundKey = '';
    this.backgrounds.clear();
    this.readinessId = null;
  }
  switchPicture(slot: number): Promise<boolean> {
    const room = this.store.current.room,
      own = this.store.current.view?.hiders.find(
        (h) => h.playerId === room?.selfId,
      );
    if (
      !this.canMove() ||
      !room?.matchId ||
      !own ||
      own.slot === slot ||
      !Number.isInteger(slot) ||
      slot < 1 ||
      slot > 4
    )
      return Promise.resolve(false);
    return this.sendControl({
      type: 'hider.switch',
      id: crypto.randomUUID(),
      matchId: room.matchId,
      data: { slot },
    });
  }
  changePose(pose: Pose): Promise<boolean> {
    const room = this.store.current.room;
    const own = this.store.current.view?.hiders.find(
      (h) => h.playerId === room?.selfId,
    );
    if (
      !this.canPaint() ||
      !room?.matchId ||
      !own ||
      own.pendingPose ||
      own.pendingSwitch ||
      own.pose === pose
    )
      return Promise.resolve(false);
    return this.sendControl({
      type: 'hider.pose',
      id: crypto.randomUUID(),
      matchId: room.matchId,
      data: { pose, expectedPoseRevision: own.poseRevision ?? 0 },
    });
  }
  configureTeams(
    seekers: number,
    hiders: number,
    timers?: PlayerView['room']['timers'],
  ): Promise<boolean> {
    return this.sendControl({
      type: 'lobby.configure',
      id: crypto.randomUUID(),
      matchId: null,
      data: { seekerSlots: seekers, hiderSlots: hiders, timers },
    });
  }
  startMatch(): Promise<boolean> {
    return this.sendControl({
      type: 'match.start',
      id: crypto.randomUUID(),
      matchId: null,
      data: { expectedRevision: this.store.current.room?.revision ?? 0 },
    });
  }
  rematch(): Promise<boolean> {
    const room = this.store.current.room;
    if (!room?.matchId) return Promise.resolve(false);
    return this.sendControl({
      type: 'match.rematch',
      id: crypto.randomUUID(),
      matchId: room.matchId,
      data: { expectedRevision: room.revision },
    });
  }
  returnToLobby(): Promise<boolean> {
    const room = this.store.current.room;
    if (!room?.matchId) return Promise.resolve(false);
    return this.sendControl({
      type: 'lobby.return',
      id: crypto.randomUUID(),
      matchId: room.matchId,
      data: {},
    });
  }
  viewPicture(slot: number): void {
    const room = this.store.current.room;
    const view = this.store.current.view;
    if (
      this.store.current.connection !== 'connected' ||
      !room?.matchId ||
      room.phase !== 'search' ||
      !view?.readyIds.includes(room.selfId) ||
      (view.deadlineAt !== null && this.serverNow() >= view.deadlineAt)
    )
      return;
    this.pendingView = slot;
    this.store.update({
      view: { ...view, self: { ...view.self, viewedSlot: slot } },
    });
    this.socket?.send({
      type: 'seeker.view',
      id: crypto.randomUUID(),
      matchId: room.matchId,
      data: { slot },
    });
  }
  guess(slot: number, x: number, y: number, displayShortCssPx?: number): void {
    const { room, view, connection } = this.store.current;
    if (
      connection !== 'connected' ||
      room?.phase !== 'search' ||
      !room.matchId ||
      !view?.readyIds.includes(room.selfId) ||
      (view.deadlineAt !== null && this.serverNow() >= view.deadlineAt) ||
      (view.self.cooldownUntil ?? 0) > this.serverNow() ||
      (view.self.viewedSlot !== slot && this.pendingView !== slot)
    )
      return;
    const id = crypto.randomUUID();
    if (this.guesses.size >= 32)
      this.guesses.delete(this.guesses.keys().next().value!);
    this.guesses.set(id, { slot, x, y });
    this.socket?.send({
      type: 'seeker.guess',
      id,
      matchId: room.matchId,
      data: {
        slot,
        x,
        y,
        ...(displayShortCssPx === undefined
          ? {}
          : { touch: { displayShortCssPx } }),
      },
    });
  }
  appointPicker(playerId: string): Promise<boolean> {
    return this.sendControl({
      type: 'pictures.appoint',
      id: crypto.randomUUID(),
      matchId: this.store.current.room?.matchId ?? null,
      data: { playerId },
    });
  }
  confirmPictures(): Promise<boolean> {
    return this.sendControl({
      type: 'pictures.confirm',
      id: crypto.randomUUID(),
      matchId: this.store.current.room?.matchId ?? null,
      data: {},
    });
  }

  subscribe(listener: (state: ClientState) => void): () => void {
    return this.store.subscribe(listener);
  }

  dismissError(): void {
    this.store.update({ error: null });
  }

  async createLobby(displayName: string): Promise<Seat | null> {
    return this.takeSeat(() => this.transport.create(displayName));
  }

  async joinLobby(roomId: string, displayName: string): Promise<Seat | null> {
    return this.takeSeat(() => this.transport.join(roomId, displayName));
  }

  private async takeSeat(request: () => Promise<Seat>): Promise<Seat | null> {
    this.store.update({ error: null, connection: 'connecting' });
    try {
      const seat = await request();
      this.resume(seat.roomId);
      return seat;
    } catch (error: unknown) {
      this.store.update({
        connection: 'idle',
        error:
          error instanceof Error
            ? error.message
            : 'Could not reach the room. Try again.',
      });
      return null;
    }
  }

  resume(roomId: string): void {
    this.disconnect();
    this.attempt = 0;
    this.store.update({
      room: null,
      view: null,
      controlPending: false,
      session: null,
      confirmationPending: false,
      connection: 'connecting',
      error: null,
    });
    this.open(roomId);
  }

  private open(roomId: string): void {
    const generation = ++this.generation;
    let nextProbeAtMs = 0;
    this.revision = -1;
    this.socket = this.transport.connect(roomId, {
      message: (data) => {
        if (generation !== this.generation) return;
        let input: unknown;
        try {
          input = typeof data === 'string' ? JSON.parse(data) : null;
        } catch {
          return;
        }
        const parsed = serverEventSchema.safeParse(input);
        if (!parsed.success) return;
        const event = parsed.data;
        switch (event.type) {
          case 'sound.cue': {
            const { room, view, connection } = this.store.current,
              started = view?.searchStartedAt,
              duration = room?.timers?.searchMs ?? 120000;
            if (
              connection !== 'connected' ||
              room?.matchId !== event.matchId ||
              room.phase !== 'search' ||
              !view?.readyIds.includes(room.selfId) ||
              !view.assignments.some(
                (p) => p.playerId === room.selfId && p.role === 'seeker',
              ) ||
              started === null ||
              started === undefined ||
              ![duration / 2, duration * 0.75].includes(
                event.serverAt - started,
              ) ||
              event.serverAt < this.cueBaselineAt ||
              this.serverNow() - event.serverAt > 1000 ||
              this.heardCues.has(event.serverAt)
            )
              break;
            this.heardCues.add(event.serverAt);
            for (const listener of this.cueListeners)
              listener({ ...event.data, at: event.serverAt });
            break;
          }
          case 'state.snapshot':
          case 'match.started':
          case 'match.ended':
          case 'phase.changed': {
            if (
              event.data.room.roomId !== roomId ||
              event.revision < this.revision
            )
              return;
            if (this.store.current.connection !== 'connected')
              this.cueBaselineAt = event.serverAt;
            const oldOwn = this.store.current.view?.hiders.find(
              (h) => h.playerId === event.data.room.selfId,
            );
            const newOwn = event.data.hiders.find(
              (h) => h.playerId === event.data.room.selfId,
            );
            if (
              oldOwn &&
              newOwn &&
              ((oldOwn.poseRevision ?? 0) !== (newOwn.poseRevision ?? 0) ||
                oldOwn.slot !== newOwn.slot ||
                (oldOwn.switchRevision ?? 0) !== (newOwn.switchRevision ?? 0))
            ) {
              this.clearMovement();
              this.movementEpoch++;
              this.nextSeq = event.data.self.nextSeq ?? 1;
            } else if (newOwn?.pendingPose || newOwn?.pendingSwitch) {
              this.turnDegrees = undefined;
              this.turnSpeed = 0;
              this.movement = { move: [0, 0] };
              this.prediction = null;
            }
            this.revision = event.revision;
            if (this.installedMatchId !== event.matchId) {
              this.heardCues.clear();
              this.renderSamples = [];
              this.clearMovement();
              this.nextSeq = event.data.self.nextSeq ?? 1;
              this.guesses.clear();
              this.pendingView = null;
              this.store.update({ guessFeedback: null, catchFeedback: null });
            }
            this.installedMatchId = event.matchId;
            this.renderSamples.push({
              at: event.serverAt,
              bodies: event.data.hiders,
            });
            this.renderSamples = this.renderSamples.slice(-12);
            this.pendingPaint = this.pendingPaint.filter(
              (p) => p.seq === null || p.seq >= (event.data.self.nextSeq ?? 1),
            );
            this.predictionVersion++;
            this.nextSeq = this.stopAfterSync
              ? (event.data.self.nextSeq ?? 1)
              : Math.max(this.nextSeq, event.data.self.nextSeq ?? 1);
            this.prediction =
              event.data.hiders.find(
                (h) => h.playerId === event.data.room.selfId,
              ) ?? null;
            this.predictionAtMs = performance.now();
            if (
              !['hiding', 'search'].includes(event.data.room.phase) ||
              event.data.caughtIds.includes(event.data.room.selfId)
            )
              this.clearMovement();
            if (event.data.self.viewedSlot === this.pendingView)
              this.pendingView = null;
            this.attempt = 0;
            this.clockReference = {
              serverAt: event.serverAt,
              receivedAtMs: performance.now(),
            };
            this.store.update({
              room: event.data.room,
              view: event.data,
              confirmedViewedSlot: event.data.self.viewedSlot,
              connection: 'connected',
              error: null,
            });
            this.loadBackgrounds();
            if (this.stopAfterSync) {
              this.stopAfterSync = false;
              this.move([0, 0]);
            }
            // A ping and its echo on every movement snapshot exhaust the seat budget.
            const nowMs = performance.now();
            if (event.type !== 'state.snapshot' || nowMs >= nextProbeAtMs) {
              nextProbeAtMs = nowMs + 5000;
              this.syncClock();
            }
            break;
          }
          case 'lobby.updated':
            if (
              !this.store.current.room ||
              this.revision < 0 ||
              event.revision <= this.revision ||
              event.data.roomId !== roomId
            )
              return;
            this.revision = event.revision;
            this.store.update({
              room: event.data,
              view: this.store.current.view
                ? { ...this.store.current.view, room: event.data }
                : null,
            });
            break;
          case 'pictures.updated':
            if (
              event.matchId === this.store.current.room?.matchId &&
              event.revision >= this.revision &&
              this.store.current.view
            )
              this.store.update({
                view: {
                  ...this.store.current.view,
                  pickerId: event.data.pickerId,
                  filledSlots: event.data.filledSlots,
                  deadlineAt: event.data.deadlineAt,
                },
              });
            break;
          case 'action.ack':
            if (event.replyTo) this.awaitingMovement.delete(event.replyTo);
            if (event.replyTo === this.readinessId) this.readinessId = null;
            if (event.replyTo) this.finishControl(event.replyTo, true);
            break;
          case 'guess.result': {
            const point = event.replyTo && this.guesses.get(event.replyTo);
            if (!point || event.matchId !== this.store.current.room?.matchId)
              break;
            this.guesses.delete(event.replyTo!);
            this.store.update({
              guessFeedback: {
                ...point,
                id: event.replyTo!,
                outcome: event.data.outcome,
                at: event.serverAt,
              },
              view: this.store.current.view
                ? {
                    ...this.store.current.view,
                    self: {
                      ...this.store.current.view.self,
                      cooldownUntil: event.data.cooldownUntil,
                    },
                  }
                : null,
            });
            break;
          }
          case 'hider.caught':
            if (event.matchId === this.store.current.room?.matchId)
              this.store.update({
                catchFeedback: {
                  id: `${event.revision}:${event.data.playerId}`,
                  at: event.serverAt,
                  slot: event.data.slot,
                  x: event.data.x,
                  y: event.data.y,
                },
              });
            break;
          case 'error':
            if (event.replyTo && this.awaitingMovement.has(event.replyTo)) {
              this.clearMovement();
              this.stopAfterSync = true;
              if (event.data.expectedSeq) this.nextSeq = event.data.expectedSeq;
              this.syncView();
            }
            if (event.replyTo) this.guesses.delete(event.replyTo);
            if (event.replyTo) this.finishControl(event.replyTo, false);
            if (event.replyTo === this.pendingConfirmation)
              this.pendingConfirmation = null;
            this.store.update({
              error:
                event.data.message +
                (event.data.retryAfterMs
                  ? ` Try again in ${Math.ceil(event.data.retryAfterMs / 1000)} seconds.`
                  : ''),
              confirmationPending: this.pendingConfirmation !== null,
            });
            break;
          case 'session.status': {
            const current = this.store.current.session;
            if (
              current &&
              (event.serverAt < current.serverAt ||
                event.data.idleExpiresAt < current.idleExpiresAt)
            )
              return;
            if (event.replyTo === this.pendingConfirmation)
              this.pendingConfirmation = null;
            this.clockReference = {
              serverAt: event.serverAt,
              receivedAtMs: performance.now(),
            };
            this.store.update({
              session: {
                ...event.data,
                serverAt: event.serverAt,
                idleWarning:
                  event.data.idleExpiresAt < event.data.absoluteExpiresAt &&
                  event.serverAt >= event.data.idleExpiresAt - 120_000,
                absoluteWarning:
                  event.serverAt >= event.data.absoluteExpiresAt - 600_000,
              },
              confirmationPending: this.pendingConfirmation !== null,
            });
            break;
          }
          case 'clock.pong': {
            if (event.data.probeId)
              this.socket?.send({
                type: 'clock.observed',
                id: crypto.randomUUID(),
                matchId: this.store.current.room?.matchId ?? null,
                data: { probeId: event.data.probeId },
              });
            const sentAtMs = event.replyTo && this.pings.get(event.replyTo);
            if (typeof sentAtMs === 'number') {
              const receivedAtMs = performance.now();
              this.clockReference = {
                serverAt: event.serverAt + (receivedAtMs - sentAtMs) / 2,
                receivedAtMs,
              };
              this.pings.delete(event.replyTo ?? '');
            }
            break;
          }
          default: {
            const exhaustive: never = event;
            return exhaustive;
          }
        }
      },
      close: (code) => {
        if (generation !== this.generation) return;
        this.clearMovement();
        this.installedMatchId = null;
        this.guesses.clear();
        this.pendingView = null;
        this.store.update({ guessFeedback: null, catchFeedback: null });
        this.clearBackgrounds();
        this.cancelControls();
        this.pendingConfirmation = null;
        this.pings.clear();
        this.store.update({ session: null, confirmationPending: false });
        if (code === 4009 || code === 4001) {
          this.store.update({
            room: null,
            view: null,
            connection: code === 4009 ? 'replaced' : 'expired',
            error:
              code === 4009
                ? 'This game is open in another tab.'
                : 'Your guest session has expired or this room is no longer available.',
          });
          return;
        }
        if (code === 1000) {
          this.store.update({ connection: 'offline' });
          return;
        }
        this.store.update({ connection: 'reconnecting' });
        const delayMs = Math.min(
          10_000,
          500 * 2 ** Math.min(this.attempt++, 5) * (1 + Math.random() * 0.5),
        );
        this.retryTimer = setTimeout(() => {
          if (generation === this.generation) this.open(roomId);
        }, delayMs);
      },
    });
  }

  disconnect(): void {
    this.stopAfterSync = false;
    this.clearMovement();
    this.installedMatchId = null;
    this.guesses.clear();
    this.pendingView = null;
    this.store.update({ guessFeedback: null, catchFeedback: null });
    this.generation++;
    this.clearBackgrounds();
    clearTimeout(this.retryTimer);
    this.socket?.close();
    this.socket = null;
    this.pendingConfirmation = null;
    this.pings.clear();
    this.clockReference = null;
    this.cancelControls();
  }

  syncClock(): void {
    if (this.store.current.connection !== 'connected') return;
    const id = crypto.randomUUID();
    this.pings.clear();
    this.pings.set(id, performance.now());
    if (
      !this.socket?.send({
        type: 'clock.ping',
        id,
        matchId: this.store.current.room?.matchId ?? null,
        data: {},
      })
    )
      this.pings.delete(id);
  }

  sessionDisplay() {
    const state = this.store.current;
    const session = state.session;
    if (
      !session ||
      state.connection !== 'connected' ||
      (!session.idleWarning && !session.absoluteWarning)
    )
      return null;
    const now = this.clockReference
      ? this.clockReference.serverAt +
        performance.now() -
        this.clockReference.receivedAtMs
      : session.serverAt;
    const expiryAt = Math.min(session.idleExpiresAt, session.absoluteExpiresAt);
    return {
      idleWarning: session.idleWarning,
      absoluteWarning: session.absoluteWarning,
      secondsLeft: Math.max(0, Math.ceil((expiryAt - now) / 1000)),
      absoluteSecondsLeft: Math.max(
        0,
        Math.ceil((session.absoluteExpiresAt - now) / 1000),
      ),
      canConfirm:
        session.idleWarning && now < expiryAt && !state.confirmationPending,
      key: `${session.idleWarning}:${session.absoluteWarning}:${session.idleExpiresAt}:${session.absoluteExpiresAt}`,
    };
  }

  confirmPresence(): void {
    if (!this.sessionDisplay()?.canConfirm) return;
    const id = crypto.randomUUID();
    this.pendingConfirmation = id;
    this.store.update({ confirmationPending: true, error: null });
    if (
      !this.socket?.send({
        type: 'session.stay',
        id,
        matchId: this.store.current.room?.matchId ?? null,
        data: {},
      })
    ) {
      this.pendingConfirmation = null;
      this.store.update({
        confirmationPending: false,
        error: 'Reconnect before confirming your presence.',
      });
    }
  }

  async leaveLobby(): Promise<boolean> {
    const roomId = this.store.current.room?.roomId;
    if (!roomId) return false;
    try {
      await this.transport.leave(roomId);
      this.disconnect();
      this.store.update({
        room: null,
        view: null,
        session: null,
        confirmationPending: false,
        connection: 'idle',
        error: null,
      });
      return true;
    } catch {
      this.store.update({ error: 'Could not leave the Lobby. Try again.' });
      return false;
    }
  }

  serverNow(): number {
    return this.clockReference
      ? this.clockReference.serverAt +
          performance.now() -
          this.clockReference.receivedAtMs
      : 0;
  }
  private sendControl(action: LobbyAction): Promise<boolean> {
    if (
      this.store.current.connection !== 'connected' ||
      this.store.current.controlPending
    )
      return Promise.resolve(false);
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.finishControl(action.id, false);
        this.store.update({
          error: 'No reply yet. Check the restored state before trying again.',
        });
        this.syncView();
      }, 10_000);
      this.controls.set(action.id, { resolve, timer });
      this.store.update({ controlPending: true, error: null });
      if (!this.socket?.send(action)) {
        this.finishControl(action.id, false);
        this.store.update({ error: 'Reconnect before using this control.' });
      }
    });
  }
  private finishControl(id: string, success: boolean): void {
    const pending = this.controls.get(id);
    if (!pending) return;
    clearTimeout(pending.timer);
    this.controls.delete(id);
    this.store.update({
      controlPending: this.controls.size > 0 || this.pictureAbort !== null,
    });
    pending.resolve(success);
  }
  private cancelControls(): void {
    for (const pending of this.controls.values()) {
      clearTimeout(pending.timer);
      pending.resolve(false);
    }
    this.controls.clear();
    this.pictureAbort?.abort();
    this.pictureAbort = null;
    this.store.update({ controlPending: false });
  }
  private syncView(): void {
    this.socket?.send({
      type: 'state.sync',
      id: crypto.randomUUID(),
      matchId: this.store.current.room?.matchId ?? null,
      data: {},
    });
  }

  clearPicture(slot: number): Promise<boolean> {
    const matchId = this.store.current.room?.matchId;
    if (!matchId) return Promise.resolve(false);
    return this.sendControl({
      type: 'pictures.clear',
      id: crypto.randomUUID(),
      matchId,
      data: { slot },
    });
  }
  picture(slot: number) {
    return this.store.current.view?.pictures.find((p) => p.slot === slot);
  }
  selectPreset(slot: number, presetId: PresetId): Promise<boolean> {
    return this.savePicture(slot, presetId);
  }
  uploadPicture(slot: number, bytes: Blob): Promise<boolean> {
    return this.savePicture(slot, bytes);
  }
  private async savePicture(
    slot: number,
    input: PresetId | Blob,
  ): Promise<boolean> {
    const room = this.store.current.room;
    if (
      !room?.matchId ||
      this.store.current.connection !== 'connected' ||
      this.store.current.controlPending
    )
      return false;
    const generation = this.generation;
    const abort = new AbortController();
    this.pictureAbort = abort;
    this.store.update({ controlPending: true, error: null });
    try {
      if (typeof input === 'string')
        await this.transport.setPreset(
          room.roomId,
          room.matchId,
          slot,
          input,
          abort.signal,
        );
      else
        await this.transport.uploadPicture(
          room.roomId,
          room.matchId,
          slot,
          input,
          abort.signal,
        );
      if (generation !== this.generation) return false;
      this.syncView();
      return true;
    } catch (error: unknown) {
      if (generation === this.generation)
        this.store.update({
          error:
            error instanceof Error
              ? error.message
              : 'Could not save this picture. Try again.',
        });
      return false;
    } finally {
      if (generation === this.generation) {
        this.pictureAbort = null;
        this.store.update({ controlPending: this.controls.size > 0 });
      }
    }
  }
}
