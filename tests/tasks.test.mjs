import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { getTask, listTasks, mutateTask, resumeTask } from '../src/tasks.mjs';
import { createConfig, saveConfig } from '../src/config.mjs';
import { recoverLock } from '../src/lib.mjs';

const taskModule = pathToFileURL(fileURLToPath(new URL('../src/tasks.mjs', import.meta.url))).href;
const libraryModule = pathToFileURL(fileURLToPath(new URL('../src/lib.mjs', import.meta.url))).href;

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scopeway-tasks-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'src'), { recursive: true });
  fs.writeFileSync(path.join(root, 'src/value.mjs'), 'export const value = 1;\n');
  return root;
}

function spec(taskId = 'repair', extra = {}) {
  return {
    id: taskId, title: 'Repair bounded value handling', objective: 'Keep invalid values from changing state',
    authorization: 'Current user request for local implementation', parentObjective: 'Deliver the complete reusable workflow',
    scope: 'The value module and its affected contract', currentMilestone: 'Task state', releaseOrder: ['Task state', 'Installation', 'Measured comparison'],
    nextParentMilestone: 'Installation', owns: ['src/'], resources: ['build:unit'],
    criteria: [{ id: 'C1', outcome: 'Invalid values fail without a mutation' }, { id: 'C2', outcome: 'Valid values preserve their meaning' }],
    nextAction: 'Claim the task and reproduce an invalid input.', ...extra
  };
}

function start(root, taskId = 'repair', extra = {}) {
  return mutateTask(root, 'start', taskId, spec(taskId, extra), { actor: 'owner', expect: 0 });
}

function change(root, action, payload = {}, { taskId = 'repair', actor = 'owner', expect = getTask(root, taskId).revision } = {}) {
  return mutateTask(root, action, taskId, payload, { actor, expect });
}

function submission(extra = {}) {
  return {
    summary: 'Invalid inputs now fail before mutation', changedFiles: ['src/value.mjs'],
    criteria: [{ id: 'C1', status: 'passed', evidence: 'Invalid input returns an error and preserves state' }, { id: 'C2', status: 'passed', evidence: 'Valid input round trip preserves the value' }],
    checks: [{ command: 'node --test tests/value.test.mjs', cwd: '.', exitCode: 0, outcome: 'The invalid and valid behavior checks pass', criteria: ['C1', 'C2'] }],
    review: { actor: 'owner', method: 'solo', evidence: 'Reviewed the actual diff, caller and failure paths' }, limitations: [],
    nextAction: 'Complete the verified local change.', ...extra
  };
}

function taskBytes(root, taskId = 'repair') {
  return fs.readFileSync(path.join(root, 'docs/agent/tasks', `${taskId}.json`));
}

test('start, submit and complete retain the contract and immutable history', t => {
  const root = fixture(t);
  assert.deepEqual(listTasks(root), []);
  assert.equal(start(root).revision, 1);
  assert.equal(change(root, 'claim').state, 'active');
  const reviewed = change(root, 'submit', submission());
  assert.equal(reviewed.owner, 'owner');
  assert.equal(reviewed.submission.inputSnapshots['.scopeway/config.json'], null);
  const finished = change(root, 'complete');
  assert.equal(finished.state, 'done');
  assert.equal(finished.owner, null);
  assert.equal(finished.parentObjective, 'Deliver the complete reusable workflow');
  assert.equal(finished.history.length, finished.revision);
  assert.deepEqual(finished.criteria.map(item => item.status), ['passed', 'passed']);
  assert.throws(() => change(root, 'note', { summary: 'Overwrite history', nextAction: 'No action' }), /immutable/);
  assert.equal(listTasks(root, { state: 'done' })[0].id, 'repair');
});

test('stale and malformed mutations leave exact record bytes unchanged', t => {
  const root = fixture(t);
  start(root); change(root, 'claim');
  const before = taskBytes(root);
  assert.throws(() => change(root, 'note', { summary: 'Stale', nextAction: 'Continue' }, { expect: 1 }), /Stale/);
  assert.throws(() => mutateTask(root, 'note', 'repair', { summary: 'Missing revision', nextAction: 'Continue' }), /expected revision/);
  assert.throws(() => change(root, 'submit', submission({ criteria: [submission().criteria[0]] })), /every criterion/);
  assert.throws(() => change(root, 'submit', submission({ criteria: [submission().criteria[0], submission().criteria[0]] })), /every criterion/);
  assert.throws(() => change(root, 'submit', submission({ criteria: [{ id: 'C9', status: 'passed', evidence: 'Unknown' }] })), /criterion/);
  assert.deepEqual(taskBytes(root), before);
});

