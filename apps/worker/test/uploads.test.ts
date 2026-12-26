import { afterEach, expect, it, vi } from 'vitest';
import { validateWebp } from '../src/room/webp';
import {
  SELF,
  runDurableObjectAlarm,
  runInDurableObject,
} from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { at, command, fixture, sync } from './match-fixture';
import { origin, createGuest } from './guests';
import { RoomStore } from '../src/storage/room-store';
import { PRESETS, pictureSchema } from '@brush-and-seek/protocol';

const still = Uint8Array.from(
  atob('UklGRh4AAABXRUJQVlA4TBEAAAAvH8AFAAdQv06Vp/+BiOh/AAA='),
  (c) => c.charCodeAt(0),
);
afterEach(() => vi.restoreAllMocks());
async function uploadFixture(count = 2) {
  const f = await fixture(count, false);
  await runInDurableObject(f.stub, (instance) =>
    Object.assign(instance, { env: { ...env, UPLOADS_ENABLED: 'true' } }),
  );
  const picker = f.seekers[0]!;
  return {
    ...f,
    picker,
    url:
      origin +
      '/api/v1/rooms/' +
      f.guests[0]!.seat.roomId +
      '/matches/' +
      f.matchId +
      '/pictures/1',
  };
}
function put(
  f: Awaited<ReturnType<typeof uploadFixture>>,
  body: BodyInit = still,
  index = f.picker,
) {
  return SELF.fetch(f.url, {
    method: 'PUT',
    headers: {
      Origin: origin,
      Cookie: f.guests[index]!.cookie,
      'Content-Type': 'image/webp',
    },
    body,
  });
}

