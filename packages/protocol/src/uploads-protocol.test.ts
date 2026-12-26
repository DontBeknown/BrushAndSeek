import { expect, it } from 'vitest';
import { pictureSchema } from './index';
it('16: upload manifests accept only private scoped paths and bounded dimensions', () => {
  const picture = {
    slot: 1,
    kind: 'upload',
    url: '/api/v1/rooms/TESTROOM/matches/m1/pictures/1?v=version',
    width: 32,
    height: 24,
  };
  expect(pictureSchema.parse(picture)).toEqual(picture);
  for (const changes of [
    { width: 1601 },
    { url: 'https://example.test/image.webp' },
    { kind: 'preset' },
  ])
    expect(pictureSchema.safeParse({ ...picture, ...changes }).success).toBe(
      false,
    );
});
