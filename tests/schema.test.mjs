import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { createConfig, defaults, saveConfig, validateConfig } from '../src/config.mjs';
import { packageRoot } from '../src/lib.mjs';
import { schemaStructureErrors } from '../src/schema.mjs';

const root = packageRoot();
const schema = name => JSON.parse(fs.readFileSync(path.join(root, 'schemas', `${name}.schema.json`), 'utf8'));
const validator = value => addFormats(new Ajv2020({ strict: false, allErrors: true })).compile(value);
const taskValid = validator(schema('task'));

function fixture(t) {
  const parent = fs.realpathSync(os.tmpdir());
  const directory = fs.mkdtempSync(path.join(parent, 'scopeway-schema-'));
  t.after(() => {
    assert.equal(path.dirname(fs.realpathSync(directory)), parent);
    fs.rmSync(directory, { recursive: true, force: true });
  });
  fs.mkdirSync(path.join(directory, '.work'));
  fs.writeFileSync(path.join(directory, 'value.mjs'), 'export const value = 1;\n');
  fs.writeFileSync(path.join(directory, 'check.mjs'), "import assert from 'node:assert/strict'; import {value} from './value.mjs'; assert.equal(value, 1);\n");
  const config = createConfig(directory);
  config.commands.check = { executable: 'node', args: ['check.mjs'], cwd: '.', inputs: ['value.mjs', 'check.mjs', '.scopeway/config.json'] };
  saveConfig(directory, config);
  return directory;
}

function cli(directory, ...args) {
  const result = spawnSync(process.execPath, [path.join(root, 'bin/scopeway.mjs'), ...args, '--root', directory], { cwd: directory, encoding: 'utf8', windowsHide: true });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return JSON.parse(result.stdout);
}

function specFile(directory, file, value) {
  const relative = `.work/${file}.json`;
  fs.writeFileSync(path.join(directory, relative), JSON.stringify(value));
  return relative;
}

function current(directory, id) {
  const record = cli(directory, 'resume', id, '--full').task;
  assert.equal(taskValid(record), true, JSON.stringify(taskValid.errors));
  return record;
}

function change(directory, id, action, payload) {
  const before = current(directory, id);
  const args = ['task', action, id];
  if (payload) args.push(specFile(directory, 'payload', payload));
  cli(directory, ...args, '--actor', 'schema-review', '--expect', String(before.revision));
  return current(directory, id);
}

test('published schemas compile as draft 2020-12 and retain resolvable local structure', () => {
  for (const file of fs.readdirSync(path.join(root, 'schemas')).filter(file => file.endsWith('.schema.json'))) {
    const value = JSON.parse(fs.readFileSync(path.join(root, 'schemas', file), 'utf8'));
    assert.deepEqual(schemaStructureErrors(value), [], file);
    assert.doesNotThrow(() => validator(value), file);
  }
});

test('task schema accepts CLI lifecycle records, amendments, observations and executed proof', t => {
  const directory = fixture(t);
  const id = 'schema-proof';
  const spec = { id, title: 'Validate current value', authorization: 'Synthetic schema regression fixture', owns: ['value.mjs'], criteria: [{ id: 'C1', outcome: 'The value remains one', proof: { commands: ['check'], inputs: ['value.mjs', 'check.mjs'] } }], nextAction: 'Run the value check.' };
  cli(directory, 'task', 'start', specFile(directory, 'spec', spec), '--actor', 'schema-review', '--expect', '0');
  assert.equal(current(directory, id).submission, null);
  assert.equal(change(directory, id, 'claim').submission, null);
  change(directory, id, 'note', { summary: 'Retain an unknown observation', observations: [{ caseId: 'unknown-cost', metric: 'elapsed_ms', value: null, source: 'fixture', evidence: 'No measurement was made' }], checkpoint: { decisions: 'Keep the existing contract', references: ['value.mjs'] }, nextAction: 'Inspect missing proof.' });
  const submission = receipt => ({ summary: 'Review value behavior', changedFiles: ['value.mjs'], criteria: [{ id: 'C1', status: 'passed', evidence: 'The verifier checks the exported value' }], checks: [{ command: 'node check.mjs', cwd: '.', exitCode: 0, outcome: 'Value check passed', criteria: ['C1'], ...(receipt ? { receipt } : {}) }], review: { actor: 'schema-review', method: 'solo', evidence: 'Reviewed the value and its assertion' }, nextAction: 'Complete after current executed proof.' });
  const missing = change(directory, id, 'submit', submission());
  assert.equal(missing.submission.proofs[0].status, 'unmet');
  change(directory, id, 'handoff', { reason: 'Clarify the contract', nextAction: 'Amend without dropping proof.' });
  const amended = change(directory, id, 'amend', { authorization: 'Synthetic fixture clarification', reason: 'Clarify the same value', criteria: [{ id: 'C1', outcome: 'The exported value remains exactly one' }], nextAction: 'Run current proof.' });
  assert.equal(amended.submission, null);
  assert.equal(amended.amendments.length, 1);
  change(directory, id, 'claim');
  const receipt = cli(directory, 'run', 'check').receipt;
  assert.equal(change(directory, id, 'submit', submission(receipt)).submission.proofs[0].status, 'passed');
  const done = change(directory, id, 'complete');
  assert.equal(done.state, 'done');
  for (const invalid of [
    { ...done, submission: null },
    { ...done, history: undefined },
    { ...done, unrelated: 'unexpected field' },
    { ...done, criteria: [{ ...done.criteria[0], proof: { commands: ['check; execute'], inputs: ['value.mjs'] } }] }
  ]) assert.equal(taskValid(invalid), false, 'The task schema accepted a malformed record');
});

