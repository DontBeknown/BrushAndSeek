import type { WireError } from '@brush-and-seek/protocol';
import {
  guestRequestSchema,
  presetRequestSchema,
} from '@brush-and-seek/protocol';
import { LobbyError } from '@brush-and-seek/match';

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: WireError['code'],
    message: string,
    public readonly retryAfterMs?: number,
  ) {
    super(message);
  }
}

export function json(
  data: unknown,
  status = 200,
  headers?: HeadersInit,
): Response {
  const result = new Headers(headers);
  result.set('Cache-Control', 'private, no-store');
  result.set('X-Content-Type-Options', 'nosniff');
  return Response.json(data, { status, headers: result });
}

export function errorResponse(error: unknown): Response {
  if (error instanceof HttpError)
    return json(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.retryAfterMs ? { retryAfterMs: error.retryAfterMs } : {}),
        },
      },
      error.status,
      error.retryAfterMs
        ? { 'Retry-After': String(Math.ceil(error.retryAfterMs / 1000)) }
        : undefined,
    );
  if (error instanceof LobbyError) {
    if (
      error.code === 'STALE_POSE' ||
      error.code === 'STALE_SWITCH' ||
      error.code === 'TRANSITION_PENDING' ||
      error.code === 'OUT_OF_BOUNDS'
    )
      return json(
        {
          error: {
            code: error.code,
            message:
              error.code === 'STALE_SWITCH'
                ? 'Your picture changed. Start a fresh gesture.'
                : error.code === 'STALE_POSE'
                  ? 'Your Pose changed. Start a fresh gesture.'
                  : error.code === 'TRANSITION_PENDING'
                    ? 'Wait for the current transition to finish.'
                    : 'Move farther from the picture edge before changing Pose.',
          },
        },
        409,
      );
    if (error.code === 'SEQ_GAP' || error.code === 'RATE_LIMITED')
      return json(
        {
          error: {
            code: error.code,
            message:
              error.code === 'SEQ_GAP'
                ? 'Refresh the movement stream.'
                : 'Wait before the next movement update.',
            ...(error.expectedSeq ? { expectedSeq: error.expectedSeq } : {}),
          },
        },
        409,
      );
    if (error.code === 'INVALID_INPUT')
      return json(
        {
          error: {
            code: 'INVALID_INPUT',
            message: 'Check the team sizes, picture slots and selected preset.',
          },
        },
        400,
      );
    if (
      error.code === 'WRONG_PHASE' ||
      error.code === 'ROSTER_NOT_READY' ||
      error.code === 'STALE_REVISION' ||
      error.code === 'COOLDOWN' ||
      error.code === 'TOO_LATE' ||
      error.code === 'STALE_MATCH'
    )
      return json(
        {
          error: {
            code: error.code,
            message:
              error.code === 'ROSTER_NOT_READY'
                ? 'Fill the configured seats and connect every player before starting.'
                : error.code === 'STALE_REVISION'
                  ? 'The Lobby changed. Review it and try again.'
                  : error.code === 'STALE_MATCH'
                    ? 'This action refers to an old match.'
                    : error.code === 'COOLDOWN'
                      ? 'Wait for your guess cooldown to end.'
                      : error.code === 'TOO_LATE'
                        ? 'This guess is outside the Search timing window.'
                        : 'This control is not available in the current phase.',
          },
        },
        409,
      );
    if (error.code === 'ROOM_CLOSED')
      return json(
        { error: { code: 'ROOM_NOT_FOUND', message: 'This room has closed.' } },
        404,
      );
    if (error.code === 'LOBBY_RECOVERING')
      return json(
        {
          error: {
            code: 'LOBBY_RECOVERING',
            message: 'This Lobby is waiting for a seated player to return.',
          },
        },
        409,
      );
    if (error.code === 'ROOM_FULL')
      return json(
        {
          error: {
            code: 'ROOM_FULL',
            message:
              'This Lobby has six seats. Ask a seated player to reconnect.',
          },
        },
        409,
      );
    return json(
      {
        error: {
          code: 'FORBIDDEN',
          message: 'This seat cannot access the Lobby.',
        },
      },
      403,
    );
  }
  // Do not log requests, cookie values or private state when storage/runtime work fails.
  return json(
    {
      error: {
        code: 'UNAVAILABLE',
        message: 'The room is temporarily unavailable. Try again.',
      },
    },
    503,
  );
}

export function requireOrigin(request: Request, allowedOrigin: string): void {
  if (request.headers.get('Origin') !== allowedOrigin)
    throw new HttpError(
      403,
      'ORIGIN_DENIED',
      'Open the game from its own website.',
    );
}

async function readJson(request: Request): Promise<unknown> {
  if (
    request.headers.get('Content-Type')?.split(';')[0]?.trim() !==
    'application/json'
  )
    throw new HttpError(415, 'UNSUPPORTED_MEDIA', 'Send a JSON request.');
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, 'INVALID_INPUT', 'Send a JSON body.');
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > 1024) {
      await reader.cancel();
      throw new HttpError(413, 'TOO_LARGE', 'The request is too large.');
    }
    chunks.push(value);
  }
  const body = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  let input: unknown;
  try {
    input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
  } catch {
    throw new HttpError(400, 'INVALID_INPUT', 'Send valid JSON.');
  }
  return input;
}

export async function readEmptyRequest(request: Request): Promise<void> {
  const input = await readJson(request);
  if (
    typeof input !== 'object' ||
    input === null ||
    Array.isArray(input) ||
    Object.keys(input).length !== 0
  )
    throw new HttpError(400, 'INVALID_INPUT', 'Send an empty JSON object.');
}

export async function readGuest(request: Request) {
  const parsed = guestRequestSchema.safeParse(await readJson(request));
  if (!parsed.success)
    throw new HttpError(
      400,
      'INVALID_INPUT',
      'Use a display name of 1–24 characters, without control characters.',
    );
  return parsed.data;
}

export async function readPreset(request: Request) {
  const parsed = presetRequestSchema.safeParse(await readJson(request));
  if (!parsed.success)
    throw new HttpError(400, 'INVALID_INPUT', 'Choose a known preset.');
  return parsed.data;
}
