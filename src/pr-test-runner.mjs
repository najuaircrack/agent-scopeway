import fs from 'node:fs';
import path from 'node:path';
import { run } from 'node:test';

const targets = JSON.parse(fs.readFileSync(0, 'utf8'));
const files = [...new Set(targets.map(target => path.resolve(target.file)))];
const key = (file, name) => JSON.stringify([file, name]);
const outcomes = new Map(targets.map(({ file, name }) => [key(file, name), 'missing']));
let complete = false;
let suitePassed = true;

for await (const { type, data } of run({ files, concurrency: false })) {
  if (type === 'test:plan' && data.file === undefined && data.nesting === 0) complete = true;
  if (!['test:pass', 'test:fail'].includes(type)) continue;
  const skipped = data.skip !== undefined && data.skip !== false;
  const todo = data.todo !== undefined && data.todo !== false;
  const status = skipped || todo ? 'skipped' : type === 'test:pass' ? 'passed' : 'failed';
  if (status === 'failed') suitePassed = false;
  if (!data.file || data.details?.type === 'suite') continue;
  // Node can emit a file-level failure in addition to named test events.
  if (data.name === data.file && data.nesting === 0) continue;
  const file = path.relative(process.cwd(), data.file).split(path.sep).join('/');
  const id = key(file, data.name);
  if (!outcomes.has(id)) continue;
  outcomes.set(id, outcomes.get(id) === 'missing' ? status : 'ambiguous');
}

process.stdout.write(JSON.stringify({
  suitePassed: complete ? suitePassed : null,
  tests: targets.map(target => ({ ...target, status: outcomes.get(key(target.file, target.name)) }))
}));