test('task schema preserves legacy tasks without proof bindings', t => {
  const directory = fixture(t), id = 'schema-legacy';
  cli(directory, 'task', 'start', specFile(directory, 'legacy', { id, title: 'Review wording', authorization: 'Synthetic legacy fixture', criteria: [{ id: 'C1', outcome: 'The wording is reviewed' }] }), '--actor', 'schema-review', '--expect', '0');
  change(directory, id, 'claim');
  const reviewed = change(directory, id, 'submit', { summary: 'Reviewed wording', changedFiles: [], criteria: [{ id: 'C1', status: 'passed', evidence: 'Manual source review suffices for this wording' }], checks: [], review: { actor: 'schema-review', method: 'solo', evidence: 'Read the text' }, nextAction: 'Complete the review.' });
  assert.equal(reviewed.submission.proofs, undefined);
  assert.equal(change(directory, id, 'complete').state, 'done');
});

test('configuration schema covers runtime limits, modules, structured commands and default overrides', t => {
  const valid = validator(schema('config'));
  const directory = fixture(t), configured = JSON.parse(fs.readFileSync(path.join(directory, '.scopeway/config.json'), 'utf8'));
  configured.modules = [{ id: 'library', path: 'packages/library' }];
  for (const value of [defaults, configured, { schemaVersion: 1 }, { schemaVersion: 1, resources: { maxHeavyJobs: 32 } }]) assert.equal(valid(value), true, JSON.stringify(valid.errors));
  for (const [section, field, maximum] of [['context', 'maxBytes', 4194304], ['context', 'maxFiles', 1000], ['resources', 'maxHeavyJobs', 32], ['resources', 'maxOutputBytes', 4194304], ['resources', 'maxTaskBytes', 16777216]]) {
    const boundary = structuredClone(configured);
    boundary[section][field] = maximum;
    assert.equal(valid(boundary), true, JSON.stringify(valid.errors));
    assert.doesNotThrow(() => validateConfig(boundary));
    boundary[section][field]++;
    assert.equal(valid(boundary), false);
    assert.throws(() => validateConfig(boundary));
  }
  for (const command of [
    { executable: 'node', args: [], cwd: '../outside' },
    { executable: 'node', args: [], cwd: '.', shell: true },
    { executable: 'node', args: [1], cwd: '.' },
    { executable: 'node\u0000', args: [], cwd: '.' }
  ]) {
    const invalid = { ...configured, commands: { check: command } };
    assert.equal(valid(invalid), false);
    assert.throws(() => validateConfig(invalid));
  }
});

test('schema structure checks distinguish schema locations, escaped references and allowed patterns', () => {
  const value = { type: 'object', required: ['pattern-name'], additionalProperties: false, patternProperties: { '^pattern-': true }, $defs: { 'a/b~c': { type: 'string' } }, properties: { sample: { $ref: '#/$defs/a~1b~0c' } }, examples: [{ $ref: '#/not-a-schema-reference' }] };
  assert.deepEqual(schemaStructureErrors(value), []);
  value.properties.sample.$ref = '#/$defs/missing';
  value.required.push('forbidden');
  const errors = schemaStructureErrors(value);
  assert.equal(errors.length, 2);
  assert(errors.some(error => /Unresolved local/.test(error.message)));
  assert(errors.some(error => /forbidden/.test(error.message)));
});
