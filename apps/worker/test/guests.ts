import { SELF } from 'cloudflare:test';
import { afterEach, expect } from 'vitest';
import {
  seatSchema,
  serverEventSchema,
  SOCKET_PROTOCOL,
} from '@brush-and-seek/protocol';
import type { Seat, ServerEvent } from '@brush-and-seek/protocol';

export const origin = 'https://localhost:8787';
const sockets: WebSocket[] = [];
afterEach(() => {
  for (const socket of sockets.splice(0)) socket.close();
});

export type Guest = { seat: Seat; cookie: string };
export async function createGuest(displayName = 'Nok'): Promise<Guest> {
  const response = await SELF.fetch(`${origin}/api/v1/rooms`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName }),
  });
  expect(response.status).toBe(201);
  const seat = seatSchema.parse(await response.json());
  const cookie = response.headers.get('Set-Cookie')?.split(';')[0];
  if (!cookie) throw new Error('Guest cookie was not issued');
  return { seat, cookie };
}
export async function joinGuest(
  roomId: string,
  displayName: string,
  cookie?: string,
) {
  return SELF.fetch(`${origin}/api/v1/rooms/${roomId}/join`, {
    method: 'POST',
    headers: {
      Origin: origin,
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify({ displayName }),
  });
}
export async function connect(guest: Guest) {
  const response = await SELF.fetch(
    `${origin}/api/v1/rooms/${guest.seat.roomId}/socket`,
    {
      headers: {
        Origin: origin,
        Cookie: guest.cookie,
        Upgrade: 'websocket',
        'Sec-WebSocket-Protocol': SOCKET_PROTOCOL,
      },
    },
  );
  expect(response.status).toBe(101);
  const socket = response.webSocket;
  if (!socket) throw new Error('Socket upgrade missing');
  sockets.push(socket);
  const frames: ServerEvent[] = [];
  const pending: Array<{
    type: ServerEvent['type'];
    replyTo?: string;
    resolve: (frame: ServerEvent) => void;
  }> = [];
  socket.addEventListener('message', (event) => {
    const frame = serverEventSchema.parse(JSON.parse(String(event.data)));
    frames.push(frame);
    const index = pending.findIndex(
      (wait) =>
        wait.type === frame.type &&
        (wait.replyTo === undefined || wait.replyTo === frame.replyTo),
    );
    if (index >= 0) pending.splice(index, 1)[0]?.resolve(frame);
  });
  socket.accept();
  return {
    socket,
    frames,
    next(type: ServerEvent['type'], replyTo?: string): Promise<ServerEvent> {
      const found = frames.find(
        (frame) =>
          frame.type === type &&
          (replyTo === undefined || frame.replyTo === replyTo),
      );
      if (found) return Promise.resolve(found);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`No ${type} received`)),
          1500,
        );
        pending.push({
          type,
          ...(replyTo ? { replyTo } : {}),
          resolve: (frame) => {
            clearTimeout(timer);
            resolve(frame);
          },
        });
      });
    },
  };
}
