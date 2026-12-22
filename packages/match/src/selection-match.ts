import {
  POSES,
  POSE_MAP_VERSION,
  spawnBounds,
  hipsSeparated,
} from '@brush-and-seek/geometry';
import { placeHiders } from './hiding-placement';
import type { Hider } from './hiding-placement';
import { drawRoles, randomUnit } from './role-draw';
import type { Assignment, RolePlayer } from './role-draw';
import { RuleError } from './rule-error';

export type Preset = {
  id: string;
  name: string;
  url: string;
  width: number;
  height: number;
};
export type Picture = {
  slot: number;
  kind: 'preset';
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
export type MatchCheckpoint = {
  version: 3;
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
        version: 3,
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
      (input.version !== 1 && input.version !== 2 && input.version !== 3) ||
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
        !preset.url.startsWith('/presets/') ||
        !integer(preset.width) ||
        preset.width === 0 ||
        !integer(preset.height) ||
        preset.height === 0
      )
        throw new Error('Invalid preset checkpoint');
      return {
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
          input.deadlineAt !== searchStartedAt + 120_000)) ||
      hiders.some(
        (h) =>
          !players.some((p) => p.playerId === h.playerId && p.role === 'hider'),
      )
    )
      throw new Error('Invalid Hiding checkpoint');
    const winner = input.winner ?? null;
    const endedAt = input.endedAt ?? null;
    const historyRecorded = input.historyRecorded ?? false;
    const finished = phase === 'reveal' || phase === 'complete';
    if (
      (input.version === 3 &&
        (input.winner === undefined ||
          input.endedAt === undefined ||
          input.historyRecorded === undefined)) ||
      (input.version !== 3 &&
        ['settling', 'reveal', 'complete'].includes(phase)) ||
      (winner !== null && winner !== 'hiders' && winner !== 'seekers') ||
      !(endedAt === null || integer(endedAt)) ||
      typeof historyRecorded !== 'boolean' ||
      (finished
        ? winner !== 'hiders' || endedAt === null
        : winner !== null || endedAt !== null || historyRecorded) ||
      (['settling', 'reveal', 'complete'].includes(phase) &&
        searchStartedAt === null) ||
      (phase === 'settling' &&
        input.deadlineAt !== Number(searchStartedAt) + 120_150) ||
      (finished &&
        (endedAt !== Number(searchStartedAt) + 120_150 ||
          input.deadlineAt !== endedAt + 10_000))
    )
      throw new Error('Invalid outcome checkpoint');
    for (const hider of hiders) {
      const selected = pictures.find((p) => p.slot === hider.slot);
      const picture = catalogue.find((p) => p.id === selected?.presetId);
      if (!picture) throw new Error('Invalid Hider picture');
      const bounds = spawnBounds(
        hider.pose,
        hider.facing,
        picture.width,
        picture.height,
      );
      if (
        hider.x < bounds.minX ||
        hider.x > bounds.maxX ||
        hider.y < bounds.minY ||
        hider.y > bounds.maxY ||
        hiders.some(
          (other) =>
            other.playerId !== hider.playerId &&
            other.slot === hider.slot &&
            !hipsSeparated(hider, other, picture.width, picture.height),
        )
      )
        throw new Error('Invalid Hider placement');
    }
    return new Match(
      {
        version: 3,
        winner,
        endedAt,
        historyRecorded,
        hiders,
        readyIds: [...readyIds] as string[],
        searchStartedAt,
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

  confirm(actor: string, at: number): void {
    this.advanceTo(at);
    this.requirePicker(actor);
    if (this.state.pictures.length !== 4) throw new RuleError('INVALID_INPUT');
    this.enterHiding(at);
  }

  setConnected(playerId: string, connected: boolean, at: number): void {
    this.advanceTo(at);
    if (this.state.phase === 'abandoned') return;
    const player = this.member(playerId);
    if (player.connected === connected) return;
    player.connected = connected;
    if (!connected)
      this.state.readyIds = this.state.readyIds.filter((id) => id !== playerId);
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
      if (dueAt === null || dueAt > at) return;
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
          this.state.phase = 'settling';
          this.state.deadlineAt = dueAt + 150;
          this.state.revision++;
          break;
        case 'settling':
          this.state.phase = 'reveal';
          this.state.winner = 'hiders';
          this.state.endedAt = dueAt;
          this.state.deadlineAt = dueAt + 10_000;
          this.state.revision++;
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
    return this.state.pickerUntil === null
      ? this.state.deadlineAt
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
      hiders:
        this.state.phase !== 'complete' &&
        (member.role === 'hider' ||
          this.state.phase === 'reveal' ||
          (['search', 'settling'].includes(this.state.phase) &&
            this.state.readyIds.includes(playerId)))
          ? this.state.hiders.map((hider) => ({
              ...hider,
              strokes: [] as never[],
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
      graceUntil: this.state.pickerUntil,
    };
  }

  checkpoint(): MatchCheckpoint {
    return {
      ...this.state,
      hiders: this.state.hiders.map((hider) => ({ ...hider, strokes: [] })),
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
    this.state.phase = 'hiding';
    this.state.locked = true;
    this.state.deadlineAt = at + 90_000;
    this.state.pickerUntil = null;
    this.state.revision++;
  }
  resetReadiness(playerId: string, at: number): boolean {
    this.advanceTo(at);
    if (!this.state.readyIds.includes(playerId)) return false;
    this.state.readyIds = this.state.readyIds.filter((id) => id !== playerId);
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
    this.state.deadlineAt = at + 120_000;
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
      kind: 'preset',
      url: preset.url,
      width: preset.width,
      height: preset.height,
    };
  }
  private fillEmpty(): void {
    const pool = this.state.catalogue.filter(
      (preset) =>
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
      h.spinAngle !== 0 ||
      !Array.isArray(h.strokes) ||
      h.strokes.length !== 0 ||
      h.pendingSwitch !== null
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
      spinAngle: 0,
      strokes: [],
      pendingSwitch: null,
    };
  });
}
