import { createExecutionContext, env } from 'cloudflare:test';
import { expect, it } from 'vitest';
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
      createExecutionContext(),
    );
    expect(response.status).toBe(403);
  },
);

it('21: an authenticated tester reaches only the configured staging origin', async () => {
  const ctx = createExecutionContext();
  Object.defineProperty(ctx, 'access', { value: { aud: 'tester-policy' } });
  const config = await staging.fetch(
    new Request(origin + '/api/v1/config'),
    env,
    ctx,
  );
  expect(await config.json()).toEqual({ uploadsEnabled: false });
  const preview = await staging.fetch(
    new Request('https://preview.invalid/api/v1/config'),
    env,
    ctx,
  );
  expect(preview.status).toBe(403);
});
