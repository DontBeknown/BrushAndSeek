import { expect, test } from '@playwright/test';
import { playtest } from './helpers/playtest';

test('18: both layouts combine paint, movement, transforms, transit, reconnect, find and rematch', async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(180000);
  const guesses: number[] = [];
  let unanswered = 0;
  await Promise.all(
    ([2, 6] as const).map((count) =>
      playtest(browser, baseURL!, count, {
        guess: (ms) => {
          if (ms === null) unanswered++;
          else guesses.push(ms);
        },
      }),
    ),
  );
  expect(unanswered).toBe(0);
  expect(guesses.length).toBe(7);
  guesses.sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      operation: 'local-playtest',
      layouts: [2, 6],
      guessSamples: guesses.length,
      guessWireMedianMs: guesses[3],
      guessWireP95Ms: guesses[6],
      unanswered,
    }),
  );
});
