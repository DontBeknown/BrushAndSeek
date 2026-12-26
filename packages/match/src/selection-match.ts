import { restorePendingSwitch } from './picture-switches';
import { applyPose, requirePoseFits, restorePendingPose } from './poses';
import type { Pose } from '@brush-and-seek/geometry';
import { appendPaint, restorePaint } from './paint';
import {
  POSES,
  POSE_MAP_VERSION,
  rotatedBounds,
  nearestOpenHip,
  hipsSeparated,
} from '@brush-and-seek/geometry';
import { placeHiders } from './hiding-placement';
import type { Hider } from './hiding-placement';
import { drawRoles, randomUnit } from './role-draw';
import type { Assignment, RolePlayer } from './role-draw';
import { RuleError } from './rule-error';
import { findHit } from './guesses';
import {
  createMotion,
  acceptInput,
  recordMotion,
  sampleMotion,
  stepMotion,
  restoreMotion,
} from './movement';
import type { Motion, HiderInput } from './movement';
import type { Guess, GuessTiming, GuessResult } from './guesses';

export type Preset = {
  kind?: 'upload';
  id: string;
  name: string;
  url: string;
  width: number;
  height: number;
};
export type Picture = {
  slot: number;
  kind: 'preset' | 'upload';
  url: string;
  width: number;
  height: number;
};
export type MatchPhase =
  | 'selection'
  | 'appointment_wait'
  | 'selection_wait'
  | 'hiding'
  | 'loading'
  | 'search'
  | 'settling'
  | 'reveal'
  | 'complete'
  | 'abandoned';