test('claims detect directory and shared-resource conflicts while permitting independent work', t => {
  const root = fixture(t);
  start(root); change(root, 'claim');
  start(root, 'overlap', { owns: ['src/value.mjs'], resources: [] });
  assert.throws(() => change(root, 'claim', {}, { taskId: 'overlap', actor: 'second' }), /Ownership conflict/);
  start(root, 'resource', { owns: ['docs/guide.md'], resources: ['build:unit'] });
  assert.throws(() => change(root, 'claim', {}, { taskId: 'resource', actor: 'second' }), /Resource conflict/);
  start(root, 'independent', { owns: ['docs/guide.md'], resources: [] });
  assert.equal(change(root, 'claim', {}, { taskId: 'independent', actor: 'second' }).state, 'active');
  assert.throws(() => change(root, 'note', { summary: 'Intrude', nextAction: 'Continue' }, { actor: 'second' }), /not held/);
  change(root, 'handoff', { summary: 'Writer stopped', reason: 'Transfer the bounded change', nextAction: 'Inspect the current diff and claim the task.' });
  assert.equal(change(root, 'claim', {}, { taskId: 'overlap', actor: 'second' }).state, 'active');
});

test('required dependency completion gates claim and cancelled work is not a passed dependency', t => {
  const root = fixture(t);
  start(root, 'dependency', { owns: [], resources: [] });
  start(root, 'dependent', { dependsOn: ['dependency'] });
  assert.throws(() => change(root, 'claim', {}, { taskId: 'dependent' }), /Dependency is unfinished/);
  change(root, 'claim', {}, { taskId: 'dependency' });
  change(root, 'submit', submission({ changedFiles: [] }), { taskId: 'dependency' });
  change(root, 'complete', {}, { taskId: 'dependency' });
  assert.equal(change(root, 'claim', {}, { taskId: 'dependent' }).state, 'active');
  assert.throws(() => start(root, 'cycle', { dependsOn: ['cycle'] }), /itself/);
});

test('associated failures invalidate passed claims and unexecuted checks prevent completion', t => {
  const root = fixture(t);
  start(root); change(root, 'claim');
  const failed = change(root, 'submit', submission({ checks: [{ command: 'node tests/value.mjs', cwd: '.', exitCode: 1, outcome: 'The invalid value mutated state', criteria: ['C1'] }] }));
  assert.equal(failed.criteria[0].status, 'unmet');
  assert.equal(failed.criteria[1].status, 'passed');
  assert.equal(failed.submission.criteria[0].reportedStatus, 'passed');
  assert.throws(() => change(root, 'complete'), /unfinished/);
  change(root, 'submit', submission({ checks: [{ command: 'node tests/value.mjs', cwd: '.', exitCode: 1, outcome: 'Unassociated required check failed' }] }));
  assert.throws(() => change(root, 'complete'), /checks are failed/);
  change(root, 'submit', submission({ checks: [{ command: 'node tests/value.mjs', cwd: '.', exitCode: null, status: 'not-run', outcome: 'The runtime is unavailable' }] }));
  assert.throws(() => change(root, 'complete'), /checks are failed/);
  assert.throws(() => change(root, 'submit', submission({ checks: [{ command: 'node tests/value.mjs', cwd: '.', exitCode: 1, status: 'passed', outcome: 'Pretend success' }] })), /zero/);
  change(root, 'submit', submission());
  assert.equal(change(root, 'complete').state, 'done');
  assert.equal(getTask(root, 'repair').history.filter(item => item.action === 'submit').length, 4);
});

test('file drift, deletion and transitive evidence input drift are checked at completion', t => {
  const root = fixture(t);
  fs.writeFileSync(path.join(root, 'src/dependency.mjs'), 'export const dependency = 1;\n');
  start(root); change(root, 'claim');
  change(root, 'submit', submission({ evidenceInputs: ['src/dependency.mjs'] }));
  fs.writeFileSync(path.join(root, 'src/dependency.mjs'), 'export const dependency = 2;\n');
  assert.throws(() => change(root, 'complete'), /Evidence inputs drifted/);
  change(root, 'submit', submission());
  fs.unlinkSync(path.join(root, 'src/value.mjs'));
  assert.throws(() => change(root, 'complete'), /Changed files drifted/);
  const deletion = change(root, 'submit', submission());
  assert.equal(deletion.submission.snapshots['src/value.mjs'], null);
  assert.equal(change(root, 'complete').state, 'done');
});

