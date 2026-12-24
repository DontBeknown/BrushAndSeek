export type RuleCode =
  | 'ROOM_FULL'
  | 'UNAUTHORIZED'
  | 'INVALID_INPUT'
  | 'LOBBY_RECOVERING'
  | 'ROOM_CLOSED'
  | 'FORBIDDEN'
  | 'WRONG_PHASE'
  | 'ROSTER_NOT_READY'
  | 'STALE_REVISION'
  | 'STALE_MATCH'
  | 'COOLDOWN'
  | 'TOO_LATE'
  | 'STALE_POSE'
  | 'STALE_SWITCH'
  | 'TRANSITION_PENDING'
  | 'OUT_OF_BOUNDS'
  | 'SEQ_GAP'
  | 'RATE_LIMITED';
export class RuleError extends Error {
  constructor(
    public readonly code: RuleCode,
    public readonly expectedSeq?: number,
  ) {
    super(code);
  }
}
