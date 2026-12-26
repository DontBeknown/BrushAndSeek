import type { Pose } from '@brush-and-seek/geometry';
import { Match, roundTimers, type RoundTimers } from './selection-match';
import type { MatchCheckpoint, Preset, MatchPhase } from './selection-match';
import { RuleError as LobbyError } from './rule-error';
import type { Guess, GuessTiming } from './guesses';
import type { HiderInput } from './movement';
export { RuleError as LobbyError } from './rule-error';
export type LobbySeat = { playerId: string; displayName: string };
type RetainedSeat = LobbySeat & {
  joinOrder: number;
  connected: boolean;
  seatUntil: number | null;
  completedMatches?: number;
  matchesAsSeeker?: number;
};
export type LobbyCheckpoint = {
  version: 2 | 3;
  roomId: string;
  hostPlayerId: string | null;
  revision: number;
  players: RetainedSeat[];
  nextJoinOrder: number;
  hostUntil: number | null;
  emptyUntil: number | null;
  closed: boolean;
  timers?: RoundTimers;
  seekerSlots?: number;
  hiderSlots?: number;
  match?: MatchCheckpoint | null;
};
const SEAT_GRACE_MS = 30_000;
const EMPTY_GRACE_MS = 300_000;

export class Lobby {
  private readonly state: LobbyCheckpoint;
  private currentMatch: Match | null;
  constructor(
    roomId: string,
    checkpoint?: LobbyCheckpoint,
    private readonly random: () => number = () => {
      throw new Error('Supply server randomness before starting a Match');
    },
    private readonly presets: readonly Preset[] = [],
  ) {
    this.state = checkpoint
      ? {
          ...checkpoint,
          version: 3,
          seekerSlots: checkpoint.seekerSlots ?? 1,
          hiderSlots: checkpoint.hiderSlots ?? 1,
          players: checkpoint.players.map((seat) => ({ ...seat })),
        }
      : {
          version: 3,
          roomId,
          hostPlayerId: null,
          revision: 0,
          players: [],
          nextJoinOrder: 1,
          hostUntil: null,
          emptyUntil: null,
          closed: false,
          seekerSlots: 1,
          hiderSlots: 1,
        };
    this.currentMatch = checkpoint?.match
      ? Match.restore(checkpoint.match, random)
      : null;
    if (this.currentMatch?.phase === 'abandoned') {
      const abandonedAt = this.currentMatch.checkpoint().deadlineAt;
      this.currentMatch = null;
      for (const player of this.state.players)
        player.seatUntil = player.connected
          ? null
          : abandonedAt + SEAT_GRACE_MS;
      this.retainEmpty(abandonedAt);
      this.state.revision++;
    }
  }