export type SoundCue = {
  playerId: string;
  matchId: string;
  at: number;
  slot: number;
  sources: Array<{ x: number }>;
};
export type RoundTimers = { hidingMs: number; searchMs: number };
export function roundTimers(
  value: unknown = { hidingMs: 90000, searchMs: 120000 },
): RoundTimers {
  const valid = (ms: unknown): ms is number =>
    integer(ms) && ms >= 30000 && ms <= 180000 && ms % 30000 === 0;
  if (!record(value) || !valid(value.hidingMs) || !valid(value.searchMs))
    throw new RuleError('INVALID_INPUT');
  return { hidingMs: value.hidingMs, searchMs: value.searchMs };
}
export type MatchCheckpoint = {
  timers: RoundTimers;
  cueIndex?: number;
  seekerUntil?: number | null;
  historyFromAt?: number;
  version: 4;
  motion?: Motion | undefined;
  caughtIds: string[];
  seekerStates: Array<{
    playerId: string;
    viewedSlot: number;
    cooldownUntil: number | null;
  }>;
  winner: 'hiders' | 'seekers' | null;
  endedAt: number | null;
  historyRecorded: boolean;
  hiders: Hider[];
  readyIds: string[];
  searchStartedAt: number | null;
  uvMapVersion: typeof POSE_MAP_VERSION;
  matchId: string;
  revision: number;
  phase: MatchPhase;
  pickerId: string | null;
  deadlineAt: number;
  pickerUntil: number | null;
  locked: boolean;
  players: Array<Assignment & { connected: boolean }>;
  pictures: Array<{ slot: number; presetId: string }>;
  catalogue: Preset[];
};
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
const integer = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export class Match {
  private readonly soundCues: SoundCue[] = [];
  takeSoundCues(): SoundCue[] {
    return this.soundCues.splice(0);
  }
  private cueDeadline(): number {
    return this.state.phase === 'search' && (this.state.cueIndex ?? 0) < 2
      ? this.state.searchStartedAt! +
          this.state.timers.searchMs * (this.state.cueIndex ? 0.75 : 0.5)
      : Infinity;
  }
  private sampleSoundCues(at: number): void {
    this.state.cueIndex = (this.state.cueIndex ?? 0) + 1;
    this.state.revision++;
    for (const seeker of this.state.players.filter(
      (p) =>
        p.role === 'seeker' &&
        p.connected &&
        this.state.readyIds.includes(p.playerId),
    )) {
      const slot = this.seeker(seeker.playerId).viewedSlot;
      const sources = this.state.hiders
        .filter(
          (h) => h.slot === slot && !this.state.caughtIds.includes(h.playerId),
        )
        .map((h) => ({ x: h.x }));
      if (sources.length)
        this.soundCues.push({
          playerId: seeker.playerId,
          matchId: this.state.matchId,
          at,
          slot,
          sources,
        });
    }
  }
  private constructor(
    private readonly state: MatchCheckpoint,
    private readonly random: () => number,
  ) {}

  static start(
    matchId: string,
    players: readonly RolePlayer[],
    seekers: number,
    hiders: number,
    at: number,
    presets: readonly Preset[],
    random: () => number,
    timers?: RoundTimers,
  ): Match {
    if (
      presets.length < 4 ||
      new Set(presets.map((preset) => preset.id)).size !== presets.length
    )
      throw new RuleError('INVALID_INPUT');
    const assignments = drawRoles(players, seekers, hiders, random);
    const pickerId =
      seekers === 1
        ? (assignments.find((player) => player.role === 'seeker')?.playerId ??
          null)
        : null;
    return new Match(
      {
        version: 4,
        timers: roundTimers(timers),
        cueIndex: 0,
        caughtIds: [],
        seekerStates: assignments
          .filter((p) => p.role === 'seeker')
          .map((p) => ({
            playerId: p.playerId,
            viewedSlot: 1,
            cooldownUntil: null,
          })),
        winner: null,
        endedAt: null,
        historyRecorded: false,
        hiders: [],
        readyIds: [],
        searchStartedAt: null,
        uvMapVersion: POSE_MAP_VERSION,
        matchId,
        revision: 1,
        phase: 'selection',
        pickerId,
        deadlineAt: at + (pickerId ? 120_000 : 15_000),
        pickerUntil: null,
        locked: false,
        players: assignments.map((player) => ({ ...player, connected: true })),
        pictures: [],
        catalogue: presets.map((preset) => ({ ...preset })),
      },
      random,
    );
  }

  static restore(input: unknown, random: () => number): Match {
    if (
      !record(input) ||
      (input.version !== 1 &&
        input.version !== 2 &&
        input.version !== 3 &&
        input.version !== 4) ||
      typeof input.matchId !== 'string' ||
      !integer(input.revision) ||
      !integer(input.deadlineAt) ||
      !(input.pickerUntil === null || integer(input.pickerUntil)) ||
      !(input.pickerId === null || typeof input.pickerId === 'string') ||
      typeof input.locked !== 'boolean' ||
      ![
        'selection',
        'appointment_wait',
        'selection_wait',
        'hiding',
        'loading',
        'search',
        'settling',
        'reveal',
        'complete',
        'abandoned',
      ].includes(String(input.phase)) ||
      !Array.isArray(input.players) ||
      !Array.isArray(input.pictures) ||
      !Array.isArray(input.catalogue)
    )
      throw new Error('Invalid Match checkpoint');
    const players = input.players.map(
      (player: unknown): Assignment & { connected: boolean } => {
        if (
          !record(player) ||
          typeof player.playerId !== 'string' ||
          (player.role !== 'hider' && player.role !== 'seeker') ||
          typeof player.connected !== 'boolean'
        )
          throw new Error('Invalid Match player');
        return {
          playerId: player.playerId,
          role: player.role,
          connected: player.connected,
        };
      },
    );
    const catalogue = input.catalogue.map((preset: unknown) => {
      if (
        !record(preset) ||
        typeof preset.id !== 'string' ||
        typeof preset.name !== 'string' ||
        typeof preset.url !== 'string' ||
        !(preset.kind === undefined
          ? preset.url.startsWith('/presets/')
          : preset.kind === 'upload' &&
            /^\/api\/v1\/rooms\/[A-Z0-9]{4,32}\/matches\/[\w-]+\/pictures\/[1-4]\?v=[\w-]+$/.test(
              preset.url,
            )) ||
        !integer(preset.width) ||
        preset.width === 0 ||
        !integer(preset.height) ||
        preset.height === 0
      )
        throw new Error('Invalid preset checkpoint');
      return {
        ...(preset.kind === 'upload' ? { kind: 'upload' as const } : {}),
        id: preset.id,
        name: preset.name,
        url: preset.url,
        width: preset.width,
        height: preset.height,
      };
    });
    const pictures = input.pictures.map((picture: unknown) => {
      if (
        !record(picture) ||
        !integer(picture.slot) ||
        picture.slot < 1 ||
        picture.slot > 4 ||
        typeof picture.presetId !== 'string' ||
        !catalogue.some((preset) => preset.id === picture.presetId)
      )
        throw new Error('Invalid picture checkpoint');
      return { slot: picture.slot, presetId: picture.presetId };
    });
    // Ticket 03 previews have no placement to restore. Never invent a saved spawn.
    const phase =
      input.version === 1 && input.phase === 'hiding'
        ? 'abandoned'
        : input.phase;
    if (
      phase !== 'selection' &&
      phase !== 'appointment_wait' &&
      phase !== 'selection_wait' &&
      phase !== 'hiding' &&
      phase !== 'loading' &&
      phase !== 'search' &&
      phase !== 'settling' &&
      phase !== 'reveal' &&
      phase !== 'complete' &&
      phase !== 'abandoned'
    )
      throw new Error('Invalid phase checkpoint');
    const hiders = parseHiders(input.hiders ?? []);
    const readyIds = input.readyIds ?? [];
    const timers = roundTimers(input.timers);
    const searchStartedAt = input.searchStartedAt ?? null;
    if (
      (Number(input.version) >= 2 &&
        (input.hiders === undefined ||
          input.readyIds === undefined ||
          input.searchStartedAt === undefined ||
          input.uvMapVersion !== POSE_MAP_VERSION)) ||
      !Array.isArray(readyIds) ||
      new Set(readyIds).size !== readyIds.length ||
      !readyIds.every(
        (id: unknown) =>
          typeof id === 'string' &&
          players.some(
            (p) => p.playerId === id && p.role === 'seeker' && p.connected,
          ),
      ) ||
      !(searchStartedAt === null || integer(searchStartedAt)) ||
      (input.uvMapVersion !== undefined &&
        input.uvMapVersion !== POSE_MAP_VERSION) ||
      ([
        'hiding',
        'loading',
        'search',
        'settling',
        'reveal',
        'complete',
      ].includes(phase) &&
        (Number(input.version) < 2 ||
          hiders.length !==
            players.filter((p) => p.role === 'hider').length)) ||
      new Set(hiders.map((h) => h.playerId)).size !== hiders.length ||
      new Set(hiders.map((h) => h.z)).size !== hiders.length ||
      ([
        'hiding',
        'loading',
        'search',
        'settling',
        'reveal',
        'complete',
      ].includes(phase) &&
        (!input.locked || pictures.length !== 4)) ||
      (phase === 'search' &&
        (searchStartedAt === null ||
          input.deadlineAt !== searchStartedAt + timers.searchMs)) ||
      hiders.some(
        (h) =>
          !players.some((p) => p.playerId === h.playerId && p.role === 'hider'),
      )
    )
      throw new Error('Invalid Hiding checkpoint');
    const winner = input.winner ?? null;
    const endedAt = input.endedAt ?? null;
    const seekerUntil = input.seekerUntil ?? null;
    if (input.historyFromAt !== undefined && !integer(input.historyFromAt))
      throw new Error('Invalid recovery history boundary');
    if (
      seekerUntil !== null &&
      (!integer(seekerUntil) ||
        searchStartedAt === null ||
        seekerUntil < searchStartedAt + 30_000 ||
        seekerUntil > searchStartedAt + timers.searchMs ||
        !['search', 'settling', 'reveal', 'complete'].includes(phase) ||
        (phase === 'search' && readyIds.length > 0))
    )
      throw new Error('Invalid Seeker grace');
    const historyRecorded = input.historyRecorded ?? false;
    const finished = phase === 'reveal' || phase === 'complete';
    if (
      (Number(input.version) >= 3 &&
        (input.winner === undefined ||
          input.endedAt === undefined ||
          input.historyRecorded === undefined)) ||
      (Number(input.version) < 3 &&
        ['settling', 'reveal', 'complete'].includes(phase)) ||
      (winner !== null && winner !== 'hiders' && winner !== 'seekers') ||
      !(endedAt === null || integer(endedAt)) ||
      typeof historyRecorded !== 'boolean' ||
      (finished
        ? winner === null || endedAt === null
        : winner !== null || endedAt !== null || historyRecorded) ||
      (['settling', 'reveal', 'complete'].includes(phase) &&
        searchStartedAt === null) ||
      (phase === 'settling' &&
        input.deadlineAt !== Number(searchStartedAt) + timers.searchMs + 150) ||
      (finished &&
        winner === 'hiders' &&
        ((endedAt !== Number(searchStartedAt) + timers.searchMs + 150 &&
          !(
            endedAt === seekerUntil &&
            Number(endedAt) < Number(searchStartedAt) + timers.searchMs
          )) ||
          input.deadlineAt !== Number(endedAt) + 10_000))
    )
      throw new Error('Invalid outcome checkpoint');
    if (
      input.cueIndex !== undefined &&
      (!integer(input.cueIndex) || input.cueIndex > 2)
    )
      throw new Error('Invalid cue cursor');
    const caughtIds = input.caughtIds ?? [];
    if (
      hiders.some(
        (h) =>
          h.pendingPose &&
          (phase !== 'search' ||
            h.pendingPose.toPose === h.pose ||
            (Array.isArray(caughtIds) && caughtIds.includes(h.playerId))),
      )
    )
      throw new Error('Invalid pending Pose checkpoint');
    if (
      hiders.some(
        (h) =>
          h.pendingSwitch &&
          (phase !== 'search' ||
            h.pendingPose ||
            h.pendingSwitch.toSlot === h.slot ||
            (Array.isArray(caughtIds) && caughtIds.includes(h.playerId))),
      )
    )
      throw new Error('Invalid pending switch checkpoint');
    const seekerStates =
      input.seekerStates ??
      players
        .filter((p) => p.role === 'seeker')
        .map((p) => ({
          playerId: p.playerId,
          viewedSlot: 1,
          cooldownUntil: null,
        }));
    if (
      (input.version === 4 &&
        (!Array.isArray(input.caughtIds) ||
          !Array.isArray(input.seekerStates))) ||
      !Array.isArray(caughtIds) ||
      new Set(caughtIds).size !== caughtIds.length ||
      !caughtIds.every(
        (id: unknown) =>
          typeof id === 'string' && hiders.some((h) => h.playerId === id),
      ) ||
      !Array.isArray(seekerStates)
    )
      throw new Error('Invalid catch checkpoint');
    const parsedSeekers = seekerStates.map((s: unknown) => {
      if (
        !record(s) ||
        typeof s.playerId !== 'string' ||
        !players.some(
          (p) => p.playerId === s.playerId && p.role === 'seeker',
        ) ||
        !integer(s.viewedSlot) ||
        s.viewedSlot < 1 ||
        s.viewedSlot > 4 ||
        !(s.cooldownUntil === null || integer(s.cooldownUntil))
      )
        throw new Error('Invalid Seeker checkpoint');
      return {
        playerId: s.playerId,
        viewedSlot: s.viewedSlot,
        cooldownUntil: s.cooldownUntil,
      };
    });
    if (
      new Set(parsedSeekers.map((s) => s.playerId)).size !==
        parsedSeekers.length ||
      parsedSeekers.length !==
        players.filter((p) => p.role === 'seeker').length ||
      (winner === 'seekers' &&
        (phase !== 'complete' ||
          caughtIds.length !== hiders.length ||
          endedAt === null ||
          endedAt < Number(searchStartedAt) ||
          endedAt > Number(searchStartedAt) + timers.searchMs + 150 ||
          input.deadlineAt !== endedAt)) ||
      (winner === 'hiders' && caughtIds.length === hiders.length)
    )
      throw new Error('Invalid Seeker outcome');
    for (const hider of hiders) {
      const selected = pictures.find((p) => p.slot === hider.slot);
      const picture = catalogue.find((p) => p.id === selected?.presetId);
      if (!picture) throw new Error('Invalid Hider picture');
      const bounds = rotatedBounds(
        hider.pose,
        hider.facing,
        picture.width,
        picture.height,
        hider.spinAngle,
      );
      // Recover older edge contacts only within floating-point roundoff.
      const x = Math.max(bounds.minX, Math.min(bounds.maxX, hider.x));
      const y = Math.max(bounds.minY, Math.min(bounds.maxY, hider.y));
      if (Math.abs(x - hider.x) <= 1e-12) hider.x = x;
      if (Math.abs(y - hider.y) <= 1e-12) hider.y = y;
      if (
        hider.x < bounds.minX ||
        hider.x > bounds.maxX ||
        hider.y < bounds.minY ||
        hider.y > bounds.maxY ||
        hiders.some(
          (other) =>
            other.playerId !== hider.playerId &&
            !caughtIds.includes(hider.playerId) &&
            !caughtIds.includes(other.playerId) &&
            other.slot === hider.slot &&
            !hipsSeparated(hider, other, picture.width, picture.height),
        )
      )
        throw new Error('Invalid Hider placement');
    }
    return new Match(
      {
        version: 4,
        timers,
        caughtIds: [...caughtIds] as string[],
        seekerStates: parsedSeekers,
        winner,
        endedAt,
        historyRecorded,
        hiders,
        motion:
          input.version === 4 ? restoreMotion(input.motion, hiders) : undefined,
        readyIds: [...readyIds] as string[],
        searchStartedAt,
        cueIndex: Number(input.cueIndex ?? 0),
        seekerUntil,
        ...(input.historyFromAt !== undefined
          ? { historyFromAt: Number(input.historyFromAt) }
          : {}),
        uvMapVersion: POSE_MAP_VERSION,
        matchId: input.matchId,
        revision: input.revision,
        deadlineAt: input.deadlineAt,
        pickerUntil: input.pickerUntil,
        pickerId: input.pickerId,
        locked: input.locked,
        phase,
        players,
        pictures,
        catalogue,
      },
      random,
    );
  }

  get phase(): MatchPhase {
    return this.state.phase;
  }
  get revision(): number {
    return this.state.revision;
  }
  get matchId(): string {
    return this.state.matchId;
  }
  recover(at: number): void {
    this.stopMovement();
    this.advanceTo(at);
    if (this.state.motion) {
      this.state.motion.at = Math.max(at, this.state.motion.at);
      this.state.motion.history = [];
      recordMotion(this.state.motion, this.state.hiders, this.state.motion.at);
    }
    this.state.historyFromAt = Math.max(at, this.state.historyFromAt ?? 0);
    this.state.revision++;
  }

  appoint(
    actor: string,
    host: string | null,
    picker: string,
    at: number,
  ): void {
    this.advanceTo(at);
    if (this.state.phase !== 'selection' || this.state.pickerId !== null)
      throw new RuleError('WRONG_PHASE');
    if (actor !== host || !this.member(actor).connected)
      throw new RuleError('FORBIDDEN');
    if (!this.seekers().some((player) => player.playerId === picker))
      throw new RuleError('INVALID_INPUT');
    this.appointPicker(picker, at);
  }

  clearPicture(actor: string, slot: number, at: number): boolean {
    this.advanceTo(at);
    this.requirePicker(actor);
    if (!Number.isInteger(slot) || slot < 1 || slot > 4)
      throw new RuleError('INVALID_INPUT');
    const before = this.state.pictures.length;
    this.state.pictures = this.state.pictures.filter((p) => p.slot !== slot);
    if (this.state.pictures.length === before) return false;
    this.state.revision++;
    return true;
  }
  setPreset(
    actor: string,
    slot: number,
    presetId: string,
    at: number,
  ): { picture: Picture; changed: boolean } {
    this.advanceTo(at);
    this.requirePicker(actor);
    if (
      !Number.isInteger(slot) ||
      slot < 1 ||
      slot > 4 ||
      !this.state.catalogue.some((preset) => preset.id === presetId)
    )
      throw new RuleError('INVALID_INPUT');
    const previous = this.state.pictures.find(
      (picture) => picture.slot === slot,
    );
    const changed = previous?.presetId !== presetId;
    if (changed) {
      this.state.pictures = [
        ...this.state.pictures.filter((picture) => picture.slot !== slot),
        { slot, presetId },
      ].sort((a, b) => a.slot - b.slot);
      this.state.revision++;
    }
    return { picture: this.picture(slot), changed };
  }

  setUpload(actor: string, slot: number, asset: Preset, at: number): Picture {
    this.advanceTo(at);
    this.requirePicker(actor);
    if (
      !Number.isInteger(slot) ||
      slot < 1 ||
      slot > 4 ||
      asset.kind !== 'upload'
    )
      throw new RuleError('INVALID_INPUT');
    this.state.catalogue.push({ ...asset });
    const { picture } = this.setPreset(actor, slot, asset.id, at);
    this.state.catalogue = this.state.catalogue.filter(
      (p) => !p.kind || this.state.pictures.some((s) => s.presetId === p.id),
    );
    return picture;
  }

  confirm(actor: string, at: number): void {
    this.advanceTo(at);
    this.requirePicker(actor);
    if (this.state.pictures.length !== 4) throw new RuleError('INVALID_INPUT');
    this.enterHiding(at);
  }

  setConnected(playerId: string, connected: boolean, at: number): void {
    this.advanceTo(at);
    this.stopMovement(playerId);
    if (this.state.phase === 'abandoned') return;
    const player = this.member(playerId);
    if (player.connected === connected) return;
    player.connected = connected;
    if (!connected)
      this.state.readyIds = this.state.readyIds.filter((id) => id !== playerId);
    this.startSeekerGrace(at);
    this.state.revision++;
    if (
      this.state.phase === 'appointment_wait' &&
      connected &&
      player.role === 'seeker'
    )
      this.appointPicker(playerId, at);
    else if (
      this.state.phase === 'selection_wait' &&
      connected &&
      player.role === 'seeker'
    )
      this.enterHiding(at);
    else if (
      this.state.phase === 'selection' &&
      this.state.pickerId === playerId
    )
      this.state.pickerUntil = connected ? null : at + 30_000;
  }

  advanceTo(at: number): void {
    while (true) {
      const dueAt = this.nextDeadline();
      if (dueAt === null || dueAt > at) {
        this.advanceMovement(at);
        return;
      }
      this.advanceMovement(dueAt);
      if (
        this.state.phase === 'search' &&
        this.state.seekerUntil === dueAt &&
        dueAt < this.state.deadlineAt
      ) {
        this.finishHiders(dueAt);
        continue;
      }
      if (this.state.phase === 'search' && dueAt < this.state.deadlineAt) {
        this.completePoses(dueAt);
        this.completeSwitches(dueAt);
        if (this.cueDeadline() === dueAt) this.sampleSoundCues(dueAt);
      }
      if (dueAt < this.state.deadlineAt && this.state.pickerUntil === null)
        continue;
      if (this.state.pickerUntil !== null && this.state.pickerUntil <= dueAt) {
        const replacement = this.seekers()[0];
        if (!replacement) this.abandon(dueAt);
        else {
          this.state.pickerId = replacement.playerId;
          this.state.pickerUntil = null;
          this.state.revision++;
        }
        continue;
      }
      switch (this.state.phase) {
        case 'selection': {
          const seekers = this.seekers();
          if (this.state.pickerId === null) {
            if (!seekers.length) {
              this.state.phase = 'appointment_wait';
              this.state.deadlineAt = dueAt + 30_000;
              this.state.revision++;
            } else {
              const chosen =
                seekers.length === 1
                  ? seekers[0]
                  : seekers[
                      Math.floor(randomUnit(this.random) * seekers.length)
                    ];
              if (!chosen) throw new RuleError('INVALID_INPUT');
              this.appointPicker(chosen.playerId, dueAt);
            }
          } else {
            this.fillEmpty();
            this.state.locked = true;
            if (seekers.length) this.enterHiding(dueAt);
            else if (
              this.state.pickerUntil !== null &&
              this.state.pickerUntil > dueAt
            ) {
              this.state.phase = 'selection_wait';
              this.state.deadlineAt = this.state.pickerUntil;
              this.state.revision++;
            } else this.abandon(dueAt);
          }
          break;
        }
        case 'appointment_wait':
        case 'selection_wait':
          this.abandon(dueAt);
          break;
        case 'hiding':
          this.stopMovement();
          if (this.allSeekersReady()) this.enterSearch(dueAt);
          else {
            this.state.phase = 'loading';
            this.state.deadlineAt = dueAt + 10_000;
            this.state.revision++;
          }
          break;
        case 'loading':
          if (this.state.readyIds.length) this.enterSearch(dueAt);
          else this.abandon(dueAt);
          break;
        case 'search':
          for (const h of this.state.hiders) {
            h.pendingPose = null;
            h.pendingSwitch = null;
          }
          this.stopMovement();
          this.state.phase = 'settling';
          this.state.deadlineAt = dueAt + 150;
          this.state.revision++;
          break;
        case 'settling':
          this.finishHiders(this.state.deadlineAt);
          break;
        case 'reveal':
          this.state.phase = 'complete';
          this.state.revision++;
          break;
        case 'complete':
        case 'abandoned':
          return;
        default: {
          const exhaustive: never = this.state.phase;
          return exhaustive;
        }
      }
    }
  }

  nextDeadline(): number | null {
    if (this.state.phase === 'complete' || this.state.phase === 'abandoned')
      return null;
    // Closing at the next millisecond preserves every receipt through D + 150.
    if (this.state.phase === 'settling') return this.state.deadlineAt + 1;
    return this.state.pickerUntil === null
      ? Math.min(
          this.state.deadlineAt,
          this.state.phase === 'search'
            ? (this.state.seekerUntil ?? Infinity)
            : Infinity,
          this.movementDeadline(),
          this.cueDeadline(),
          ...this.state.hiders.flatMap((h) =>
            [h.pendingPose?.completesAt, h.pendingSwitch?.completesAt].filter(
              (at): at is number => at !== undefined,
            ),
          ),
        )
      : Math.min(this.state.deadlineAt, this.state.pickerUntil);
  }

  viewFor(playerId: string) {
    const member = this.member(playerId);
    const preview =
      ['hiding', 'loading', 'search', 'settling', 'reveal'].includes(
        this.state.phase,
      ) ||
      (playerId === this.state.pickerId && this.state.phase === 'selection');
    return {
      phase: this.state.phase,
      uvMapVersion: this.state.uvMapVersion,
      searchStartedAt: this.state.searchStartedAt,
      readyIds: [...this.state.readyIds],
      winner: this.state.winner,
      caughtIds:
        member.role === 'hider' ||
        ['reveal', 'complete'].includes(this.state.phase) ||
        (['search', 'settling'].includes(this.state.phase) &&
          this.state.readyIds.includes(playerId))
          ? [...this.state.caughtIds]
          : [],
      self: {
        nextSeq:
          this.state.motion?.inputs.find((s) => s.playerId === playerId)
            ?.nextSeq ?? (member.role === 'hider' ? 1 : null),
        viewedSlot:
          member.role === 'seeker' ? this.seeker(playerId).viewedSlot : null,
        cooldownUntil:
          member.role === 'seeker' ? this.seeker(playerId).cooldownUntil : null,
      },
      hiders:
        this.state.phase !== 'complete' &&
        (member.role === 'hider' ||
          this.state.phase === 'reveal' ||
          (['search', 'settling'].includes(this.state.phase) &&
            this.state.readyIds.includes(playerId)))
          ? this.state.hiders
              .filter((h) => !this.state.caughtIds.includes(h.playerId))
              .map((hider) => ({
                ...hider,
                pendingSwitch: hider.pendingSwitch
                  ? {
                      toSlot: hider.pendingSwitch.toSlot,
                      completesAt: hider.pendingSwitch.completesAt,
                    }
                  : null,
                pendingPose: hider.pendingPose
                  ? { ...hider.pendingPose }
                  : null,
                strokes: hider.strokes.map((s) => ({
                  ...s,
                  points: s.points.map((p) => [...p] as [number, number]),
                })),
              }))
          : [],
      assignments: this.state.players.map(({ playerId: id, role }) => ({
        playerId: id,
        role,
      })),
      pickerId: this.state.pickerId,
      deadlineAt:
        this.state.phase === 'complete' ? null : this.state.deadlineAt,
      pictures: preview
        ? this.state.pictures.map(({ slot }) => this.picture(slot))
        : [],
      filledSlots: this.state.pictures.map(({ slot }) => slot),
      graceUntil:
        this.state.phase === 'search'
          ? (this.state.seekerUntil ?? null)
          : this.state.pickerUntil,
    };
  }

  checkpoint(): MatchCheckpoint {
    return {
      ...this.state,
      motion: this.state.motion
        ? (JSON.parse(JSON.stringify(this.state.motion)) as Motion)
        : undefined,
      caughtIds: [...this.state.caughtIds],
      seekerStates: this.state.seekerStates.map((s) => ({ ...s })),
      hiders: this.state.hiders.map((hider) => ({
        ...hider,
        pendingPose: hider.pendingPose ? { ...hider.pendingPose } : null,
        strokes: hider.strokes.map((s) => ({
          ...s,
          points: s.points.map((p) => [...p] as [number, number]),
        })),
      })),
      readyIds: [...this.state.readyIds],
      players: this.state.players.map((player) => ({ ...player })),
      pictures: this.state.pictures.map((picture) => ({ ...picture })),
      catalogue: this.state.catalogue.map((preset) => ({ ...preset })),
    };
  }
  recordHistory(): Assignment[] {
    if (this.state.winner === null || this.state.historyRecorded) return [];
    this.state.historyRecorded = true;
    this.state.revision++;
    return this.state.players.map(({ playerId, role }) => ({ playerId, role }));
  }
  private seeker(playerId: string) {
    const seeker = this.state.seekerStates.find((s) => s.playerId === playerId);
    if (!seeker) throw new RuleError('FORBIDDEN');
    return seeker;
  }
  viewPicture(actor: string, slot: number, at: number): void {
    this.advanceTo(at);
    if (this.state.phase !== 'search') throw new RuleError('WRONG_PHASE');
    this.requireReadySeeker(actor);
    if (!integer(slot) || slot < 1 || slot > 4)
      throw new RuleError('INVALID_INPUT');
    const seeker = this.seeker(actor);
    if (seeker.viewedSlot !== slot) {
      seeker.viewedSlot = slot;
      this.state.revision++;
    }
  }
  private requireReadySeeker(actor: string): void {
    const member = this.member(actor);
    if (
      member.role !== 'seeker' ||
      !member.connected ||
      !this.state.readyIds.includes(actor)
    )
      throw new RuleError('FORBIDDEN');
  }
  guess(
    actor: string,
    guess: Guess,
    timing: GuessTiming,
    receiptAt: number,
  ): GuessResult {
    this.advanceTo(receiptAt);
    if (
      !Number.isFinite(timing.tapAt) ||
      !Number.isFinite(timing.sceneAt) ||
      timing.tapAt < 0
    )
      throw new RuleError('INVALID_INPUT');
    const endAt =
      Number(this.state.searchStartedAt) + this.state.timers.searchMs;
    this.requireReadySeeker(actor);
    if (
      this.state.searchStartedAt !== null &&
      (receiptAt > endAt + 150 ||
        timing.tapAt >= endAt ||
        timing.sceneAt < receiptAt - 150 ||
        timing.sceneAt > receiptAt ||
        timing.sceneAt < this.state.searchStartedAt ||
        timing.sceneAt < (this.state.historyFromAt ?? 0) ||
        timing.tapAt > receiptAt)
    )
      throw new RuleError('TOO_LATE');
    if (!['search', 'settling'].includes(this.state.phase))
      throw new RuleError('WRONG_PHASE');
    const seeker = this.seeker(actor);
    if (
      !Number.isInteger(guess.slot) ||
      guess.slot !== seeker.viewedSlot ||
      !Number.isFinite(guess.x) ||
      !Number.isFinite(guess.y) ||
      guess.x < 0 ||
      guess.x > 1 ||
      guess.y < 0 ||
      guess.y > 1 ||
      (guess.touch &&
        (!Number.isFinite(guess.touch.displayShortCssPx) ||
          guess.touch.displayShortCssPx <= 0))
    )
      throw new RuleError('INVALID_INPUT');
    if (seeker.cooldownUntil !== null && receiptAt < seeker.cooldownUntil)
      throw new RuleError('COOLDOWN');
    const picture = this.picture(guess.slot);
    const hit = findHit(
      sampleMotion(this.state.motion, this.state.hiders, timing.sceneAt).filter(
        (h) => !this.state.caughtIds.includes(h.playerId),
      ),
      guess,
      picture.width,
      picture.height,
    );
    if (!hit) {
      seeker.cooldownUntil = receiptAt + 1000;
      this.state.revision++;
      return {
        outcome: 'miss',
        caughtId: null,
        cooldownUntil: seeker.cooldownUntil,
      };
    }
    this.state.caughtIds.push(hit.playerId);
    const caught = this.state.hiders.find((h) => h.playerId === hit.playerId)!;
    caught.pendingPose = null;
    caught.pendingSwitch = null;
    // A rewound source find cancels an escape even after its arrival was committed.
    if (caught.slot !== hit.slot) {
      caught.slot = hit.slot;
      caught.x = hit.x;
      caught.y = hit.y;
      caught.pose = hit.pose;
      caught.facing = hit.facing;
      caught.spinAngle = hit.spinAngle;
    }
    this.stopMovement(hit.playerId);
    this.state.revision++;
    if (this.state.caughtIds.length === this.state.hiders.length) {
      this.state.phase = 'complete';
      this.state.winner = 'seekers';
      this.state.endedAt = receiptAt;
      this.state.deadlineAt = receiptAt;
    }
    return { outcome: 'find', caughtId: hit.playerId, cooldownUntil: null };
  }
  private movementDeadline(): number {
    const motion = this.state.motion;
    return motion &&
      ['hiding', 'search'].includes(this.state.phase) &&
      motion.inputs.some(
        (s) =>
          s.input &&
          (s.input.dragTarget ||
            (s.input.turn && s.input.turnDegrees !== 0) ||
            s.input.move.some((v) => v !== 0)),
      )
      ? motion.at + 50
      : Infinity;
  }
  private advanceMovement(at: number): void {
    const motion = this.state.motion;
    if (!motion || at <= motion.at) return;
    if (
      stepMotion(
        motion,
        this.state.hiders,
        this.state.caughtIds,
        this.state.pictures.map((p) => this.picture(p.slot)),
        this.state.phase,
        at,
      )
    )
      this.state.revision++;
  }
  stopMovement(playerId?: string): void {
    for (const s of this.state.motion?.inputs ?? [])
      if (!playerId || s.playerId === playerId) s.input = null;
  }
  switchPicture(actor: string, slot: number, at: number): void {
    this.advanceTo(at);
    if (!['hiding', 'search'].includes(this.state.phase))
      throw new RuleError('WRONG_PHASE');
    const member = this.member(actor);
    if (
      !member.connected ||
      member.role !== 'hider' ||
      this.state.caughtIds.includes(actor)
    )
      throw new RuleError('FORBIDDEN');
    const h = this.state.hiders.find((h) => h.playerId === actor)!;
    if (h.pendingPose || h.pendingSwitch)
      throw new RuleError('TRANSITION_PENDING');
    if (!Number.isInteger(slot) || slot < 1 || slot > 4 || slot === h.slot)
      throw new RuleError('INVALID_INPUT');
    this.stopMovement(actor);
    if (this.state.phase === 'hiding') this.arrive(h, slot, at);
    else
      h.pendingSwitch = {
        toSlot: slot,
        completesAt: at + 2000,
        order:
          Math.max(
            0,
            ...this.state.hiders.map((h) => h.pendingSwitch?.order ?? 0),
          ) + 1,
      };
    this.state.revision++;
  }
  private arrive(h: Hider, slot: number, at: number): void {
    const picture = this.picture(slot),
      bounds = rotatedBounds(
        h.pose,
        h.facing,
        picture.width,
        picture.height,
        h.spinAngle,
      );
    const hip = nearestOpenHip(
      h,
      bounds,
      this.state.hiders.filter(
        (other) =>
          other.playerId !== h.playerId &&
          other.slot === slot &&
          !this.state.caughtIds.includes(other.playerId),
      ),
      picture.width,
      picture.height,
      () => randomUnit(this.random),
    );
    this.state.motion ??= createMotion(at, this.state.hiders);
    recordMotion(this.state.motion, this.state.hiders, at);
    const last = h.strokes.at(-1);
    if (last && !last.end)
      h.strokes.push({ ...last, begin: false, end: true, points: [] });
    h.slot = slot;
    h.x = hip.x;
    h.y = hip.y;
    h.pendingSwitch = null;
    h.switchRevision = (h.switchRevision ?? 0) + 1;
    h.z = Math.max(...this.state.hiders.map((h) => h.z)) + 1;
    this.stopMovement(h.playerId);
    recordMotion(this.state.motion, this.state.hiders, at);
  }
  private completeSwitches(at: number): void {
    const ordered = this.state.hiders
      .filter((h) => h.pendingSwitch)
      .sort(
        (a, b) => (a.pendingSwitch?.order ?? 0) - (b.pendingSwitch?.order ?? 0),
      );
    for (const h of ordered)
      if (
        h.pendingSwitch &&
        h.pendingSwitch.completesAt <= at &&
        !this.state.caughtIds.includes(h.playerId)
      ) {
        this.arrive(h, h.pendingSwitch.toSlot, at);
        this.state.revision++;
      }
  }
  flip(actor: string, at: number): void {
    this.advanceTo(at);
    if (!['hiding', 'search'].includes(this.state.phase))
      throw new RuleError('WRONG_PHASE');
    const member = this.member(actor);
    if (
      !member.connected ||
      member.role !== 'hider' ||
      this.state.caughtIds.includes(actor)
    )
      throw new RuleError('FORBIDDEN');
    const h = this.state.hiders.find((h) => h.playerId === actor)!;
    if (h.pendingPose || h.pendingSwitch)
      throw new RuleError('TRANSITION_PENDING');
    if (this.state.phase === 'search' && at < (h.flipUntil ?? 0))
      throw new RuleError('COOLDOWN');
    const facing = h.facing === 'left' ? 'right' : 'left';
    const p = this.picture(h.slot),
      bounds = rotatedBounds(h.pose, facing, p.width, p.height, h.spinAngle);
    if (
      h.x < bounds.minX ||
      h.x > bounds.maxX ||
      h.y < bounds.minY ||
      h.y > bounds.maxY
    )
      throw new RuleError('OUT_OF_BOUNDS');
    this.state.motion ??= createMotion(at, this.state.hiders);
    recordMotion(this.state.motion, this.state.hiders, at);
    h.facing = facing;
    h.flipUntil = this.state.phase === 'search' ? at + 500 : null;
    h.z = Math.max(...this.state.hiders.map((h) => h.z)) + 1;
    recordMotion(this.state.motion, this.state.hiders, at);
    this.state.revision++;
  }
  changePose(
    actor: string,
    pose: Pose,
    expectedPoseRevision: number,
    at: number,
  ): void {
    this.advanceTo(at);
    if (!['hiding', 'search'].includes(this.state.phase))
      throw new RuleError('WRONG_PHASE');
    const member = this.member(actor);
    if (
      !member.connected ||
      member.role !== 'hider' ||
      this.state.caughtIds.includes(actor)
    )
      throw new RuleError('FORBIDDEN');
    const h = this.state.hiders.find((h) => h.playerId === actor)!;
    if (h.pendingPose || h.pendingSwitch)
      throw new RuleError('TRANSITION_PENDING');
    if (!Number.isSafeInteger(expectedPoseRevision) || expectedPoseRevision < 0)
      throw new RuleError('INVALID_INPUT');
    if ((h.poseRevision ?? 0) !== expectedPoseRevision)
      throw new RuleError('STALE_POSE');
    if (pose === h.pose) throw new RuleError('INVALID_INPUT');
    const picture = this.picture(h.slot);
    requirePoseFits(h, pose, picture.width, picture.height);
    this.stopMovement(actor);
    if (this.state.phase === 'hiding') {
      if (this.state.motion)
        recordMotion(this.state.motion, this.state.hiders, at);
      applyPose(h, pose, Math.max(...this.state.hiders.map((h) => h.z)) + 1);
    } else h.pendingPose = { toPose: pose, completesAt: at + 2000 };
    if (this.state.motion)
      recordMotion(this.state.motion, this.state.hiders, at);
    this.state.revision++;
  }
  private completePoses(at: number): void {
    for (const h of this.state.hiders)
      if (
        h.pendingPose &&
        h.pendingPose.completesAt <= at &&
        !this.state.caughtIds.includes(h.playerId)
      ) {
        if (this.state.motion)
          recordMotion(this.state.motion, this.state.hiders, at);
        applyPose(
          h,
          h.pendingPose.toPose,
          Math.max(...this.state.hiders.map((h) => h.z)) + 1,
        );
        this.stopMovement(h.playerId);
        if (this.state.motion)
          recordMotion(this.state.motion, this.state.hiders, at);
        this.state.revision++;
      }
  }
  updateHider(actor: string, input: HiderInput, at: number): boolean {
    this.advanceTo(at);
    if (!['hiding', 'search'].includes(this.state.phase))
      throw new RuleError('WRONG_PHASE');
    if (
      !this.member(actor).connected ||
      this.member(actor).role !== 'hider' ||
      this.state.caughtIds.includes(actor)
    )
      throw new RuleError('FORBIDDEN');
    this.state.motion ??= createMotion(at, this.state.hiders);
    const hider = this.state.hiders.find((h) => h.playerId === actor)!;
    const stream = this.state.motion.inputs.find((s) => s.playerId === actor)!;
    if (
      input.seq === stream.nextSeq &&
      (input.poseRevision ?? 0) !== (hider.poseRevision ?? 0)
    )
      throw new RuleError('STALE_POSE');
    if (
      input.seq === stream.nextSeq &&
      (input.switchRevision ?? 0) !== (hider.switchRevision ?? 0)
    )
      throw new RuleError('STALE_SWITCH');
    const strokes =
      input.seq === stream.nextSeq
        ? appendPaint(hider.strokes, input.strokes, hider.pose)
        : hider.strokes;
    const changed = acceptInput(this.state.motion, actor, input, at);
    if (changed) {
      hider.strokes = strokes;
      if (hider.pendingPose || hider.pendingSwitch) stream.input = null;
      recordMotion(this.state.motion, this.state.hiders, at);
      this.state.revision++;
    }
    return changed;
  }
  private member(playerId: string) {
    const player = this.state.players.find(
      (member) => member.playerId === playerId,
    );
    if (!player) throw new RuleError('UNAUTHORIZED');
    return player;
  }
  private seekers() {
    return this.state.players.filter(
      (player) => player.role === 'seeker' && player.connected,
    );
  }
  private requirePicker(actor: string): void {
    if (this.state.phase !== 'selection' || this.state.locked)
      throw new RuleError('WRONG_PHASE');
    if (actor !== this.state.pickerId || !this.member(actor).connected)
      throw new RuleError('FORBIDDEN');
  }
  private appointPicker(playerId: string, at: number): void {
    this.state.phase = 'selection';
    this.state.pickerId = playerId;
    this.state.deadlineAt = at + 120_000;
    this.state.pickerUntil = null;
    this.state.revision++;
  }
  private enterHiding(at: number): void {
    this.state.hiders = placeHiders(
      this.state.players
        .filter((p) => p.role === 'hider')
        .map((p) => p.playerId),
      this.state.pictures.map(({ slot }) => this.picture(slot)),
      this.random,
    );
    this.state.motion = createMotion(at, this.state.hiders);
    recordMotion(this.state.motion, this.state.hiders, at);
    this.state.phase = 'hiding';
    this.state.locked = true;
    this.state.deadlineAt = at + this.state.timers.hidingMs;
    this.state.pickerUntil = null;
    this.state.revision++;
  }
  resetReadiness(playerId: string, at: number): boolean {
    this.advanceTo(at);
    if (!this.state.readyIds.includes(playerId)) return false;
    this.state.readyIds = this.state.readyIds.filter((id) => id !== playerId);
    this.startSeekerGrace(at);
    this.state.revision++;
    return true;
  }
  ready(playerId: string, at: number): boolean {
    this.advanceTo(at);
    if (this.state.phase === 'abandoned') throw new RuleError('STALE_MATCH');
    if (
      !['hiding', 'loading', 'search'].includes(this.state.phase) ||
      (this.state.phase === 'search' && at >= this.state.deadlineAt)
    )
      throw new RuleError('WRONG_PHASE');
    const player = this.member(playerId);
    if (player.role !== 'seeker' || !player.connected)
      throw new RuleError('FORBIDDEN');
    if (this.state.readyIds.includes(playerId)) return false;
    this.state.readyIds.push(playerId);
    if (this.state.phase === 'search') this.state.seekerUntil = null;
    this.state.revision++;
    if (this.state.phase === 'loading' && this.allSeekersReady())
      this.enterSearch(at);
    return true;
  }
  private allSeekersReady(): boolean {
    return this.state.players
      .filter((p) => p.role === 'seeker')
      .every((p) => p.connected && this.state.readyIds.includes(p.playerId));
  }
  private enterSearch(at: number): void {
    this.state.phase = 'search';
    this.state.searchStartedAt = at;
    this.state.deadlineAt = at + this.state.timers.searchMs;
    this.state.seekerUntil = null;
    this.state.revision++;
  }
  private startSeekerGrace(at: number): void {
    if (
      this.state.phase === 'search' &&
      !this.state.readyIds.length &&
      this.state.seekerUntil == null
    )
      this.state.seekerUntil = Math.min(
        this.state.deadlineAt,
        Math.max(this.state.searchStartedAt!, at) + 30_000,
      );
  }
  private finishHiders(at: number): void {
    this.stopMovement();
    for (const h of this.state.hiders) {
      h.pendingPose = null;
      h.pendingSwitch = null;
    }
    this.state.phase = 'reveal';
    this.state.winner = 'hiders';
    this.state.endedAt = at;
    this.state.deadlineAt = at + 10_000;
    this.state.revision++;
  }
  private abandon(at: number): void {
    this.state.phase = 'abandoned';
    this.state.deadlineAt = at;
    this.state.pickerUntil = null;
    this.state.revision++;
  }
  private picture(slot: number): Picture {
    const picture = this.state.pictures.find((entry) => entry.slot === slot);
    const preset = this.state.catalogue.find(
      (entry) => entry.id === picture?.presetId,
    );
    if (!preset) throw new RuleError('INVALID_INPUT');
    return {
      slot,
      kind: preset.kind ?? 'preset',
      url: preset.url,
      width: preset.width,
      height: preset.height,
    };
  }
  private fillEmpty(): void {
    const pool = this.state.catalogue.filter(
      (preset) =>
        !preset.kind &&
        !this.state.pictures.some((picture) => picture.presetId === preset.id),
    );
    for (let slot = 1; slot <= 4; slot++)
      if (!this.state.pictures.some((picture) => picture.slot === slot)) {
        const preset = pool.splice(
          Math.floor(randomUnit(this.random) * pool.length),
          1,
        )[0];
        if (!preset) throw new RuleError('INVALID_INPUT');
        this.state.pictures.push({ slot, presetId: preset.id });
      }
    this.state.pictures.sort((a, b) => a.slot - b.slot);
  }
}

