import { env } from 'cloudflare:test';
import { expect, it } from 'vitest';
import staging from '../src/staging';

const origin = env.ALLOWED_ORIGIN;

it('22: guests can open staging without Cloudflare sign-in', async () => {
  const response = await staging.fetch(
    new Request(origin + '/api/v1/config'),
    env,
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ uploadsEnabled: false });
});

it('22: staging still rejects other hosts and cross-origin writes', async () => {
  const other = 'https://preview.invalid';
  const preview = await staging.fetch(new Request(other + '/'), env);
  expect(preview.status).toBe(403);
  const write = await staging.fetch(
    new Request(origin + '/api/v1/rooms', {
      method: 'POST',
      headers: { Origin: other },
    }),
    env,
  );
  expect(write.status).toBe(403);
});
