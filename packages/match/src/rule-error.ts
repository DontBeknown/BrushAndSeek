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
  | 'TOO_LATE';
export class RuleError extends Error {
  constructor(public readonly code: RuleCode) {
    super(code);
  }
}
