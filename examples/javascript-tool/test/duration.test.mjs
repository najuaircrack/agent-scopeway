import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseDuration } from '../src/duration.mjs';

test('compound durations preserve measured zero and units', () => {
  assert.equal(parseDuration('1h30m5s'), 5405);
  assert.equal(parseDuration('0s'), 0);
  assert.equal(parseDuration('90m'), 5400);
});

test('empty, reordered, negative, partial, and overflowing input is rejected', () => {
  for (const input of ['', '30m1h', '-1s', '2hextra', '1.5m', '9007199254740992s']) assert.throws(() => parseDuration(input));
});

test('CLI reports rejected input with a failing exit code', () => {
  const cli = new URL('../src/cli.mjs', import.meta.url);
  const result = spawnSync(process.execPath, [fileURLToPath(cli), 'invalid'], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /hours, minutes, and seconds/);
});
