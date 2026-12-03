import test from 'node:test';
import assert from 'node:assert/strict';
import { listJobs } from '../src/jobs.mjs';

test('normal listing returns the newest first page and overall count', () => {
  const jobs = [
    { id: 'a', title: 'Build', status: 'done', createdAt: '2026-01-01T00:00:00Z' },
    { id: 'b', title: 'Backup', status: 'running', createdAt: '2026-01-03T00:00:00Z' },
    { id: 'c', title: 'Export', status: 'pending', createdAt: '2026-01-02T00:00:00Z' }
  ];
  const result = listJobs(jobs, { pageSize: 2 });
  assert.deepEqual(result.items.map(job => job.id), ['b', 'c']);
  assert.equal(result.total, 3);
});