test('configuration drift invalidates submitted evidence', t => {
  const root = fixture(t);
  start(root); change(root, 'claim'); change(root, 'submit', submission());
  saveConfig(root, createConfig(root));
  assert.throws(() => change(root, 'complete'), /Evidence inputs drifted/);
  change(root, 'submit', submission());
  assert.equal(change(root, 'complete').state, 'done');
});

test('a newly protected evidence path is rejected before completion reads it', t => {
  const root = fixture(t);
  start(root); change(root, 'claim'); change(root, 'submit', submission());
  const config = createConfig(root); config.source.protectedPaths.push('src/'); saveConfig(root, config);
  assert.throws(() => change(root, 'complete'), /Protected reference/);
  assert.equal(getTask(root, 'repair').state, 'review');
});

test('amendment retains failed evidence, stable criteria and the next parent milestone', t => {
  const root = fixture(t);
  start(root); change(root, 'claim');
  change(root, 'submit', submission({ criteria: [{ id: 'C1', status: 'unmet', evidence: 'The failure still occurs' }, submission().criteria[1]] }));
  assert.throws(() => change(root, 'amend', { reason: 'Erase failure', authorization: 'Current user amendment', criteria: [spec().criteria[1]] }), /unclaimed/);
  change(root, 'handoff', { summary: 'Prepare authorized scope change', reason: 'User changed the release scope', nextAction: 'Apply the user amendment, then repair the valid path.' });
  const amended = change(root, 'amend', { reason: 'User moved the invalid case to a later milestone', authorization: 'Current explicit user amendment', criteria: [{ id: 'C2', outcome: spec().criteria[1].outcome }, { id: 'C3', outcome: 'A new accepted value is supported' }] });
  assert.equal(amended.criteria[0].id, 'C2');
  assert.equal(amended.criteria[0].status, 'passed');
  assert.equal(amended.criteria[1].status, 'pending');
  assert.equal(amended.amendments[0].priorCriteria[0].status, 'unmet');
  assert.equal(amended.amendments[0].priorContract.criteria[0].id, 'C1');
  assert.equal(amended.nextParentMilestone, 'Installation');
  assert.equal(amended.nextAction, 'Apply the user amendment, then repair the valid path.');
  assert.equal(amended.submission, null);
  assert.throws(() => change(root, 'amend', { reason: 'Unreferenced scope change' }), /authorization/);
  const beforeClaim = amended.nextAction;
  assert.equal(change(root, 'claim').nextAction, beforeClaim);
});

test('an amendment cannot omit a proof-bound criterion without authorizing proof removal', t => {
  const root = fixture(t);
  const proof = { commands: ['value-test'], inputs: ['src/value.mjs'] };
  const [first, second] = spec().criteria;
  start(root, 'repair', { criteria: [{ ...first, proof }, second] });
  const amend = { reason: 'Move the invalid case to separate work', authorization: 'User amended scope', criteria: [second] };
  assert.throws(() => change(root, 'amend', amend), /explicit allowProofRemoval/);
  assert.deepEqual(getTask(root, 'repair').criteria[0].proof, proof);
  const revised = change(root, 'amend', { ...amend, allowProofRemoval: true });
  assert.deepEqual(revised.criteria.map(item => item.id), [second.id]);
  assert.deepEqual(revised.amendments[0].priorCriteria[0].proof, proof);
});

test('compact resume retains every criterion and full resume restores all outcomes and amendments', t => {
  const root = fixture(t);
  const criteria = Array.from({ length: 120 }, (_, index) => ({ id: `C${index + 1}`, outcome: `Required distinct outcome ${index + 1}` }));
  start(root, 'large', { criteria });
  const compact = resumeTask(root, 'large');
  assert.equal(compact.task.criteria.length, criteria.length);
  assert.equal(compact.task.criteria[119].id, 'C120');
  assert.equal(Object.hasOwn(compact.task.criteria[0], 'outcome'), false);
  const full = resumeTask(root, 'large', { full: true });
  assert.equal(full.task.criteria[119].outcome, criteria[119].outcome);
  assert.deepEqual(full.task.releaseOrder, ['Task state', 'Installation', 'Measured comparison']);
  assert.equal(full.task.history[0].details.contract.criteria.length, criteria.length);
});