it('16/I05: uploads stay picker-private, share identical bytes during play and expire at completion', async () => {
  const f = await uploadFixture(),
    picker = f.connections[f.picker]!,
    other = f.connections[1 - f.picker]!;
  const response = await put(f);
  expect(response.status).toBe(200);
  const picture = pictureSchema.parse(await response.json());
  expect(picture).toMatchObject({ kind: 'upload', width: 32, height: 24 });
  expect((await sync(other)).pictures).toEqual([]);
  const read = (index: number) =>
    SELF.fetch(origin + picture.url, {
      headers: { Cookie: f.guests[index]!.cookie },
    });
  const denied = await read(1 - f.picker);
  expect(denied.status).toBe(404);
  await denied.arrayBuffer();
  const preview = await read(f.picker);
  expect(new Uint8Array(await preview.arrayBuffer())).toEqual(still);
  await command(picker, {
    type: 'pictures.confirm',
    id: 'confirm-upload',
    matchId: f.matchId,
    data: {},
  });
  for (const index of [0, 1]) {
    const image = await read(index);
    expect(image.headers.get('Cache-Control')).toBe('private, no-store');
    expect(image.headers.get('Content-Type')).toBe('image/webp');
    expect(image.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(new Uint8Array(await image.arrayBuffer())).toEqual(still);
  }
  await command(picker, {
    type: 'pictures.ready',
    id: 'ready-upload',
    matchId: f.matchId,
    data: {},
  });
  vi.spyOn(Date, 'now').mockReturnValue(at + 210151);
  await runDurableObjectAlarm(f.stub);
  expect((await read(f.picker)).status).toBe(200);
  vi.spyOn(Date, 'now').mockReturnValue(at + 220150);
  await runDurableObjectAlarm(f.stub);
  expect((await read(f.picker)).status).toBe(404);
  await runInDurableObject(f.stub, (_instance, state) =>
    expect(
      new RoomStore(state.storage, () => 0, PRESETS).upload(f.matchId, 1),
    ).toBeNull(),
  );
  const completed = await sync(f.connections[0]!);
  await command(f.connections[0]!, {
    type: 'match.rematch',
    id: 'upload-rematch',
    matchId: f.matchId,
    data: { expectedRevision: completed.room.revision },
  });
  const next = await sync(f.connections[0]!),
    nextId = next.room.matchId!;
  const nextPicker = f.guests.findIndex(
    (g) => g.seat.playerId === next.pickerId,
  );
  const replacement = await put({
    ...f,
    picker: nextPicker,
    matchId: nextId,
    url: f.url.replace(f.matchId, nextId),
  });
  expect(replacement.status).toBe(200);
  await replacement.arrayBuffer();
  await runInDurableObject(f.stub, (_instance, state) => {
    const store = new RoomStore(state.storage, () => 0, PRESETS);
    store.deleteUploads(f.matchId);
    expect(store.upload(nextId, 1)).not.toBeNull();
  });
});

it('16: uploads default off, and abandonment deletes match-scoped bytes', async () => {
  const initial = await fixture(2, false),
    url =
      origin +
      '/api/v1/rooms/' +
      initial.guests[0]!.seat.roomId +
      '/matches/' +
      initial.matchId +
      '/pictures/1';
  const disabled = await put({ ...initial, picker: initial.seekers[0]!, url });
  expect(disabled.status).toBe(503);
  await disabled.arrayBuffer();
  const f = await uploadFixture();
  const uploaded = await put(f);
  expect(uploaded.status).toBe(200);
  await uploaded.arrayBuffer();
  f.connections[f.picker]!.socket.close(1000);
  await expect
    .poll(
      async () =>
        (await sync(f.connections[1 - f.picker]!)).room.players[f.picker]!
          .connected,
    )
    .toBe(false);
  vi.spyOn(Date, 'now').mockReturnValue(at + 30000);
  await runDurableObjectAlarm(f.stub);
  expect((await sync(f.connections[1 - f.picker]!)).room.matchId).toBeNull();
  await runInDurableObject(f.stub, (_instance, state) =>
    expect(
      new RoomStore(state.storage, () => 0, PRESETS).upload(f.matchId, 1),
    ).toBeNull(),
  );
});

it('16: malformed/oversized replacements preserve the accepted slot and bytes', async () => {
  const f = await uploadFixture();
  const accepted = await put(f);
  expect(accepted.status).toBe(200);
  const picture = await accepted.json();
  for (const bytes of [new Uint8Array(1048577), still.slice(0, -1)]) {
    const response = await put(f, bytes);
    expect(response.status).toBe(bytes.length > 1048576 ? 413 : 415);
    await response.arrayBuffer();
  }
  expect((await sync(f.connections[f.picker]!)).pictures[0]).toEqual(picture);
  const wrong = await put(f, still, 1 - f.picker);
  expect(wrong.status).toBe(403);
  await wrong.arrayBuffer();
});

it('16: a held decode rejects concurrent work and cannot overwrite after picker transfer', async () => {
  const f = await uploadFixture(6),
    original = await put(f);
  expect(original.status).toBe(200);
  const saved = await original.json();
  let controller!: ReadableStreamDefaultController<Uint8Array>,
    entered!: () => void;
  const enteredBody = new Promise<void>((resolve) => {
    entered = resolve;
  });
  const pending = put(
    f,
    new ReadableStream<Uint8Array>({
      start(c) {
        controller = c;
      },
      pull() {
        entered();
      },
    }),
  );
  await enteredBody;
  await createGuest('Barrier');
  const concurrent = await put(f);
  expect(concurrent.status).toBe(429);
  await concurrent.arrayBuffer();
  f.connections[f.picker]!.socket.close(1000);
  await expect
    .poll(
      async () =>
        (await sync(f.connections[f.seekers[1]!]!)).room.players[f.picker]!
          .connected,
    )
    .toBe(false);
  vi.spyOn(Date, 'now').mockReturnValue(at + 30000);
  await runDurableObjectAlarm(f.stub);
  controller.enqueue(still);
  controller.close();
  const response = await pending;
  expect(response.status).toBe(403);
  await response.arrayBuffer();
  expect((await sync(f.connections[f.seekers[1]!]!)).pictures[0]).toEqual(
    saved,
  );
});

it('16: metadata, animation, trailing bytes and oversized dimensions fail before acceptance', async () => {
  for (const kind of ['EXIF', 'ANIM', 'XMP ', 'ICCP']) {
    const bytes = new Uint8Array(still.length + 8);
    bytes.set(still);
    bytes.set(
      [...kind].map((c) => c.charCodeAt(0)),
      still.length,
    );
    new DataView(bytes.buffer).setUint32(4, bytes.length - 8, true);
    await expect(validateWebp(bytes.buffer)).rejects.toThrow();
  }
  const wide = still.slice();
  new DataView(wide.buffer).setUint32(21, 1600 | (23 << 14), true);
  await expect(validateWebp(wide.buffer)).rejects.toThrow();
});

it('16: fully decodes a still WebP and rejects malformed containers', async () => {
  // Synthetic 32 × 24 solid-color lossless image.
  const bytes = Uint8Array.from(
    atob('UklGRh4AAABXRUJQVlA4TBEAAAAvH8AFAAdQv06Vp/+BiOh/AAA='),
    (c) => c.charCodeAt(0),
  ).buffer;
  expect(await validateWebp(bytes)).toEqual({ width: 32, height: 24 });
  await expect(validateWebp(bytes.slice(0, -1))).rejects.toThrow();
});
