import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import test from 'node:test';
import { visual } from '../src/visual.mjs';
import { ensure, packageRoot, safePath, writeAtomic } from '../src/lib.mjs';

test('Chromium detects changed pages and writes a PNG diff without replacing approved images', async t => {
  const parent = safePath(packageRoot(), '.work');
  ensure(parent);
  const root = fs.mkdtempSync(path.join(parent, 'visual-test-'));
  let color = 'red';
  const server = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html');
    res.end('<body style="background:' + color + '"><main></main></body>');
  });
  t.after(() => {
    server.close();
    fs.rmSync(root, { recursive: true, force: true });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  const scene = { id: 'panel', url, width: 320, height: 200, ready: 'body' };
  writeAtomic(root, '.scopeway/visual.json', { scenes: [scene] });
  assert.equal((await visual(root)).results[0].mismatch, 'missing-baseline');
  assert.equal((await visual(root, { update: true })).passed, true);
  assert.equal((await visual(root)).passed, true);
  color = 'blue';
  const changed = await visual(root);
  assert.equal(changed.passed, false);
  assert.equal(changed.results[0].ratio, 1);
  assert.ok(fs.statSync(safePath(root, changed.results[0].diff)).size > 0);
  writeAtomic(root, '.scopeway/visual.json', { scenes: [{ id: 'panel', png: changed.results[0].actual }] });
  assert.equal((await visual(root)).passed, false);
});
