import { z } from 'zod';

export const SOCKET_PROTOCOL = 'brush-seek.v1';
export const MAX_FRAME_BYTES = 16 * 1024;
const idSchema = z.string().min(1).max(128);
export const roomIdSchema = z.string().regex(/^[A-Z0-9]{4,32}$/);
const timestampSchema = z.number().int().nonnegative();
export const poseSchema = z.enum([
  'standing',
  'crouching',
  'lying',
  'arms-raised',
  'sitting',
]);
const slotSchema = z.number().int().min(1).max(4);
export const presetIdSchema = z.enum(['meadow', 'harbor', 'shrine', 'maples']);
export type PresetId = z.infer<typeof presetIdSchema>;
export const PRESETS = [
  {
    id: 'meadow',
    name: 'Meadow',
    url: '/presets/v2/meadow.png',
    width: 960,
    height: 540,
  },
  {
    id: 'harbor',
    name: 'Harbor',
    url: '/presets/v2/harbor.png',
    width: 960,
    height: 540,
  },
  {
    id: 'shrine',
    name: 'Shrine',
    url: '/presets/v2/shrine.png',
    width: 960,
    height: 540,
  },
  {
    id: 'maples',
    name: 'Maples',
    url: '/presets/v2/maples.png',
    width: 960,
    height: 540,
  },
] as const;
export const presetRequestSchema = z.strictObject({ presetId: presetIdSchema });
export const pictureSchema = z.discriminatedUnion('kind', [
  z.object({
    slot: slotSchema,
    kind: z.literal('preset'),
    url: z.string().regex(/^\/presets\/(?:v1\/[a-z]+\.svg|v2\/[a-z]+\.png)$/),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
  z.object({
    slot: slotSchema,
    kind: z.literal('upload'),
    url: z
      .string()
      .regex(
        /^\/api\/v1\/rooms\/[A-Z0-9]{4,32}\/matches\/[\w-]+\/pictures\/[1-4]\?v=[\w-]+$/,
      ),
    width: z.number().int().min(1).max(1600),
    height: z.number().int().min(1).max(1600),
  }),
]);
export type Picture = z.infer<typeof pictureSchema>;
export const featuresSchema = z.strictObject({ uploadsEnabled: z.boolean() });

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

const durationSchema = z
  .number()
  .int()
  .min(30000)
  .max(180000)
  .multipleOf(30000);
const timersSchema = z.strictObject({
  hidingMs: durationSchema,
  searchMs: durationSchema,
});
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
  timers: timersSchema.optional(),
  phase: z.enum([
    'lobby',
    'selection',
    'appointment_wait',
    'selection_wait',
    'hiding',
    'loading',
    'search',
    'settling',
    'reveal',
    'complete',
  ]),
  matchId: idSchema.nullable(),
  revision: z.number().int().nonnegative(),
});
export type RoomView = z.infer<typeof roomViewSchema>;
const percentageSchema = z
  .number()
  .min(0.01)
  .max(1)
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-10);
const paintFields = {
  strokeId: idSchema,
  begin: z.boolean(),
  end: z.boolean(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  opacity: percentageSchema,
  size: percentageSchema,
  points: z
    .array(z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]))
    .max(64),
};
export const paintFragmentSchema = z
  .strictObject(paintFields)
  .refine((s) => s.points.length > 0 || (!s.begin && s.end));