  static restore(
    input: unknown,
    random?: () => number,
    presets: readonly Preset[] = [],
  ): Lobby {
    const record = (value: unknown): value is Record<string, unknown> =>
      typeof value === 'object' && value !== null;
    const integer = (value: unknown): value is number =>
      typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
    const deadline = (value: unknown): value is number | null =>
      value === null || integer(value);
    if (
      !record(input) ||
      (input.version !== 2 && input.version !== 3) ||
      typeof input.roomId !== 'string' ||
      !(
        input.hostPlayerId === null || typeof input.hostPlayerId === 'string'
      ) ||
      !integer(input.revision) ||
      !integer(input.nextJoinOrder) ||
      !deadline(input.hostUntil) ||
      !deadline(input.emptyUntil) ||
      typeof input.closed !== 'boolean' ||
      !Array.isArray(input.players) ||
      input.players.length > 6
    )
      throw new Error('Invalid Lobby checkpoint');
    const players = input.players.map((value: unknown) => {
      if (
        !record(value) ||
        typeof value.playerId !== 'string' ||
        typeof value.displayName !== 'string' ||
        !integer(value.joinOrder) ||
        typeof value.connected !== 'boolean' ||
        !deadline(value.seatUntil) ||
        (value.completedMatches !== undefined &&
          !integer(value.completedMatches)) ||
        (value.matchesAsSeeker !== undefined && !integer(value.matchesAsSeeker))
      )
        throw new Error('Invalid Lobby seat checkpoint');
      return {
        playerId: value.playerId,
        displayName: value.displayName,
        joinOrder: value.joinOrder,
        connected: value.connected,
        seatUntil: value.seatUntil,
        completedMatches: integer(value.completedMatches)
          ? value.completedMatches
          : 0,
        matchesAsSeeker: integer(value.matchesAsSeeker)
          ? value.matchesAsSeeker
          : 0,
      };
    });
    const timers = roundTimers(input.timers);
    const seekerSlots = input.seekerSlots ?? 1;
    const hiderSlots = input.hiderSlots ?? 1;
    if (
      !integer(seekerSlots) ||
      seekerSlots < 1 ||
      seekerSlots > 2 ||
      !integer(hiderSlots) ||
      hiderSlots < 1 ||
      hiderSlots > 4 ||
      players.some((player) => player.matchesAsSeeker > player.completedMatches)
    )
      throw new Error('Invalid Lobby configuration checkpoint');
    const match =
      input.match === undefined || input.match === null
        ? null
        : Match.restore(
            input.match,
            random ??
              (() => {
                throw new Error('Supply server randomness');
              }),
          ).checkpoint();
    if (
      new Set(players.map((p) => p.playerId)).size !== players.length ||
      new Set(players.map((p) => p.joinOrder)).size !== players.length ||
      players.some((p) => p.joinOrder >= Number(input.nextJoinOrder)) ||
      (input.hostPlayerId !== null &&
        !players.some((p) => p.playerId === input.hostPlayerId)) ||
      (match &&
        (match.timers.hidingMs !== timers.hidingMs ||
          match.timers.searchMs !== timers.searchMs ||
          match.players.length !== players.length ||
          new Set(match.players.map((p) => p.playerId)).size !==
            players.length ||
          match.players.some(
            (p) =>
              !players.some(
                (s) => s.playerId === p.playerId && s.connected === p.connected,
              ),
          )))
    )
      throw new Error('Inconsistent room checkpoint');
    return new Lobby(
      input.roomId,
      {
        version: 3,
        roomId: input.roomId,
        hostPlayerId: input.hostPlayerId,
        revision: input.revision,
        nextJoinOrder: input.nextJoinOrder,
        hostUntil: input.hostUntil,
        emptyUntil: input.emptyUntil,
        closed: input.closed,
        players,
        timers,
        seekerSlots,
        hiderSlots,
        match,
      },
      random,
      presets,
    );
  }

  join(seat: LobbySeat, at: number): void {
    this.advanceTo(at);
    this.requireOpen();
    if (this.currentMatch) throw new LobbyError('WRONG_PHASE');
    if (this.state.emptyUntil !== null)
      throw new LobbyError('LOBBY_RECOVERING');
    if (this.state.players.some((player) => player.playerId === seat.playerId))
      throw new LobbyError('INVALID_INPUT');
    if (this.state.players.length >= 6) throw new LobbyError('ROOM_FULL');
    this.state.players.push({
      ...seat,
      joinOrder: this.state.nextJoinOrder++,
      connected: false,
      seatUntil: this.connected().length ? at + SEAT_GRACE_MS : null,
    });
    this.state.hostPlayerId ??= seat.playerId;
    this.state.revision++;
  }
  recover(at: number): void {
    this.currentMatch?.stopMovement();
    this.advanceTo(at);
    if (this.currentMatch) {
      this.currentMatch.recover(at);
      this.state.revision++;
    }
  }

  connect(playerId: string, at: number): void {
    this.advanceTo(at);
    this.currentMatch?.stopMovement(playerId);
    this.requireOpen();
    const seat = this.requireSeat(playerId);
    const readinessChanged =
      this.currentMatch?.resetReadiness(playerId, at) ?? false;
    if (seat.connected) {
      if (readinessChanged) this.state.revision++;
      return;
    }
    if (this.state.emptyUntil !== null) {
      this.state.emptyUntil = null;
      for (const player of this.state.players)
        if (!player.connected) player.seatUntil = at + SEAT_GRACE_MS;
    }
    seat.connected = true;
    seat.seatUntil = null;
    if (this.state.hostPlayerId === null) this.state.hostPlayerId = playerId;
    if (this.state.hostPlayerId === playerId) this.state.hostUntil = null;
    this.currentMatch?.setConnected(playerId, true, at);
    this.state.revision++;
  }

  disconnect(playerId: string, at: number): void {
    this.advanceTo(at);
    const seat = this.state.players.find(
      (player) => player.playerId === playerId,
    );
    if (!seat?.connected || this.state.closed) return;
    seat.connected = false;
    seat.seatUntil = this.currentMatch ? null : at + SEAT_GRACE_MS;
    if (this.state.hostPlayerId === playerId)
      this.state.hostUntil = at + SEAT_GRACE_MS;
    this.currentMatch?.setConnected(playerId, false, at);
    this.retainEmpty(at);
    this.state.revision++;
  }

