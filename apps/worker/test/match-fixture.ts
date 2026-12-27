import { SELF } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { expect, vi } from 'vitest';
import { PRESETS, seatSchema, viewSchema } from '@brush-and-seek/protocol';
import type { LobbyAction } from '@brush-and-seek/protocol';
import { origin, createGuest, joinGuest, connect } from './guests';

export const at = 1_910_000_000_000;
type Connection = Awaited<ReturnType<typeof connect>>;
export async function command(
  connection: Connection,
  action: LobbyAction,
  type: 'action.ack' | 'error' = 'action.ack',
) {
  connection.socket.send(JSON.stringify(action));
  return connection.next(type, action.id);
}
export async function sync(connection: Connection) {
  const id = crypto.randomUUID();
  connection.socket.send(
    JSON.stringify({ type: 'state.sync', id, matchId: null, data: {} }),
  );
  return viewSchema.parse((await connection.next('state.snapshot', id)).data);
}
export async function fixture(
  count = 2,
  confirm = true,
  timers?: { hidingMs: number; searchMs: number },
) {
  vi.spyOn(Date, 'now').mockReturnValue(at);
  const host = await createGuest(),
    guests = [host],
    connections = [await connect(host)];
  for (let index = 1; index < count; index++) {
    const response = await joinGuest(host.seat.roomId, `Guest ${index}`);
    const cookie = response.headers.get('Set-Cookie')!.split(';')[0]!;
    const guest = { seat: seatSchema.parse(await response.json()), cookie };
    guests.push(guest);
    connections.push(await connect(guest));
  }
  const first = connections[0]!;
  if (count === 6 || timers)
    await command(first, {
      type: 'lobby.configure',
      id: 'teams',
      matchId: null,
      data: {
        seekerSlots: count === 6 ? 2 : 1,
        hiderSlots: count === 6 ? 4 : 1,
        timers,
      },
    });
  await command(first, {
    type: 'match.start',
    id: 'start',
    matchId: null,
    data: { expectedRevision: (await sync(first)).room.revision },
  });
  const initial = await sync(first),
    matchId = initial.room.matchId!;
  const seekers = initial.assignments
    .filter((p) => p.role === 'seeker')
    .map((p) => guests.findIndex((g) => g.seat.playerId === p.playerId));
  const picker = seekers[0]!;
  if (count === 6)
    await command(first, {
      type: 'pictures.appoint',
      id: 'appoint',
      matchId,
      data: { playerId: guests[picker]!.seat.playerId },
    });
  for (const [index, preset] of PRESETS.entries()) {
    const response = await SELF.fetch(
      `${origin}/api/v1/rooms/${host.seat.roomId}/matches/${matchId}/pictures/${index + 1}`,
      {
        method: 'PUT',
        headers: {
          Origin: origin,
          Cookie: guests[picker]!.cookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ presetId: preset.id }),
      },
    );
    expect(response.status).toBe(200);
    await response.arrayBuffer();
  }
  if (confirm) {
    await command(connections[picker]!, {
      type: 'pictures.confirm',
      id: 'confirm',
      matchId,
      data: {},
    });
    for (const index of seekers)
      await command(connections[index]!, {
        type: 'pictures.ready',
        id: 'ready',
        matchId,
        data: {},
      });
  }
  return {
    guests,
    connections,
    first,
    matchId,
    seekers,
    stub: env.ROOMS.get(env.ROOMS.idFromName(host.seat.roomId)),
  };
}
