import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execute } from './commands.mjs';
import { readSource, sourcePolicy } from './discovery.mjs';
import { assert, digest, exists, id, nonempty, safePath, writeAtomic } from './lib.mjs';

const hash = /^[a-f0-9]{64}$/;
const gitSha = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const testStatuses = new Set(['passed', 'failed', 'skipped', 'missing', 'ambiguous']);
const contractLimit = 65536;
const testKey = ({ file, name }) => JSON.stringify([file, name]);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

function fields(value, allowed, label) {
  assert(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).every(key => allowed.includes(key)), 'Invalid ' + label);
}

function sourcePath(relative) {
  assert(typeof relative === 'string' && relative.length > 0 && relative.length <= 1000 &&
    relative !== '.' && !relative.startsWith('/') && !relative.endsWith('/') &&
    !/[\\*?<>|:\x00-\x1f]/.test(relative) && path.posix.normalize(relative) === relative &&
    !relative.split('/').some(part => part === '..'), 'Use an exact repository-relative file path');
  return relative;
}

function allowedPath(policy, file) {
  const reason = policy.reason(file);
  assert(!reason || reason === 'unsupported-extension' && /\.(json|csv|tsv)$/i.test(file),
    'Acceptance input is protected, generated or excluded: ' + file);
}

function parseContract(text) {
  const contract = JSON.parse(text);
  fields(contract, ['schemaVersion', 'source', 'requirements'], 'acceptance contract');
  assert(contract.schemaVersion === 1 && Array.isArray(contract.requirements) &&
    contract.requirements.length >= 1 && contract.requirements.length <= 30, 'Provide 1..30 version 1 requirements');
  const ids = new Set();
  const requirements = contract.requirements.map(entry => {
    fields(entry, ['id', 'requirement', 'test', 'inputs'], 'acceptance requirement');
    const name = id(entry.id);
    assert(!ids.has(name), 'Duplicate acceptance requirement: ' + name);
    ids.add(name);
    fields(entry.test, ['file', 'name'], 'named test selector');
    const file = sourcePath(entry.test.file);
    assert(/\.(?:mjs|cjs|js)$/i.test(file), 'The first acceptance runner supports Node JavaScript tests');
    assert(Array.isArray(entry.inputs) && entry.inputs.length >= 1 && entry.inputs.length <= 20,
      'Declare 1..20 exact source, test or data inputs for ' + name);
    const inputs = entry.inputs.map(sourcePath).sort();
    assert(new Set(inputs).size === inputs.length, 'Duplicate declared inputs for ' + name);
    return {
      id: name,
      requirement: nonempty(entry.requirement, 'requirement', 500),
      test: { file, name: nonempty(entry.test.name, 'test name', 300) },
      inputs
    };
  });
  const source = contract.source === undefined ? null : nonempty(contract.source, 'requirement source', 400);
  return { source, requirements };
}

async function git(root, args, { limit = 65536, codes = [0] } = {}) {
  const result = await execute('git', args, { cwd: root, timeoutMs: 15000, maxOutputBytes: limit });
  assert(!result.truncated && !result.timedOut && codes.includes(result.exitCode),
    'Cannot inspect the Git checkout with git ' + args[0]);
  return result;
}

async function checkout(root, files) {
  const [top, head, status, index] = await Promise.all([
    git(root, ['rev-parse', '--show-prefix']),
    git(root, ['rev-parse', '--verify', 'HEAD']),
    git(root, ['status', '--porcelain', '--untracked-files=no', '--ignore-submodules=none']),
    git(root, ['--literal-pathspecs', 'ls-files', '-z', '--', ...files])
  ]);
  assert(!top.output.trim(), 'Run PR acceptance from the Git repository root');
  const revision = head.output.trim();
  assert(gitSha.test(revision), 'PR acceptance needs a Git commit');
  const tracked = new Set(index.output.split('\0'));
  for (const file of files) assert(tracked.has(file), 'Commit the acceptance input to Git: ' + file);
  return { revision, clean: !status.output };
}