  expireSession(playerId: string, at: number): void {
    this.disconnect(playerId, at);
    if (this.currentMatch) return;
    const seat = this.state.players.find(
      (player) => player.playerId === playerId,
    );
    if (!seat || this.state.closed) return;
    if (seat.seatUntil === null && this.connected().length) {
      seat.seatUntil = at + SEAT_GRACE_MS;
      this.state.revision++;
    }
    if (this.connected().length === 0 && this.state.emptyUntil === null) {
      this.retainEmpty(at);
      this.state.revision++;
    }
  }

  leave(playerId: string, at: number): void {
    this.advanceTo(at);
    this.requireOpen();
    if (this.currentMatch) throw new LobbyError('WRONG_PHASE');
    this.requireSeat(playerId);
    this.state.players = this.state.players.filter(
      (player) => player.playerId !== playerId,
    );
    if (this.state.hostPlayerId === playerId) {
      this.state.hostPlayerId = this.connected()[0]?.playerId ?? null;
      this.state.hostUntil = null;
    }
    if (!this.state.players.length) this.close();
    else this.retainEmpty(at);
    this.state.revision++;
  }

  advanceTo(at: number): void {
    while (true) {
      const dueAt = this.nextDeadline();
      if (dueAt === null || dueAt > at) return;
      this.advanceRoomTo(dueAt);
      if (this.currentMatch) {
        const revision = this.currentMatch.revision;
        this.currentMatch.advanceTo(dueAt);
        this.recordHistory();
        if (revision !== this.currentMatch.revision) this.state.revision++;
        if (this.currentMatch.phase === 'abandoned') {
          this.currentMatch = null;
          for (const player of this.state.players)
            player.seatUntil = player.connected ? null : dueAt + SEAT_GRACE_MS;
        }
        this.retainEmpty(dueAt);
      }
    }
  }

  private advanceRoomTo(at: number): void {
    if (this.state.closed) return;
    if (this.state.emptyUntil !== null && at >= this.state.emptyUntil) {
      this.close();
      this.state.revision++;
      return;
    }
    let changed = false;
    if (this.state.hostUntil !== null && at >= this.state.hostUntil) {
      this.state.hostPlayerId = this.connected()[0]?.playerId ?? null;
      this.state.hostUntil = null;
      changed = true;
    }
    if (this.state.emptyUntil === null && this.currentMatch === null) {
      const expired = this.state.players.filter(
        (player) =>
          !player.connected &&
          player.seatUntil !== null &&
          at >= player.seatUntil,
      );
      if (expired.length) {
        this.state.players = this.state.players.filter(
          (player) => !expired.includes(player),
        );
        if (
          expired.some((player) => player.playerId === this.state.hostPlayerId)
        ) {
          this.state.hostPlayerId = this.connected()[0]?.playerId ?? null;
          this.state.hostUntil = null;
        }
        if (!this.state.players.length) this.close();
        changed = true;
      }
    }
    if (changed) this.state.revision++;
  }

  nextDeadline(): number | null {
    if (this.state.closed) return null;
    const values = [
      this.state.hostUntil,
      this.state.emptyUntil,
      this.currentMatch?.nextDeadline() ?? null,
      ...(this.state.emptyUntil === null && this.currentMatch === null
        ? this.state.players.map((player) => player.seatUntil)
        : []),
    ].filter((value): value is number => value !== null);
    return values.length ? Math.min(...values) : null;
  }

  viewFor(playerId: string) {
    this.requireOpen();
    this.requireSeat(playerId);
    return {
      roomId: this.state.roomId,
      selfId: playerId,
      hostPlayerId: this.state.hostPlayerId,
      players: this.state.players.map(
        ({ playerId: id, displayName, connected }) => ({
          playerId: id,
          displayName,
          connected,
        }),
      ),
      timers: this.state.timers ?? roundTimers(),
      seekerSlots: this.state.seekerSlots ?? 1,
      hiderSlots: this.state.hiderSlots ?? 1,
      phase: this.phase,
      matchId: this.matchId,
      revision: this.state.revision,
    };
  }

