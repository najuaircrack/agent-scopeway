import test from 'node:test';
import assert from 'node:assert/strict';
import { renderQueue } from '../src/view.mjs';

test('normal output contains the page and job title', () => {
  const html = renderQueue({ jobs: [{ id: 'build', title: 'Build package' }] });
  assert.match(html, /<main[\s>]/);
  assert.match(html, /Job queue/);
  assert.match(html, /Build package/);
});