async function inspect(root, relative) {
  const file = sourcePath(relative);
  const policy = sourcePolicy(root);
  allowedPath(policy, file);
  const text = readSource(root, file, contractLimit);
  const contract = parseContract(text.toString('utf8'));
  const files = [...new Set([file, ...contract.requirements.flatMap(entry => [entry.test.file, ...entry.inputs])])].sort();
  assert(files.length <= 100 && Buffer.byteLength(files.join(' ')) <= 12000, 'Narrow the declared acceptance inputs');
  const state = await checkout(root, files);
  let bytes = 0;
  const inputs = Object.fromEntries(files.map(relative => {
    allowedPath(policy, relative);
    const body = readSource(root, relative, 1048576);
    bytes += body.length;
    assert(bytes <= 8388608, 'Acceptance inputs exceed their byte budget');
    return [relative, digest(body)];
  }));
  const contractSha256 = digest(text);
  assert(inputs[file] === contractSha256, 'The acceptance contract changed during inspection');
  return { ...state, file, contract, contractSha256, inputs };
}

function validateRun(value, targets) {
  fields(value, ['suitePassed', 'tests'], 'Node test report');
  assert(typeof value.suitePassed === 'boolean' && Array.isArray(value.tests) &&
    value.tests.length === targets.size, 'Incomplete Node test report');
  const results = new Map();
  for (const test of value.tests) {
    fields(test, ['file', 'name', 'status'], 'named test result');
    const key = testKey(test);
    assert(targets.has(key) && !results.has(key) && testStatuses.has(test.status), 'Unexpected or duplicate named test result');
    results.set(key, test.status);
  }
  return results;
}

function targetsFor(contract) {
  return new Map(contract.requirements.map(entry => [testKey(entry.test), entry.test]));
}

function evidencePath(root, relative) {
  const file = sourcePath(relative);
  assert(file.startsWith('.work/') && file.endsWith('.json'), 'Store PR acceptance evidence in a .work/ JSON file');
  return safePath(root, file);
}

export async function runPrAcceptance(root, contractFile, output) {
  evidencePath(root, output);
  const before = await inspect(root, contractFile);
  assert(before.clean, 'Record PR evidence from a clean committed checkout');
  const targets = targetsFor(before.contract);
  const run = await execute(process.execPath, [fileURLToPath(new URL('./pr-test-runner.mjs', import.meta.url))], {
    cwd: root, input: JSON.stringify([...targets.values()]), timeoutMs: 180000, maxOutputBytes: 131072
  });
  assert(run.exitCode === 0 && !run.timedOut && !run.truncated, 'The Node test runner did not produce complete evidence');
  const result = JSON.parse(run.output);
  validateRun(result, targets);
  const after = await inspect(root, contractFile);
  assert(after.clean && before.revision === after.revision && same(before.inputs, after.inputs),
    'The checkout or acceptance inputs changed during the test run');
  const evidence = {
    schemaVersion: 1, revision: before.revision, contractSha256: before.contractSha256, inputs: before.inputs,
    node: process.version, elapsedMs: run.elapsedMs, result
  };
  writeAtomic(root, output, evidence);
  return { schemaVersion: 1, revision: evidence.revision, evidence: output, suitePassed: result.suitePassed };
}

async function changesFrom(root, current, base) {
  if (base === undefined) return null;
  assert(typeof base === 'string' && gitSha.test(base), 'Pass an exact base commit SHA');
  await git(root, ['cat-file', '-e', base + '^{commit}']);
  const listed = await git(root, ['--literal-pathspecs', 'ls-tree', '-z', base, '--', current.file]);
  let prior = [];
  if (listed.output) {
    const { output } = await git(root, ['cat-file', 'blob', base + ':' + current.file], { limit: contractLimit });
    prior = parseContract(output).requirements;
  }
  const old = new Map(prior.map(entry => [entry.id, entry]));
  const now = new Map(current.contract.requirements.map(entry => [entry.id, entry]));
  return {
    base,
    added: [...now.keys()].filter(key => !old.has(key)),
    changed: [...now.keys()].filter(key => old.has(key) && !same(old.get(key), now.get(key))),
    removed: [...old.keys()].filter(key => !now.has(key))
  };
}

