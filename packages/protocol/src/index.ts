import { z } from 'zod';

export const SOCKET_PROTOCOL = 'brush-seek.v1';
export const MAX_FRAME_BYTES = 16 * 1024;
const idSchema = z.string().min(1).max(128);
export const roomIdSchema = z.string().regex(/^[A-Z0-9]{4,32}$/);
const timestampSchema = z.number().int().nonnegative();

export const guestRequestSchema = z.strictObject({
  displayName: z
    .string()
    .trim()
    .min(1)
    .max(24)
    .refine((name) =>
      [...name].every((character) => {
        const point = character.codePointAt(0) ?? 0;
        return point >= 32 && point !== 127;
      }),
    ),
});
export const seatSchema = z.object({
  roomId: roomIdSchema,
  playerId: idSchema,
  hostPlayerId: idSchema.nullable(),
  expiresAt: timestampSchema,
});
export type Seat = z.infer<typeof seatSchema>;

export const roomViewSchema = z.object({
  roomId: roomIdSchema,
  selfId: idSchema,
  hostPlayerId: idSchema.nullable(),
  players: z
    .array(
      z.object({
        playerId: idSchema,
        displayName: z.string(),
        connected: z.boolean(),
      }),
    )
    .max(6),
  seekerSlots: z.number().int().min(1).max(2),
  hiderSlots: z.number().int().min(1).max(4),
  phase: z.literal('lobby'),
  matchId: z.null(),
  revision: z.number().int().nonnegative(),
});
export type RoomView = z.infer<typeof roomViewSchema>;
export const lobbyViewSchema = z.object({
  room: roomViewSchema,
  assignments: z.array(z.never()),
  pickerId: z.null(),
  pictures: z.array(z.never()),
  deadlineAt: z.null(),
  searchStartedAt: z.null(),
  graceUntil: z.null(),
  readyIds: z.array(z.never()),
  caughtIds: z.array(z.never()),
  hiders: z.array(z.never()),
  self: z.object({
    nextSeq: z.null(),
    viewedSlot: z.null(),
    cooldownUntil: z.null(),
  }),
  winner: z.null(),
});

export const errorSchema = z.object({
  code: z.enum([
    'INVALID_INPUT',
    'UNKNOWN_ACTION',
    'FORBIDDEN',
    'SESSION_EXPIRED',
    'ORIGIN_DENIED',
    'ROOM_FULL',
    'LOBBY_RECOVERING',
    'ID_CONFLICT',
    'ROOM_NOT_FOUND',
    'STALE_MATCH',
    'UNAVAILABLE',
    'TOO_LARGE',
    'UNSUPPORTED_MEDIA',
  ]),
  message: z.string(),
});
export type WireError = z.infer<typeof errorSchema>;
export const httpErrorSchema = z.object({ error: errorSchema });
const actionFields = {
  id: idSchema,
  matchId: idSchema.nullable(),
  data: z.strictObject({}),
};
export const lobbyActionSchema = z.discriminatedUnion('type', [
  z.strictObject({ ...actionFields, type: z.literal('state.sync') }),
  z.strictObject({ ...actionFields, type: z.literal('clock.ping') }),
  z.strictObject({ ...actionFields, type: z.literal('session.stay') }),
]);
export type LobbyAction = z.infer<typeof lobbyActionSchema>;

const eventFields = {
  matchId: z.null(),
  revision: z.number().int().nonnegative(),
  serverAt: timestampSchema,
  replyTo: idSchema.optional(),
};
export const serverEventSchema = z.discriminatedUnion('type', [
  z.object({
    ...eventFields,
    type: z.literal('state.snapshot'),
    data: lobbyViewSchema,
  }),
  z.object({
    ...eventFields,
    type: z.literal('lobby.updated'),
    data: roomViewSchema,
  }),
  z.object({
    ...eventFields,
    type: z.literal('session.status'),
    data: z.object({
      idleExpiresAt: timestampSchema,
      absoluteExpiresAt: timestampSchema,
    }),
  }),
  z.object({
    ...eventFields,
    type: z.literal('clock.pong'),
    data: z.object({}),
  }),
  z.object({ ...eventFields, type: z.literal('error'), data: errorSchema }),
]);
export type ServerEvent = z.infer<typeof serverEventSchema>;