  checkpoint(): LobbyCheckpoint {
    return {
      ...this.state,
      players: this.state.players.map((player) => ({ ...player })),
      match: this.currentMatch?.checkpoint() ?? null,
    };
  }
  private connected(): RetainedSeat[] {
    return this.state.players
      .filter((player) => player.connected)
      .sort((a, b) => a.joinOrder - b.joinOrder);
  }
  private requireOpen(): void {
    if (this.state.closed) throw new LobbyError('ROOM_CLOSED');
  }
  private requireSeat(playerId: string): RetainedSeat {
    const seat = this.state.players.find(
      (player) => player.playerId === playerId,
    );
    if (!seat) throw new LobbyError('UNAUTHORIZED');
    return seat;
  }
  private retainEmpty(at: number): void {
    if (this.currentMatch) {
      if (this.currentMatch.phase === 'complete' && !this.connected().length)
        this.close();
      return;
    }
    if (this.connected().length === 0) {
      this.state.emptyUntil ??= at + EMPTY_GRACE_MS;
      for (const player of this.state.players) player.seatUntil = null;
    }
  }
  private close(): void {
    this.state.closed = true;
    if (!this.currentMatch) this.state.players = [];
    this.state.hostPlayerId = null;
    this.state.hostUntil = null;
    this.state.emptyUntil = null;
  }

  get phase(): Exclude<MatchPhase, 'abandoned'> | 'lobby' {
    return this.currentMatch && this.currentMatch.phase !== 'abandoned'
      ? this.currentMatch.phase
      : 'lobby';
  }
  get matchId(): string | null {
    return this.currentMatch?.matchId ?? null;
  }

  configure(
    actor: string,
    seekers: number,
    hiders: number,
    at: number,
    timers = this.state.timers,
  ): boolean {
    this.advanceTo(at);
    this.requireHost(actor);
    if (this.currentMatch) throw new LobbyError('WRONG_PHASE');
    if (
      !Number.isInteger(seekers) ||
      seekers < 1 ||
      seekers > 2 ||
      !Number.isInteger(hiders) ||
      hiders < 1 ||
      hiders > 4
    )
      throw new LobbyError('INVALID_INPUT');
    const next = roundTimers(timers);
    const current = this.state.timers ?? roundTimers();
    if (
      seekers === this.state.seekerSlots &&
      hiders === this.state.hiderSlots &&
      next.hidingMs === current.hidingMs &&
      next.searchMs === current.searchMs
    )
      return false;
    this.state.timers = next;
    this.state.seekerSlots = seekers;
    this.state.hiderSlots = hiders;
    this.state.revision++;
    return true;
  }

  start(
    actor: string,
    expectedRevision: number,
    matchId: string,
    at: number,
  ): void {
    this.advanceTo(at);
    this.requireHost(actor);
    if (this.currentMatch) throw new LobbyError('WRONG_PHASE');
    this.startMatch(expectedRevision, matchId, at);
  }

  rematch(
    actor: string,
    expectedRevision: number,
    matchId: string,
    at: number,
  ): void {
    this.advanceTo(at);
    this.requireHost(actor);
    if (this.currentMatch?.phase !== 'complete')
      throw new LobbyError('WRONG_PHASE');
    if (this.currentMatch.matchId === matchId)
      throw new LobbyError('STALE_MATCH');
    this.startMatch(expectedRevision, matchId, at);
  }

  returnToLobby(actor: string, at: number): void {
    this.advanceTo(at);
    this.requireHost(actor);
    if (this.currentMatch?.phase !== 'complete')
      throw new LobbyError('WRONG_PHASE');
    this.currentMatch = null;
    for (const player of this.state.players)
      player.seatUntil = player.connected ? null : at + SEAT_GRACE_MS;
    this.state.revision++;
  }

  private startMatch(
    expectedRevision: number,
    matchId: string,
    at: number,
  ): void {
    if (expectedRevision !== this.state.revision)
      throw new LobbyError('STALE_REVISION');
    const seekers = this.state.seekerSlots ?? 1,
      hiders = this.state.hiderSlots ?? 1;
    if (
      this.state.players.length !== seekers + hiders ||
      this.state.players.some((player) => !player.connected)
    )
      throw new LobbyError('ROSTER_NOT_READY');
    this.currentMatch = Match.start(
      matchId,
      this.state.players.map((player) => ({
        playerId: player.playerId,
        completedMatches: player.completedMatches ?? 0,
        matchesAsSeeker: player.matchesAsSeeker ?? 0,
      })),
      seekers,
      hiders,
      at,
      this.presets,
      this.random,
      this.state.timers,
    );
    for (const player of this.state.players) player.seatUntil = null;
    this.state.emptyUntil = null;
    this.state.revision++;
  }

  appoint(actor: string, picker: string, at: number): void {
    this.advanceTo(at);
    const match = this.requireMatch();
    match.appoint(actor, this.state.hostPlayerId, picker, at);
    this.state.revision++;
  }
  clearPicture(actor: string, slot: number, at: number): void {
    this.advanceTo(at);
    if (this.requireMatch().clearPicture(actor, slot, at))
      this.state.revision++;
  }
  setPreset(actor: string, slot: number, presetId: string, at: number) {
    this.advanceTo(at);
    const result = this.requireMatch().setPreset(actor, slot, presetId, at);
    if (result.changed) this.state.revision++;
    return result;
  }
  confirm(actor: string, at: number): void {
    this.advanceTo(at);
    this.requireMatch().confirm(actor, at);
    this.state.revision++;
  }