test('pause, cancellation and blockers retain unfinished acceptance without inferring authority', t => {
  const root = fixture(t);
  start(root); change(root, 'claim');
  assert.throws(() => change(root, 'block', { reason: 'A check failed', summary: 'Stop', nextAction: 'Wait' }), /concrete/);
  assert.throws(() => change(root, 'pause', { reason: 'Prefer to stop', summary: 'Stop', nextAction: 'Wait' }), /explicit user/);
  change(root, 'block', { reason: 'The input schema is missing', blockerType: 'missing-input', summary: 'Only the schema-dependent step is blocked', nextAction: 'Obtain the required schema; continue independent documentation.' });
  assert.equal(getTask(root, 'repair').criteria[0].status, 'pending');
  change(root, 'claim');
  const paused = change(root, 'pause', { reason: 'User requested pause', userRequested: true, authorization: 'Current user pause instruction', nextAction: 'Await the user resume instruction.' });
  assert.equal(paused.state, 'paused');
  assert.throws(() => change(root, 'claim'), /user resume/);
  change(root, 'claim', { userResume: true, authorization: 'Current user resume instruction' });
  const cancelled = change(root, 'cancel', { reason: 'User cancelled this scope', userRequested: true, authorization: 'Current user cancellation instruction', nextAction: 'No further implementation is authorized for this task.' });
  assert.equal(cancelled.state, 'cancelled');
  assert.equal(cancelled.criteria[0].status, 'pending');
  assert.throws(() => change(root, 'claim'), /immutable/);
});

test('protected, linked and out-of-ownership evidence is rejected without reading private content', t => {
  const root = fixture(t);
  const config = createConfig(root); config.source.protectedPaths.push('private/'); saveConfig(root, config);
  for (const owned of ['.git/config', 'secrets/key', '.env.local', 'credentials.json', '../outside', 'private/']) {
    assert.throws(() => start(root, 'protected', { owns: [owned] }), /Protected|Invalid|Unsafe/);
  }
  start(root); change(root, 'claim');
  assert.throws(() => change(root, 'submit', submission({ changedFiles: ['other/value.mjs'] })), /outside ownership/);
  assert.throws(() => change(root, 'submit', submission({ evidenceInputs: ['private/key'] })), /Protected/);
  assert.throws(() => change(root, 'submit', submission({ changedFiles: ['docs/agent/tasks/repair.json'] })), /managed/);
  fs.mkdirSync(path.join(root, 'target'));
  fs.symlinkSync(path.join(root, 'target'), path.join(root, 'linked'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => change(root, 'submit', submission({ evidenceInputs: ['linked/evidence.json'] })), /Linked/);
  change(root, 'note', { summary: 'Use safe evidence', nextAction: 'Continue verification.', checkpoint: { references: ['docs/guide.md', '.work/repair/check.json'] } });
});

test('parallel completion requires separate review and composed integration evidence', t => {
  const root = fixture(t);
  start(root, 'repair', { mode: 'parallel' }); change(root, 'claim');
  change(root, 'submit', submission());
  assert.throws(() => change(root, 'complete'), /different actor/);
  change(root, 'submit', submission({ review: { actor: 'reviewer', method: 'independent', evidence: 'Inspected producer and consumer together' } }));
  assert.throws(() => change(root, 'complete'), /integration evidence/);
  change(root, 'submit', submission({ review: { actor: 'reviewer', method: 'independent', evidence: 'Inspected producer and consumer together' }, integrationEvidence: 'The composed behavior check ran against all integrated source inputs' }));
  assert.equal(change(root, 'complete').state, 'done');
});

test('observations preserve unknown metrics, provenance and corrected prior values', t => {
  const root = fixture(t);
  start(root); change(root, 'claim');
  const observation = { caseId: 'value-repair', metric: 'model_tokens', value: null, source: 'host-usage-unavailable', evidence: 'No usage event was emitted' };
  change(root, 'note', { summary: 'Usage unavailable', nextAction: 'Continue correctness checks.', observations: [observation] });
  const current = change(root, 'note', { summary: 'Host supplied usage', nextAction: 'Submit correctness evidence.', observations: [{ ...observation, value: 123, source: 'host-usage', evidence: 'A later host usage receipt was available' }] });
  assert.equal(current.observations[0].value, null);
  assert.equal(current.observations[1].value, 123);
  assert.throws(() => change(root, 'note', { summary: 'Bad metric', nextAction: 'Continue', observations: [{ ...observation, value: -1 }] }), /nonnegative/);
});

test('concurrent processes cannot both commit the same expected revision', async t => {
  const root = fixture(t);
  start(root); change(root, 'claim');
  const script = `import { mutateTask } from ${JSON.stringify(taskModule)}; try { mutateTask(process.argv[1], 'note', 'repair', {summary: process.argv[2], nextAction: 'Continue the current acceptance'}, {actor: 'owner', expect: 2}); } catch(error) { console.error(error.message); process.exitCode = 1; }`;
  const run = marker => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', script, root, marker], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let stderr = ''; child.stderr.on('data', value => { stderr += value; });
    child.on('error', reject); child.on('close', code => resolve({ code, stderr }));
  });
  const results = await Promise.all([run('First candidate'), run('Second candidate')]);
  assert.deepEqual(results.map(item => item.code).sort(), [0, 1]);
  assert.match(results.find(item => item.code === 1).stderr, /Stale|Busy lock/);
  assert.equal(getTask(root, 'repair').revision, 3);
  assert.equal(getTask(root, 'repair').history.length, 3);
});

