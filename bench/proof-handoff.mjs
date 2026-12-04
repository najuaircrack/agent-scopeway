import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execute } from '../src/commands.mjs';
import { createConfig, saveConfig } from '../src/config.mjs';
import { packageRoot, safePath, writeAtomic } from '../src/lib.mjs';

const toolkit = packageRoot();
const scratch = safePath(toolkit, '.work/scopeway/benchmarks/proof-handoff');
fs.mkdirSync(scratch, { recursive: true });
const root = fs.mkdtempSync(path.join(scratch, 'run-'));
const source = 'src/capacity.mjs';
const data = 'data/capacity.json';
const test = 'test/capacity.test.mjs';
const inputFiles = [source, data, test];
const contract = 'Allow integer attendance from zero up to the current published room capacity.';
const nextAction = 'Run the capacity check against the current policy data.';
writeAtomic(root, 'package.json', { name: 'handoff-proof-fixture', private: true, scripts: { test: 'node --test' } });
writeAtomic(root, data, { limit: 12 });
writeAtomic(root, source, 'export function allows(count, capacity) { return Number.isInteger(count) && count >= 0 && count <= capacity; }\n');
writeAtomic(root, test, `import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { allows } from '../src/capacity.mjs';
test('honors the published capacity', () => {
  const { limit } = JSON.parse(readFileSync(new URL('../data/capacity.json', import.meta.url)));
  for (const allowed of [0, limit]) assert.equal(allows(allowed, limit), true);
  for (const denied of [-1, limit + 1, '2']) assert.equal(allows(denied, limit), false);
});
`);
const config = createConfig(root);
config.commands.capacity = { executable: 'npm', args: ['test'], cwd: '.', inputs: [...inputFiles, '.scopeway/config.json'] };
config.commands.unrelated = { executable: 'node', args: ['--version'], cwd: '.', inputs: ['.scopeway/config.json'] };
saveConfig(root, config);

const invoke = (script, args, payload) => execute(process.execPath, [script, ...args], {
  cwd: root, input: payload === undefined ? undefined : JSON.stringify(payload), timeoutMs: 45000
});
const installed = await invoke(path.join(toolkit, 'bin/scopeway.mjs'), ['init']);
assert.equal(installed.exitCode, 0, installed.errorOutput);
const request = (args, payload) => invoke('tools/scopeway.mjs', args, payload);
async function successful(args, payload) {
  const result = await request(args, payload);
  assert.equal(result.exitCode, 0, result.output + result.errorOutput);
  return JSON.parse(result.output);
}

const task = 'room-capacity';
const criterion = { id: 'Capacity', outcome: contract, proof: { commands: ['capacity'], inputs: inputFiles } };
let revision = (await successful(['task', 'start', '-', '--actor', 'first-pass', '--expect', '0'], {
  id: task, title: 'Verify the room capacity rule', authorization: 'Synthetic handoff experiment',
  owns: [source], nextAction, criteria: [criterion]
})).revision;
let actor = 'first-pass';
const mutate = async (action, payload) => {
  const args = ['task', action, task, ...(payload ? ['-'] : []), '--actor', actor, '--expect', String(revision)];
  revision = (await successful(args, payload)).revision;
};
const closeTask = () => request(['task', 'complete', task, '--actor', actor, '--expect', String(revision)]);
const proofStatus = async () => {
  const result = await request(['task', 'verify', task]);
  assert([0, 1].includes(result.exitCode), result.errorOutput);
  const report = JSON.parse(result.output);
  assert.equal(result.exitCode === 0, report.passed);
  return report;
};
const ordinaryCheck = () => execute('npm', ['test'], { cwd: root, timeoutMs: 30000 });
const submit = receipt => mutate('submit', {
  summary: 'Review the published room capacity rule.', nextAction, changedFiles: [source],
  criteria: [{ id: criterion.id, status: 'passed', evidence: 'The submitted check is marked passing.' }],
  checks: [{ command: 'npm test', cwd: '.', outcome: 'Reported passing test run', exitCode: 0, criteria: [criterion.id], ...(receipt ? { receipt } : {}) }],
  review: { actor, method: 'local', evidence: 'Examined the declared capacity behavior.' }
});
const cases = [];
const record = (id, expected, details) => cases.push({ id, expected, ...details });

await mutate('claim');
await mutate('handoff', { summary: 'Keep the room capacity contract', reason: 'Start a second simulated work session', nextAction });
const resumed = (await successful(['resume', task, '--full'])).task;
record('contract-survives-handoff', 'Keep the instruction, proof binding and next action', {
  passed: resumed.criteria.some(item => item.id === criterion.id && item.outcome === contract &&
    JSON.stringify(item.proof) === JSON.stringify(criterion.proof)) && resumed.nextAction === nextAction
});
actor = 'second-pass';
await mutate('claim');

const green = await ordinaryCheck();
assert.equal(green.exitCode, 0, green.output + green.errorOutput);
await submit();
let proof = await proofStatus();
record('missing-proof', 'Refuse completion with a green ordinary test and no cited receipt', {
  passed: !proof.passed && (await closeTask()).exitCode === 1,
  ordinaryExit: green.exitCode, observation: proof.proofs[0].reason
});

const unrelated = await successful(['run', 'unrelated']);
await submit(unrelated.receipt);
proof = await proofStatus();
record('unrelated-proof', 'Refuse a passing receipt for another registered command', {
  passed: !proof.passed && (await closeTask()).exitCode === 1, observation: proof.proofs[0].reason
});

const bound = await successful(['run', 'capacity']);
await submit(bound.receipt);
proof = await proofStatus();
record('current-proof', 'Accept the current bound run during review after handoff', { passed: proof.passed });

writeAtomic(root, data, { limit: 18 });
const currentGreen = await ordinaryCheck();
assert.equal(currentGreen.exitCode, 0, currentGreen.output + currentGreen.errorOutput);
proof = await proofStatus();
record('stale-data-proof', 'Refuse completion after an input changed even though the ordinary test still passes', {
  passed: !proof.passed && /stale/i.test(proof.proofs[0].reason) && (await closeTask()).exitCode === 1,
  ordinaryExit: currentGreen.exitCode, observation: proof.proofs[0].reason
});

const fresh = await successful(['run', 'capacity']);
await submit(fresh.receipt);
proof = await proofStatus();
const completed = await closeTask();
record('recovery', 'Accept a new bound run and finish the task', {
  passed: proof.passed && completed.exitCode === 0 && JSON.parse(completed.output).state === 'done'
});

const result = { schemaVersion: 1, kind: 'local-handoff-controls', passed: cases.filter(item => item.passed).length, total: cases.length, cases };
writeAtomic(root, 'observations.json', result);
console.log(JSON.stringify(result, null, 2));
if (result.passed !== result.total) process.exitCode = 1;
