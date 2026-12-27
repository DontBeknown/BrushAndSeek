import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { env } from 'cloudflare:test';
import { expect, it, vi } from 'vitest';
import staging from '../src/staging';

const origin = env.ALLOWED_ORIGIN;

it.each(['/', '/api/v1/config', '/api/v1/rooms/TESTROOM/socket'])(
  '21: staging denies unauthenticated access to %s even with a spoofed header',
  async (path) => {
    const response = await staging.fetch(
      new Request(origin + path, {
        headers: { 'Cf-Access-Jwt-Assertion': 'spoofed' },
      }),
      env,
    );
    expect(response.status).toBe(403);
  },
);

it('22: only a valid Access token for this app and origin reaches the game', async () => {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const jwk = await exportJWK(publicKey);
  const issuer = 'https://lively-dawn-e7c5.cloudflareaccess.com';
  const audience =
    'd18c548523701b1283b4029e5eccf4e61616a49aca968a8d01b90fa4a727b0ca';
  const certs = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (url) => {
      expect(String(url)).toBe(issuer + '/cdn-cgi/access/certs');
      return Response.json({ keys: [{ ...jwk, kid: 'test' }] });
    });
  try {
    const sign = (aud: string, exp = '1h') =>
      new SignJWT({})
        .setProtectedHeader({ alg: 'RS256', kid: 'test' })
        .setIssuer(issuer)
        .setAudience(aud)
        .setExpirationTime(exp)
        .sign(privateKey);
    const config = (token: string, host: string = origin) =>
      staging.fetch(
        new Request(host + '/api/v1/config', {
          headers: { 'Cf-Access-Jwt-Assertion': token },
        }),
        env,
      );
    const token = await sign(audience);
    expect(await (await config(token)).json()).toEqual({
      uploadsEnabled: false,
    });
    expect((await config(token, 'https://preview.invalid')).status).toBe(403);
    expect((await config(await sign('other'))).status).toBe(403);
    expect((await config(await sign(audience, '-1h'))).status).toBe(403);
  } finally {
    certs.mockRestore();
  }
});