const next = {
  passed: 'Review the linked test against the requirement.',
  failed: 'Fix the failing test or behavior and rerun.',
  skipped: 'Enable and rerun the required test.',
  missing: 'Record a run that executes the named test.',
  stale: 'Record a new run for the current commit and contract.',
  ambiguous: 'Give the required test a unique name in its file.'
};

export async function checkPrAcceptance(root, contractFile, evidenceFile, { base } = {}) {
  const current = await inspect(root, contractFile);
  const changes = await changesFrom(root, current, base);
  let evidence = null;
  if (evidenceFile !== undefined && exists(evidencePath(root, evidenceFile))) {
    evidence = JSON.parse(readSource(root, evidenceFile, 262144).toString('utf8'));
    fields(evidence, ['schemaVersion', 'revision', 'contractSha256', 'inputs', 'node', 'elapsedMs', 'result'], 'PR test evidence');
    assert(evidence.schemaVersion === 1 && typeof evidence.revision === 'string' && gitSha.test(evidence.revision) &&
      typeof evidence.contractSha256 === 'string' && hash.test(evidence.contractSha256) &&
      evidence.inputs && typeof evidence.inputs === 'object' && !Array.isArray(evidence.inputs) &&
      Object.values(evidence.inputs).every(value => typeof value === 'string' && hash.test(value)),
    'Invalid PR test evidence identity');
  }
  const stale = evidence && (!current.clean || evidence.revision !== current.revision ||
    evidence.contractSha256 !== current.contractSha256 || !same(evidence.inputs, current.inputs));
  const results = evidence && !stale ? validateRun(evidence.result, targetsFor(current.contract)) : null;
  const requirements = current.contract.requirements.map(({ id, requirement, test }) => {
    const status = stale ? 'stale' : results?.get(testKey(test)) ?? 'missing';
    return { id, requirement, test, status, nextAction: next[status] };
  });
  const suitePassed = results ? evidence.result.suitePassed : null;
  return {
    schemaVersion: 1, kind: 'pr-acceptance-report', revision: current.revision, clean: current.clean,
    contractSha256: current.contractSha256, source: current.contract.source, changes,
    evidence: evidence ? evidenceFile : null, suitePassed, requirements,
    passed: suitePassed === true && requirements.every(row => row.status === 'passed')
  };
}

function cell(text) {
  return text.replace(/\s+/g, ' ').replace(/[&<>\[\]`*_|~\\]/g, character => '&#' + character.charCodeAt(0) + ';');
}

export function formatPrAcceptance(report) {
  const lines = [
    '## Scopeway acceptance evidence',
    '',
    (report.passed ? '**All bound tests passed.**' : '**Acceptance evidence needs attention.**') +
      ' Git revision `' + report.revision + '`.',
    ''
  ];
  if (report.source) lines.push('Source ' + cell(report.source), '');
  if (report.changes) {
    const { base, added, changed, removed } = report.changes;
    const items = [['Added', added], ['Changed', changed], ['Removed', removed]]
      .filter(([, values]) => values.length).map(([label, values]) => label + ' ' + values.map(cell).join(', '));
    lines.push('Contract compared with `' + base + '`. ' +
      (items.length ? items.join('. ') + '. Review these contract changes.' : 'No requirement changes.'), '');
  }
  if (report.suitePassed === false) lines.push('The selected test suite also contains a failure. Inspect the normal test output.', '');
  if (!report.clean) lines.push('The checkout has tracked changes. Record evidence from a clean commit.', '');
  lines.push('| Requirement | Status | Named test | Next action |', '| --- | --- | --- | --- |');
  for (const row of report.requirements) {
    lines.push('| ' + [row.id + ' — ' + row.requirement, row.status, row.test.file + ' — ' + row.test.name, row.nextAction]
      .map(cell).join(' | ') + ' |');
  }
  return lines.join('\n') + '\n';
}
