import decode, { init } from '@jsquash/webp/decode.js';
import wasm from '@jsquash/webp/codec/dec/webp_dec.wasm';
import { HttpError } from './http';

const invalid = () =>
  new HttpError(
    415,
    'UNSUPPORTED_MEDIA',
    'Use a still WebP without metadata, at most 1600 pixels per side.',
  );
let ready: Promise<void> | null = null;

export async function readWebp(request: Request): Promise<ArrayBuffer> {
  const reader = request.body?.getReader();
  if (!reader) throw invalid();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 1048576) {
      await reader.cancel();
      throw new HttpError(413, 'TOO_LARGE', 'Pictures must be at most 1 MiB.');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes.buffer;
}

export async function validateWebp(
  bytes: ArrayBuffer,
): Promise<{ width: number; height: number }> {
  const data = new DataView(bytes),
    u8 = new Uint8Array(bytes);
  const tag = (at: number) => String.fromCharCode(...u8.subarray(at, at + 4));
  if (
    bytes.byteLength < 20 ||
    tag(0) !== 'RIFF' ||
    tag(8) !== 'WEBP' ||
    data.getUint32(4, true) + 8 !== bytes.byteLength
  )
    throw invalid();
  let width = 0,
    height = 0,
    extended: [number, number] | null = null,
    alpha = false,
    image = false,
    alphaChunk = false;
  for (let at = 12; at < bytes.byteLength;) {
    if (at + 8 > bytes.byteLength) throw invalid();
    const kind = tag(at),
      length = data.getUint32(at + 4, true),
      start = at + 8,
      end = start + length;
    if (end + (length & 1) > bytes.byteLength || (length & 1 && u8[end] !== 0))
      throw invalid();
    if (kind === 'VP8X' && at === 12 && length === 10) {
      if (u8[start]! & ~16 || u8[start + 1] || u8[start + 2] || u8[start + 3])
        throw invalid();
      alpha = !!(u8[start]! & 16);
      const number = (p: number) =>
        u8[p]! + (u8[p + 1]! << 8) + (u8[p + 2]! << 16) + 1;
      extended = [number(start + 4), number(start + 7)];
      if (extended.some((n) => n > 1600)) throw invalid();
    } else if (kind === 'ALPH' && alpha && !image && !alphaChunk && length > 0)
      alphaChunk = true;
    else if (
      !image &&
      kind === 'VP8L' &&
      length >= 5 &&
      u8[start] === 47 &&
      !alphaChunk
    ) {
      const bits = data.getUint32(start + 1, true);
      if (bits >>> 29) throw invalid();
      width = (bits & 16383) + 1;
      height = ((bits >>> 14) & 16383) + 1;
      image = true;
    } else if (
      !image &&
      kind === 'VP8 ' &&
      length >= 10 &&
      !(u8[start]! & 1) &&
      tag(start + 3).slice(0, 3) === '\x9d\x01\x2a'
    ) {
      width = data.getUint16(start + 6, true) & 16383;
      height = data.getUint16(start + 8, true) & 16383;
      image = true;
      if (alpha !== alphaChunk) throw invalid();
    } else throw invalid();
    at = end + (length & 1);
  }
  if (
    !image ||
    !width ||
    !height ||
    width > 1600 ||
    height > 1600 ||
    (extended && (width !== extended[0] || height !== extended[1]))
  )
    throw invalid();
  try {
    ready ??= init({
      instantiateWasm(
        imports: WebAssembly.Imports,
        receive: (instance: WebAssembly.Instance) => void,
      ) {
        const instance = new WebAssembly.Instance(wasm, imports);
        receive(instance);
        return instance.exports;
      },
    });
    await ready;
    const decoded = await decode(bytes);
    if (
      decoded.width !== width ||
      decoded.height !== height ||
      decoded.data.length !== width * height * 4
    )
      throw invalid();
  } catch {
    throw invalid();
  }
  return { width, height };
}
