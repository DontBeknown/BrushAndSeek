import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';

function configuration(args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      target: { type: 'string' },
      players: { type: 'string' },
      cap: { type: 'string' },
      'room-size': { type: 'string' },
      seconds: { type: 'string' },
      'request-budget': { type: 'string' },
      'stop-file': { type: 'string' },
      'ack-staging': { type: 'boolean' },
      'dry-run': { type: 'boolean' },
    },
  });
  assert(
    values['ack-staging'],
    'Confirm the target is controlled staging with --ack-staging.',
  );
  const target = new URL(values.target ?? '');
  assert(
    target.protocol === 'https:' &&
      !target.username &&
      !target.password &&
      target.pathname === '/' &&
      !target.search &&
      !target.hash &&
      !['localhost', '127.0.0.1', '::1'].includes(target.hostname),
    'Provide a controlled staging HTTPS origin.',
  );
  function integer(
    key: 'players' | 'cap' | 'room-size' | 'seconds' | 'request-budget',
  ) {
    const n = Number(values[key]);
    assert(
      Number.isSafeInteger(n) && n > 0,
      'Provide a positive integer --' + key,
    );
    return n;
  }
  const players = integer('players'),
    cap = integer('cap'),
    size = integer('room-size'),
    seconds = integer('seconds'),
    budget = integer('request-budget');
  assert(
    (size === 2 || size === 6) &&
      players % size === 0 &&
      players <= cap &&
      cap <= 90,
    'Use complete 2/6-seat rooms within the explicitly allowed cap (maximum 90).',
  );
  assert(
    seconds <= (players > 60 ? 300 : 900),
    'Run at most 900 seconds, or 300 above 60 players.',
  );
  const estimatedRequests = players * (seconds * 2 + 200);
  assert(
    estimatedRequests < budget * 0.8,
    'Insufficient request budget including overhead and 20% stop headroom.',
  );
  assert(
    values['stop-file']?.trim(),
    'Provide --stop-file; creating this file stops the run.',
  );
  const stopFile = resolve(values['stop-file']!);
  assert(!existsSync(stopFile), 'Stop file already exists; no run started.');
  return {
    target: target.origin,
    players,
    cap,
    size: size as 2 | 6,
    seconds,
    budget,
    estimatedRequests,
    stopFile,
    dryRun: values['dry-run'] === true,
  };
}

function selfTest() {
  const good = [
    '--target',
    'https://staging.example.invalid',
    '--players',
    '12',
    '--cap',
    '12',
    '--room-size',
    '6',
    '--seconds',
    '900',
    '--request-budget',
    '40000',
    '--stop-file',
    '.wrangler/load-stop-self-test',
    '--ack-staging',
  ];
  assert.equal(configuration(good).players, 12);
  for (const flag of [
    '--target',
    '--cap',
    '--seconds',
    '--request-budget',
    '--stop-file',
    '--ack-staging',
  ]) {
    const i = good.indexOf(flag),
      bad = [...good];
    bad.splice(i, flag === '--ack-staging' ? 1 : 2);
    assert.throws(() => configuration(bad));
  }
  for (const [flag, value] of [
    ['--players', '13'],
    ['--room-size', '3'],
    ['--target', 'http://staging.example.invalid'],
    ['--request-budget', '100'],
    ['--cap', '6'],
    ['--seconds', '901'],
  ]) {
    const bad = [...good];
    bad[bad.indexOf(flag!) + 1] = value!;
    assert.throws(() => configuration(bad));
  }
  console.log('Load controls: 13 safety checks passed; no network requests.');
}

async function main() {
  if (process.argv.slice(2).includes('--self-test')) {
    selfTest();
    return;
  }
  const config = configuration(process.argv.slice(2));
  console.log(
    JSON.stringify({
      operation: 'load-plan',
      players: config.players,
      roomSize: config.size,
      seconds: config.seconds,
      estimatedRequests: config.estimatedRequests,
      budget: config.budget,
      dryRun: config.dryRun,
    }),
  );
  if (config.dryRun) return;
  const { playtest } = await import('../e2e/helpers/playtest.ts');
  const browser = await chromium.launch();
  let reason = '',
    requests = 0,
    messages = 0,
    unanswered = 0;
  const guessMs: number[] = [];
  const rejections: Record<string, number> = {};
  const startedAt = Date.now();
  const stop = (why: string) => {
    if (!reason) {
      reason = why;
      void browser.close().catch(() => {});
    }
  };
  const interrupt = () => stop('manual-stop');
  process.once('SIGINT', interrupt);
  process.once('SIGTERM', interrupt);
  const monitor = setInterval(() => {
    if (existsSync(config.stopFile)) stop('stop-file');
    else if (Date.now() - startedAt >= config.seconds * 1000) stop('duration');
  }, 250);
  try {
    await Promise.all(
      Array.from({ length: config.players / config.size }, () =>
        playtest(browser, config.target, config.size, {
          repeat: true,
          rejection: (code) => {
            rejections[code] = (rejections[code] ?? 0) + 1;
          },
          guess: (ms) => {
            if (ms === null) unanswered++;
            else guessMs.push(ms);
          },
          record: (kind) => {
            if (kind === 'request') requests++;
            else messages++;
            if (requests + messages / 20 >= config.budget * 0.8) stop('budget');
          },
        }).catch(() => stop('scenario-failed')),
      ),
    );
  } catch {
    if (!reason) {
      reason = 'scenario-failed';
      process.exitCode = 1;
    }
  } finally {
    clearInterval(monitor);
    process.removeListener('SIGINT', interrupt);
    process.removeListener('SIGTERM', interrupt);
    await browser.close();
    guessMs.sort((a, b) => a - b);
    console.log(
      JSON.stringify({
        operation: 'load-stop',
        reason,
        elapsedMs: Date.now() - startedAt,
        requests,
        messages,
        observedRequestEquivalents: requests + messages / 20,
        guessSamples: guessMs.length,
        guessWireMedianMs: guessMs[Math.ceil(guessMs.length * 0.5) - 1] ?? null,
        guessWireP95Ms: guessMs[Math.ceil(guessMs.length * 0.95) - 1] ?? null,
        unanswered,
        rejections,
      }),
    );
  }
  if (reason !== 'duration' || unanswered || Object.keys(rejections).length)
    process.exitCode = 1;
}
main().catch(() => {
  console.error(
    'Load controls rejected the run. Check required staging origin, cap, layout, duration, request budget and absent stop-file.',
  );
  process.exitCode = 1;
});