  ready(actor: string, at: number): void {
    this.advanceTo(at);
    if (!this.currentMatch) throw new LobbyError('STALE_MATCH');
    if (this.currentMatch.ready(actor, at)) this.state.revision++;
  }
  switchPicture(actor: string, slot: number, at: number): void {
    this.advanceTo(at);
    const match = this.requireMatch(),
      revision = match.revision;
    try {
      match.switchPicture(actor, slot, at);
    } finally {
      if (match.revision !== revision) this.state.revision++;
    }
  }
  flip(actor: string, at: number): void {
    this.advanceTo(at);
    const match = this.requireMatch(),
      revision = match.revision;
    try {
      match.flip(actor, at);
    } finally {
      if (match.revision !== revision) this.state.revision++;
    }
  }
  changePose(
    actor: string,
    pose: Pose,
    expectedPoseRevision: number,
    at: number,
  ): void {
    this.advanceTo(at);
    const match = this.requireMatch(),
      revision = match.revision;
    try {
      match.changePose(actor, pose, expectedPoseRevision, at);
    } finally {
      if (match.revision !== revision) this.state.revision++;
    }
  }
  updateHider(actor: string, input: HiderInput, at: number): void {
    this.advanceTo(at);
    const match = this.requireMatch();
    const revision = match.revision;
    try {
      match.updateHider(actor, input, at);
    } finally {
      if (match.revision !== revision) this.state.revision++;
    }
  }
  viewPicture(actor: string, slot: number, at: number): void {
    this.advanceTo(at);
    const match = this.requireMatch(),
      revision = match.revision;
    match.viewPicture(actor, slot, at);
    if (match.revision !== revision) this.state.revision++;
  }
  guess(actor: string, guess: Guess, timing: GuessTiming, receiptAt: number) {
    this.advanceTo(receiptAt);
    const match = this.requireMatch(),
      revision = match.revision;
    try {
      return match.guess(actor, guess, timing, receiptAt);
    } finally {
      this.recordHistory();
      this.retainEmpty(receiptAt);
      if (match.revision !== revision) this.state.revision++;
    }
  }
  private recordHistory(): void {
    for (const assignment of this.currentMatch?.recordHistory() ?? []) {
      const player = this.requireSeat(assignment.playerId);
      player.completedMatches = (player.completedMatches ?? 0) + 1;
      player.matchesAsSeeker =
        (player.matchesAsSeeker ?? 0) + (assignment.role === 'seeker' ? 1 : 0);
    }
  }
  takeSoundCues() {
    return this.currentMatch?.takeSoundCues() ?? [];
  }
  setUpload(actor: string, slot: number, asset: Preset, at: number) {
    this.advanceTo(at);
    const result = this.requireMatch().setUpload(actor, slot, asset, at);
    this.state.revision++;
    return result;
  }
  matchViewFor(playerId: string) {
    const room = this.viewFor(playerId);
    const match = this.currentMatch?.viewFor(playerId);
    return {
      room,
      assignments: match?.assignments ?? [],
      pickerId: match?.pickerId ?? null,
      pictures: match?.pictures ?? [],
      filledSlots: match?.filledSlots ?? [],
      deadlineAt: match?.deadlineAt ?? null,
      searchStartedAt: match?.searchStartedAt ?? null,
      uvMapVersion: match?.uvMapVersion ?? null,
      graceUntil: match?.graceUntil ?? null,
      readyIds: match?.readyIds ?? [],
      caughtIds: match?.caughtIds ?? [],
      hiders: match?.hiders ?? [],
      self: {
        nextSeq: match?.self.nextSeq ?? null,
        viewedSlot: match?.self.viewedSlot ?? null,
        cooldownUntil: match?.self.cooldownUntil ?? null,
      },
      winner: match?.winner ?? null,
    };
  }
  private requireHost(actor: string): void {
    this.requireOpen();
    const seat = this.requireSeat(actor);
    if (actor !== this.state.hostPlayerId || !seat.connected)
      throw new LobbyError('FORBIDDEN');
  }
  private requireMatch(): Match {
    if (!this.currentMatch) throw new LobbyError('WRONG_PHASE');
    return this.currentMatch;
  }
}
