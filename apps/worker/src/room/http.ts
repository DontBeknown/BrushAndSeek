import type { WireError } from '@brush-and-seek/protocol';
import { guestRequestSchema } from '@brush-and-seek/protocol';
import { LobbyError } from '@brush-and-seek/match';

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: WireError['code'],
    message: string,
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
      { error: { code: error.code, message: error.message } },
      error.status,
    );
  if (error instanceof LobbyError) {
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

export async function readGuest(request: Request) {
  if (
    request.headers.get('Content-Type')?.split(';')[0]?.trim() !==
    'application/json'
  )
    throw new HttpError(415, 'UNSUPPORTED_MEDIA', 'Send a JSON guest request.');
  const reader = request.body?.getReader();
  if (!reader)
    throw new HttpError(400, 'INVALID_INPUT', 'Enter a display name.');
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > 1024) {
      await reader.cancel();
      throw new HttpError(413, 'TOO_LARGE', 'The guest request is too large.');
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
  const parsed = guestRequestSchema.safeParse(input);
  if (!parsed.success)
    throw new HttpError(
      400,
      'INVALID_INPUT',
      'Use a display name of 1–24 characters, without control characters.',
    );
  return parsed.data;
}
