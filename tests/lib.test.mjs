import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { safePath, writeAtomic, readJson, withLock, snapshot, overlaps, parseFlags, bounded } from '../src/lib.mjs';

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scopeway-lib-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test('paths reject traversal, absolute input, reserved names and linked directories', t => {
  const root = fixture(t);
  for (const candidate of ['../outside', 'a/../../outside', 'C:/outside', '/outside', 'a/con.txt', 'x/thing.']) assert.throws(() => safePath(root, candidate));
  const relative = 'packages/module/src/file.js';
  assert.equal(safePath(root, relative), path.join(fs.realpathSync(root), relative));
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'scopeway-outside-'));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  fs.symlinkSync(outside, path.join(root, 'linked'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => safePath(root, 'linked/secret'), /Linked/);
});

test('atomic updates and cooperative locks preserve old data on failed mutations', t => {
  const root = fixture(t);
  writeAtomic(root, 'state/record.json', { revision: 1 });
  assert.throws(() => withLock(root, 'test', () => { withLock(root, 'test', () => {}); }), /Busy lock/);
  assert.equal(readJson(root, 'state/record.json').revision, 1);
  assert.equal(fs.existsSync(path.join(root, '.work/scopeway/locks/test')), false);
  withLock(root, 'test', () => writeAtomic(root, 'state/record.json', { revision: 2 }));
  assert.equal(readJson(root, 'state/record.json').revision, 2);
  assert.equal(snapshot(root, ['missing.js'])['missing.js'], null);
});

test('claims distinguish siblings and cover directory descendants', () => {
  assert.equal(overlaps('src/', 'src/file.js'), true);
  assert.equal(overlaps('src/file.js', 'src/file.js'), true);
  assert.equal(overlaps('src/', 'src-other/file.js'), false);
  assert.deepEqual(parseFlags(['--dry-run','init','--root','some path']).positionals, ['init']);
  assert.throws(() => bounded({ text: 'a'.repeat(1100) }, 1000), /exceeds/);
});
