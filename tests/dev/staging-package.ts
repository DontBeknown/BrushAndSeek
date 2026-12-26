import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import ts from 'typescript';

const path = 'apps/worker/wrangler.staging.jsonc';
const parsed = ts.parseConfigFileTextToJson(path, readFileSync(path, 'utf8'));
assert.equal(parsed.error, undefined);
const config = parsed.config;
assert.equal(config.name, 'brush-and-seek-staging');
assert.equal(config.main, 'src/staging.ts');
assert.equal(config.workers_dev, true);
assert.equal(config.preview_urls, false);
assert.equal(config.route, undefined);
assert.equal(config.routes, undefined);
assert.equal(config.assets.run_worker_first, true);
assert.equal(config.assets.directory, '../web/dist');
assert.equal(
  config.vars.ALLOWED_ORIGIN,
  'https://brush-and-seek-staging.enezor0612.workers.dev',
);
assert.equal(config.vars.UPLOADS_ENABLED, 'false');
assert.equal(config.vars.STARTS_ENABLED, 'false');
for (const [key, limit] of Object.entries({
  PLAYER_CAP: 12,
  DAILY_WRITES: 100000,
  DAILY_REQUESTS: 100000,
  DAILY_DURATION: 13000,
  ROOM_CREATION_LIMIT: 5,
  SOURCE_ATTEMPT_LIMIT: 30,
})) {
  const value = config.vars[key];
  assert.ok(
    typeof value === 'string' &&
      /^[1-9]\d*$/.test(value) &&
      Number(value) <= limit,
    key,
  );
}
assert.deepEqual(config.durable_objects.bindings, [
  { name: 'ROOMS', class_name: 'RoomObject' },
  { name: 'ADMISSION', class_name: 'AdmissionCoordinator' },
]);
for (const { class_name } of config.durable_objects.bindings)
  assert.deepEqual(config.exports[class_name], {
    type: 'durable-object',
    storage: 'sqlite',
  });

const root = 'apps/web/dist';
const digest = createHash('sha256');
const files = readdirSync(root, { recursive: true, withFileTypes: true })
  .filter((file) => file.isFile())
  .map((file) => (file.parentPath + '/' + file.name).replaceAll('\\', '/'))
  .sort();
assert.ok(files.includes(root + '/index.html'));
for (const file of files) {
  digest.update(file + '\0');
  digest.update(createHash('sha256').update(readFileSync(file)).digest());
}
console.log(
  'Source HEAD',
  execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
);
console.log('Browser SHA-256', digest.digest('hex'));