test('crash before atomic publication preserves prior bytes and requires stopped-owner recovery', t => {
  const root = fixture(t);
  start(root); change(root, 'claim');
  const before = taskBytes(root);
  const crash = `import fs from 'node:fs'; import {mutateTask} from ${JSON.stringify(taskModule)}; fs.renameSync = () => process.exit(17); mutateTask(process.argv[1], 'note', 'repair', {summary:'Interrupted update', nextAction:'Continue'}, {actor:'owner',expect:2});`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', crash, root], { encoding: 'utf8', windowsHide: true });
  assert.equal(result.status, 17, result.stderr);
  assert.deepEqual(taskBytes(root), before);
  assert.throws(() => change(root, 'note', { summary: 'Cannot race crash recovery', nextAction: 'Inspect stopped writer.' }), /Busy lock/);
  assert.throws(() => recoverLock(root, 'tasks', false), /owner-stopped/);
  recoverLock(root, 'tasks', true);
  assert.throws(() => change(root, 'recover', { reason: 'Writer interrupted', nextAction: 'Inspect staged evidence.' }, { actor: 'integrator' }), /previous writer stopped/);
  const recovered = change(root, 'recover', { reason: 'Confirmed crashed child stopped', ownerStopped: true, nextAction: 'Inspect staged evidence and claim the current contract.' }, { actor: 'integrator' });
  assert.equal(recovered.state, 'handoff');
  assert.equal(recovered.owner, null);
  assert.equal(recovered.criteria[0].id, 'C1');
  assert.equal(recovered.criteria[0].status, 'pending');
  assert.equal(fs.readdirSync(path.join(root, 'docs/agent/tasks')).some(name => name.endsWith('.tmp')), true);
});

test('live process lock recovery is refused even with a stopped-owner assertion', t => {
  const root = fixture(t);
  const script = `import {withLock,recoverLock} from ${JSON.stringify(libraryModule)}; withLock(process.argv[1], 'tasks', () => { try { recoverLock(process.argv[1], 'tasks', true); process.exitCode = 2; } catch(error) { if (!/alive/.test(error.message)) throw error; } });`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script, root], { encoding: 'utf8', windowsHide: true });
  assert.equal(result.status, 0, result.stderr);
});

test('unsupported schemas, oversized records and malformed histories fail without truncating acceptance', t => {
  const root = fixture(t);
  start(root);
  const record = getTask(root, 'repair');
  const file = path.join(root, 'docs/agent/tasks/repair.json');
  fs.writeFileSync(file, JSON.stringify({ ...record, schemaVersion: 99 }));
  assert.throws(() => getTask(root, 'repair'), /Unsupported/);
  fs.writeFileSync(file, JSON.stringify({ ...record, revision: 2 }));
  assert.throws(() => getTask(root, 'repair'), /history/);
  fs.writeFileSync(file, JSON.stringify({ ...record, state: 'done' }));
  assert.throws(() => getTask(root, 'repair'), /submission/);
  fs.writeFileSync(file, JSON.stringify(record));
  const config = createConfig(root); config.resources.maxTaskBytes = 1024; saveConfig(root, config);
  assert.throws(() => getTask(root, 'repair'), /bounded file/);
});
