import { HttpError } from './http';

export const IDLE_LIFETIME_MS = 30 * 60 * 1000;
export const ABSOLUTE_LIFETIME_MS = 6 * 60 * 60 * 1000;
export const IDLE_WARNING_MS = 2 * 60 * 1000;
export const ABSOLUTE_WARNING_MS = 10 * 60 * 1000;

export function guestToken(request: Request): string | null {
  const values = (request.headers.get('Cookie') ?? '')
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.startsWith('guest='));
  if (values.length === 0) return null;
  const value = values[0]?.slice('guest='.length);
  if (values.length !== 1 || !value || !/^[a-f0-9]{64}$/.test(value))
    throw new HttpError(401, 'FORBIDDEN', 'This guest session is invalid.');
  return value;
}

export function createToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

export async function tokenDigest(token: string): Promise<string> {
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(token),
  );
  return Array.from(new Uint8Array(bytes), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

export function guestCookie(roomId: string, token: string): string {
  return `guest=${token}; Path=/api/v1/rooms/${roomId}; Secure; HttpOnly; SameSite=Strict`;
}