export type PaintFragment = z.infer<typeof paintFragmentSchema>;
export const confirmedPaintSchema = z.object({
  ...paintFields,
  drawingPose: z.enum([
    'standing',
    'crouching',
    'lying',
    'arms-raised',
    'sitting',
  ]),
});
export const hiderSchema = z.object({
  playerId: idSchema,
  slot: slotSchema,
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  z: z.number().int().nonnegative(),
  pose: z.enum(['standing', 'crouching', 'lying', 'arms-raised', 'sitting']),
  facing: z.enum(['left', 'right']),
  spinAngle: z.number().min(0).lt(360),
  flipUntil: timestampSchema.nullable().optional(),
  strokes: z.array(confirmedPaintSchema),
  pendingSwitch: z
    .object({ toSlot: slotSchema, completesAt: timestampSchema })
    .nullable(),
  switchRevision: z.number().int().nonnegative().optional(),
  poseRevision: z.number().int().nonnegative().optional(),
  pendingPose: z
    .object({ toPose: poseSchema, completesAt: timestampSchema })
    .nullable()
    .optional(),
});
export const viewSchema = z.object({
  room: roomViewSchema,
  assignments: z
    .array(z.object({ playerId: idSchema, role: z.enum(['hider', 'seeker']) }))
    .max(6),
  pickerId: idSchema.nullable(),
  pictures: z.array(pictureSchema).max(4),
  filledSlots: z.array(slotSchema).max(4).default([]),
  deadlineAt: timestampSchema.nullable(),
  searchStartedAt: timestampSchema.nullable(),
  uvMapVersion: z.literal('v1').nullable().default(null),
  graceUntil: timestampSchema.nullable(),
  readyIds: z.array(idSchema).max(2),
  caughtIds: z.array(idSchema).max(4),
  hiders: z.array(hiderSchema).max(4),
  self: z.object({
    nextSeq: z.number().int().positive().nullable(),
    viewedSlot: slotSchema.nullable(),
    cooldownUntil: timestampSchema.nullable(),
  }),
  winner: z.enum(['hiders', 'seekers']).nullable(),
});
export const lobbyViewSchema = viewSchema;
export type View = z.infer<typeof viewSchema>;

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
    'WRONG_PHASE',
    'ROSTER_NOT_READY',
    'STALE_REVISION',
    'ROOM_NOT_FOUND',
    'STALE_MATCH',
    'COOLDOWN',
    'TOO_LATE',
    'STALE_POSE',
    'STALE_SWITCH',
    'TRANSITION_PENDING',
    'OUT_OF_BOUNDS',
    'SEQ_GAP',
    'RATE_LIMITED',
    'CAPACITY_LIMIT',
    'UNAVAILABLE',
    'TOO_LARGE',
    'UNSUPPORTED_MEDIA',
  ]),
  message: z.string(),
  expectedSeq: z.number().int().positive().optional(),
  retryAfterMs: z.number().int().positive().optional(),
});
export type WireError = z.infer<typeof errorSchema>;
export const httpErrorSchema = z.object({ error: errorSchema });
const actionFields = {
  id: idSchema,
  matchId: idSchema.nullable(),
  data: z.strictObject({}),
};
export const lobbyActionSchema = z.discriminatedUnion('type', [
  z.strictObject({
    ...actionFields,
    type: z.literal('hider.switch'),
    matchId: idSchema,
    data: z.strictObject({ slot: slotSchema }),
  }),
  z.strictObject({
    ...actionFields,
    type: z.literal('hider.flip'),
    matchId: idSchema,
  }),
  z.strictObject({
    ...actionFields,
    type: z.literal('hider.pose'),
    matchId: idSchema,
    data: z.strictObject({
      pose: poseSchema,
      expectedPoseRevision: z.number().int().nonnegative(),
    }),
  }),
  z.strictObject({
    ...actionFields,
    type: z.literal('hider.update'),
    matchId: idSchema,
    data: z.strictObject({
      seq: z.number().int().positive(),
      turn: z.number().min(-360).max(360).optional(),
      turnDegrees: z.number().min(0).max(180).optional(),
      poseRevision: z.number().int().nonnegative().optional(),
      switchRevision: z.number().int().nonnegative().optional(),
      move: z.tuple([z.number().min(-1).max(1), z.number().min(-1).max(1)]),
      dragTarget: z
        .tuple([z.number().min(0).max(1), z.number().min(0).max(1)])
        .optional(),
      strokes: z.array(paintFragmentSchema).max(16),
    }),
  }),
  z.strictObject({
    ...actionFields,
    type: z.literal('clock.observed'),
    data: z.strictObject({ probeId: idSchema }),
  }),
  z.strictObject({
    ...actionFields,
    matchId: idSchema,
    type: z.literal('seeker.view'),
    data: z.strictObject({ slot: slotSchema }),
  }),
  z.strictObject({
    ...actionFields,
    matchId: idSchema,
    type: z.literal('seeker.guess'),
    data: z.strictObject({
      slot: slotSchema,
      x: z.number().min(0).max(1),
      y: z.number().min(0).max(1),
      touch: z
        .strictObject({ displayShortCssPx: z.number().positive() })
        .optional(),
    }),
  }),
  z.strictObject({ ...actionFields, type: z.literal('state.sync') }),
  z.strictObject({ ...actionFields, type: z.literal('clock.ping') }),
  z.strictObject({ ...actionFields, type: z.literal('session.stay') }),
  z.strictObject({
    ...actionFields,
    type: z.literal('lobby.configure'),
    data: z.strictObject({
      seekerSlots: z.number().int().min(1).max(2),
      hiderSlots: z.number().int().min(1).max(4),
      timers: timersSchema.optional(),
    }),
  }),
  z.strictObject({
    ...actionFields,
    type: z.literal('match.start'),
    data: z.strictObject({ expectedRevision: z.number().int().nonnegative() }),
  }),
  z.strictObject({
    ...actionFields,
    matchId: idSchema,
    type: z.literal('match.rematch'),
    data: z.strictObject({ expectedRevision: z.number().int().nonnegative() }),
  }),
  z.strictObject({
    ...actionFields,
    matchId: idSchema,
    type: z.literal('lobby.return'),
  }),
  z.strictObject({
    ...actionFields,
    type: z.literal('pictures.appoint'),
    data: z.strictObject({ playerId: idSchema }),
  }),
  z.strictObject({ ...actionFields, type: z.literal('pictures.confirm') }),
  z.strictObject({
    ...actionFields,
    type: z.literal('pictures.clear'),
    matchId: idSchema,
    data: z.strictObject({ slot: slotSchema }),
  }),
  z.strictObject({
    ...actionFields,
    matchId: idSchema,
    type: z.literal('pictures.ready'),
  }),
]);
export type LobbyAction = z.infer<typeof lobbyActionSchema>;