function parseHiders(input: unknown): Hider[] {
  if (!Array.isArray(input)) throw new Error('Invalid Hiders');
  return input.map((h: unknown) => {
    if (
      !record(h) ||
      typeof h.playerId !== 'string' ||
      !integer(h.slot) ||
      h.slot < 1 ||
      h.slot > 4 ||
      typeof h.x !== 'number' ||
      !Number.isFinite(h.x) ||
      h.x < 0 ||
      h.x > 1 ||
      typeof h.y !== 'number' ||
      !Number.isFinite(h.y) ||
      h.y < 0 ||
      h.y > 1 ||
      !integer(h.z) ||
      !POSES.includes(h.pose as Hider['pose']) ||
      (h.facing !== 'left' && h.facing !== 'right') ||
      typeof h.spinAngle !== 'number' ||
      !Number.isFinite(h.spinAngle) ||
      h.spinAngle < 0 ||
      h.spinAngle >= 360 ||
      !(
        h.flipUntil === undefined ||
        h.flipUntil === null ||
        integer(h.flipUntil)
      ) ||
      !Array.isArray(h.strokes) ||
      (h.poseRevision !== undefined && !integer(h.poseRevision)) ||
      (h.switchRevision !== undefined && !integer(h.switchRevision))
    )
      throw new Error('Invalid Hider checkpoint');
    return {
      playerId: h.playerId,
      slot: h.slot,
      x: h.x,
      y: h.y,
      z: h.z,
      pose: h.pose as Hider['pose'],
      facing: h.facing,
      spinAngle: h.spinAngle,
      flipUntil: h.flipUntil ?? null,
      strokes: restorePaint(h.strokes),
      poseRevision: Number(h.poseRevision ?? 0),
      pendingPose: restorePendingPose(h.pendingPose),
      pendingSwitch: restorePendingSwitch(h.pendingSwitch),
      switchRevision: Number(h.switchRevision ?? 0),
    };
  });
}