const eventFields = {
  matchId: idSchema.nullable(),
  revision: z.number().int().nonnegative(),
  serverAt: timestampSchema,
  replyTo: idSchema.optional(),
};
export const serverEventSchema = z.discriminatedUnion('type', [
  z.object({
    ...eventFields,
    type: z.literal('sound.cue'),
    matchId: idSchema,
    data: z.strictObject({
      slot: slotSchema,
      sources: z
        .array(z.strictObject({ x: z.number().min(0).max(1) }))
        .min(1)
        .max(4),
    }),
  }),
  z.object({
    ...eventFields,
    type: z.literal('guess.result'),
    data: z.object({
      outcome: z.enum(['find', 'miss']),
      caughtId: idSchema.nullable(),
      cooldownUntil: timestampSchema.nullable(),
    }),
  }),
  z.object({
    ...eventFields,
    type: z.literal('hider.caught'),
    data: z.object({
      playerId: idSchema,
      slot: slotSchema,
      x: z.number().min(0).max(1),
      y: z.number().min(0).max(1),
    }),
  }),
  z.object({
    ...eventFields,
    type: z.literal('state.snapshot'),
    data: lobbyViewSchema,
  }),
  z.object({
    ...eventFields,
    type: z.literal('match.started'),
    data: viewSchema,
  }),
  z.object({
    ...eventFields,
    type: z.literal('match.ended'),
    data: viewSchema,
  }),
  z.object({
    ...eventFields,
    type: z.literal('phase.changed'),
    data: viewSchema.extend({
      reason: z.enum(['NO_CONNECTED_SEEKER', 'NO_READY_SEEKER']).optional(),
    }),
  }),
  z.object({
    ...eventFields,
    type: z.literal('pictures.updated'),
    data: z.object({
      pickerId: idSchema.nullable(),
      filledSlots: z.array(slotSchema).max(4),
      deadlineAt: timestampSchema,
    }),
  }),
  z.object({
    ...eventFields,
    type: z.literal('action.ack'),
    data: z.object({}),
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
    data: z.object({ probeId: idSchema.optional() }),
  }),
  z.object({ ...eventFields, type: z.literal('error'), data: errorSchema }),
]);
export type ServerEvent = z.infer<typeof serverEventSchema>;
