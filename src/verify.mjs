import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assert,
  digest,
  execute,
  exists,
  gitExec,
  gitHead,
  gitIsClean,
  id,
  nonempty,
  readJson,
  readText,
  safePath,
  slash,
  writeAtomic
} from './lib.mjs';
import { parseJunitXml, parseTapOutput } from './test-reports.mjs';

export { parseJunitXml, parseTapOutput };

const GIT_SHA = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const VALID_STATUSES = new Set(['passed', 'failed', 'skipped', 'missing', 'ambiguous']);
const DEFAULT_CONTRACT = 'scopeway.acceptance.json';
const DEFAULT_EVIDENCE = '.work/acceptance-evidence.json';

const testKey = ({ file, name }) => JSON.stringify([file ?? '', name]);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const contractDigest = text => digest(text.replace(/\r\n/g, '\n'));

export function parseContract(raw) {
  const contract = typeof raw === 'string' ? JSON.parse(raw) : raw;
  assert(contract && typeof contract === 'object' && !Array.isArray(contract), 'Invalid acceptance contract');
  assert([1, 2].includes(contract.schemaVersion), `Unsupported acceptance contract version: ${contract.schemaVersion}`);
  assert(Array.isArray(contract.requirements) && contract.requirements.length >= 1 && contract.requirements.length <= 50, 'Contract needs 1..50 requirements');

  const seen = new Set();
  const requirements = contract.requirements.map(entry => {
    assert(entry && typeof entry === 'object' && !Array.isArray(entry), 'Invalid requirement entry');
    const reqId = id(entry.id, 'requirement id');
    assert(!seen.has(reqId), `Duplicate requirement id: ${reqId}`);
    seen.add(reqId);
    assert(entry.test && typeof entry.test === 'object', `Missing test selector for ${reqId}`);
    const testName = nonempty(entry.test.name, `test name for ${reqId}`, 300);
    const rawFile = entry.test.file ? slash(nonempty(entry.test.file, `test file for ${reqId}`, 500)) : null;
    assert(!rawFile || (!path.posix.isAbsolute(rawFile) && !path.win32.isAbsolute(rawFile) && !rawFile.split('/').includes('..')), `Invalid test file path for ${reqId}`);
    const testFile = rawFile ? path.posix.normalize(rawFile) : null;
    return {
      id: reqId,
      requirement: nonempty(entry.requirement, `requirement text for ${reqId}`, 500),
      test: { ...(testFile ? { file: testFile } : {}), name: testName }
    };
  });

  return {
    schemaVersion: contract.schemaVersion,
    source: contract.source ? nonempty(contract.source, 'contract source', 400) : null,
    requirements
  };
}

async function inCommitCheckout(root, revision, callback) {
  const prefix = (await gitExec(root, ['rev-parse', '--show-prefix'])).output.replace(/\r?\n$/, '');
  const parent = fs.realpathSync(os.tmpdir());
  const temporary = fs.mkdtempSync(path.join(parent, 'scopeway-verify-'));
  const checkout = path.join(temporary, 'checkout');
  let registered = false;
  try {
    await gitExec(root, ['worktree', 'add', '--detach', '--quiet', checkout, revision], { timeoutMs: 180000 });
    registered = true;
    const project = prefix ? safePath(checkout, prefix, { allowMissing: false }) : checkout;
    const result = await callback(project);
    assert(await gitHead(project) === revision && await gitIsClean(project),
      'Test runner changed tracked files or HEAD in the verification checkout.');
    return result;
  } finally {
    try {
      if (registered) await gitExec(root, ['worktree', 'remove', '--force', checkout], { timeoutMs: 180000 });
    } finally {
      assert(path.dirname(fs.realpathSync(temporary)) === parent, 'Unexpected temporary verification directory');
      fs.rmSync(temporary, { recursive: true, force: true });
    }
  }
}

async function runNodeTests(root, contract) {
  const targets = contract.requirements.map(({ id: requirement, test }) => {
    assert(test.file, 'Requirement "' + requirement + '" needs test.file when using the built-in node:test runner');
    const file = safePath(root, test.file, { allowMissing: false });
    assert(fs.statSync(file).isFile(), 'Expected an ordinary test file: ' + test.file);
    return { file: slash(path.relative(root, file)), name: test.name };
  });
  const uniqueTargets = [...new Map(targets.map(test => [testKey(test), test])).values()];
  const run = await execute(process.execPath, [fileURLToPath(new URL('./node-test-runner.mjs', import.meta.url))], {
    cwd: root,
    input: JSON.stringify(uniqueTargets)
  });
  assert(run.exitCode === 0 && !run.timedOut && !run.truncated,
    'Node test runner failed: ' + (run.errorOutput.trim() || run.output.trim() || 'no complete result'));
  return { result: JSON.parse(run.output), elapsedMs: run.elapsedMs, reportSha256: digest(run.output) };
}

async function runExternalTests(root, contract, { report, parse, runnerCommand }) {
  const reportFile = report === '-' ? null : safePath(root, report);
  assert(reportFile === null || !exists(reportFile), 'Choose a report path absent from the commit: ' + report);
  const [executable, ...args] = runnerCommand;
  const run = await execute(executable, args, { cwd: root, maxOutputBytes: 16 * 1024 * 1024 });
  const reportText = reportFile === null
    ? (run.truncated ? '' : run.output)
    : exists(reportFile) ? readText(root, report, 16 * 1024 * 1024) : '';
  const result = parse(reportText, contract, { root });
  result.suitePassed = result.suitePassed && run.exitCode === 0 && !run.timedOut;
  return { result, elapsedMs: run.elapsedMs, reportSha256: digest(reportText) };
}

export async function runVerification(root, {
  contract: contractPath = DEFAULT_CONTRACT, out = DEFAULT_EVIDENCE, junit, tap, runnerCommand = []
} = {}) {
  assert(!(junit && tap), 'Choose either --junit or --tap');
  assert(junit !== '-' && (!runnerCommand.length || junit || tap), 'An external command requires --junit <file> or --tap <file or ->');
  assert(tap !== '-' || runnerCommand.length > 0, '--tap - requires an external command');
  const rawContract = readText(root, contractPath);
  const contract = parseContract(rawContract);
  const contractSha256 = contractDigest(rawContract);
  const revision = await gitHead(root);
  assert(await gitIsClean(root), 'Commit your changes before recording verification evidence (working tree has tracked edits).');
  const report = junit ?? tap;
  const parse = junit ? parseJunitXml : parseTapOutput;
  const runner = junit ? 'junit-xml' : tap ? 'tap' : 'node:test';
  const provenance = report && !runnerCommand.length ? 'external-import' : 'commit-checkout';

  let execution;
  if (provenance === 'external-import') {
    const text = readText(root, report, 16 * 1024 * 1024);
    execution = { result: parse(text, contract, { root }), elapsedMs: 0, reportSha256: digest(text) };
  } else {
    execution = await inCommitCheckout(root, revision, async checkout => {
      const committed = readText(checkout, contractPath);
      assert(contractDigest(committed) === contractSha256, 'Acceptance contract differs from the checked-out commit');
      return report
        ? runExternalTests(checkout, contract, { report, parse, runnerCommand })
        : runNodeTests(checkout, contract);
    });
  }

  assert(await gitHead(root) === revision && await gitIsClean(root), 'Repository changed during verification run.');
  const evidence = {
    schemaVersion: 2,
    runner,
    provenance,
    revision,
    contractSha256,
    node: process.version,
    reportSha256: execution.reportSha256,
    commandSha256: digest(JSON.stringify(report ? runnerCommand : ['node:test', contract.requirements.map(r => r.test)])),
    elapsedMs: execution.elapsedMs,
    recordedAt: new Date().toISOString(),
    result: execution.result
  };
  evidence.payloadSha256 = digest(JSON.stringify(evidence));
  writeAtomic(root, out, evidence);
  return {
    schemaVersion: 2,
    runner,
    provenance,
    revision,
    evidence: out,
    sha256: evidence.payloadSha256,
    suitePassed: evidence.result.suitePassed
  };
}

async function contractChangesFrom(root, contractPath, currentContract, base) {
  if (!base) return null;
  assert(GIT_SHA.test(base), 'Pass an exact Git commit SHA for --base');
  const listed = await gitExec(root, ['ls-tree', '-z', base, '--', contractPath]);
  let prior = [];
  if (listed.output) {
    const blob = await gitExec(root, ['cat-file', 'blob', `${base}:${contractPath}`]);
    prior = parseContract(blob.output).requirements;
  }
  const oldMap = new Map(prior.map(item => [item.id, item]));
  const nowMap = new Map(currentContract.requirements.map(item => [item.id, item]));
  return {
    base,
    added: [...nowMap.keys()].filter(k => !oldMap.has(k)),
    changed: [...nowMap.keys()].filter(k => oldMap.has(k) && !same(oldMap.get(k), nowMap.get(k))),
    removed: [...oldMap.keys()].filter(k => !nowMap.has(k))
  };
}

const NEXT_ACTIONS = {
  passed: 'Passed on current commit.',
  failed: 'Fix the failing test or code and re-run.',
  skipped: 'Unskip this required test and re-run.',
  missing: 'Run the required named test and record fresh evidence.',
  stale: 'Re-run verification on the current clean commit.',
  ambiguous: 'Give this test a unique name in its file.'
};

export async function checkVerification(root, { contract: contractPath = DEFAULT_CONTRACT, evidence: evidencePath = DEFAULT_EVIDENCE, base, sha256 } = {}) {
  assert(
    exists(safePath(root, contractPath)),
    `Missing acceptance contract "${contractPath}". Create ${contractPath} with schemaVersion: 2 and requirements before running verify.`
  );
  const rawContract = readText(root, contractPath);
  const contract = parseContract(rawContract);
  const contractSha256 = contractDigest(rawContract);
  const revision = await gitHead(root);
  const clean = await gitIsClean(root);
  const changes = await contractChangesFrom(root, contractPath, contract, base);

  let evidence = null;
  if (evidencePath && exists(safePath(root, evidencePath))) {
    evidence = readJson(root, evidencePath);
  }

  if (sha256 !== undefined) assert(typeof sha256 === 'string' && /^[a-f0-9]{64}$/.test(sha256), 'Expected a SHA-256 hex digest');
  const { payloadSha256, ...payload } = evidence ?? {};
  const integrity = Boolean(payloadSha256 && payloadSha256 === digest(JSON.stringify(payload)) &&
    (sha256 === undefined || sha256 === payloadSha256));
  const stale = Boolean(
    evidence &&
      (!integrity || !clean || evidence.revision !== revision || evidence.contractSha256 !== contractSha256)
  );

  const resultMap = new Map();
  if (evidence && !stale && Array.isArray(evidence.result?.tests)) {
    for (const item of evidence.result.tests) {
      if (item && typeof item.name === 'string' && VALID_STATUSES.has(item.status)) {
        const key = testKey(item);
        resultMap.set(key, resultMap.has(key) ? 'ambiguous' : item.status);
      }
    }
  }

  const requirements = contract.requirements.map(req => {
    const status = stale ? 'stale' : resultMap.get(testKey(req.test)) ?? 'missing';
    return {
      id: req.id,
      requirement: req.requirement,
      test: req.test,
      status,
      nextAction: NEXT_ACTIONS[status]
    };
  });

  const provenance = evidence?.provenance ?? null;
  const verifiedSource = integrity && evidence?.schemaVersion === 2 && provenance === 'commit-checkout' && ['node:test', 'junit-xml', 'tap'].includes(evidence.runner);
  const suitePassed = evidence && !stale ? evidence.result?.suitePassed === true : null;
  const passed = verifiedSource && suitePassed === true && requirements.every(row => row.status === 'passed');

  return {
    schemaVersion: 2,
    kind: 'acceptance-report',
    passed,
    revision,
    clean,
    runner: evidence?.runner ?? null,
    provenance,
    verifiedSource,
    integrity,
    sha256: payloadSha256 ?? null,
    contractSha256,
    source: contract.source,
    changes,
    evidence: evidence ? evidencePath : null,
    suitePassed,
    requirements
  };
}

function escapeCell(value) {
  return String(value).replace(/\s+/g, ' ').replace(/\|/g, '\\|');
}

export function formatVerificationMarkdown(report) {
  const lines = [
    '## Scopeway Verification Report',
    '',
    `${report.passed ? '**PASSED:** All acceptance tests ran and passed.' : '**ATTENTION:** Acceptance evidence is incomplete or failing.'} Commit \`${report.revision.slice(0, 12)}\`.`,
    ''
  ];
  if (report.source) lines.push(`Source: ${escapeCell(report.source)}`, '');
  if (report.changes) {
    const parts = [
      report.changes.added.length ? `Added: ${report.changes.added.join(', ')}` : null,
      report.changes.changed.length ? `Changed: ${report.changes.changed.join(', ')}` : null,
      report.changes.removed.length ? `Removed: ${report.changes.removed.join(', ')}` : null
    ].filter(Boolean);
    lines.push(parts.length ? `Contract diff vs \`${report.changes.base.slice(0, 12)}\`: ${parts.join(' | ')}` : `No contract changes vs \`${report.changes.base.slice(0, 12)}\`.`, '');
  }
  if (!report.clean) lines.push('> Working tree has uncommitted changes; re-run on a clean commit.', '');
  if (report.evidence && report.integrity === false) {
    lines.push('> Evidence digest missing or mismatched. Run verification again and check the trusted digest.', '');
  } else if (report.evidence && report.verifiedSource === false) {
    lines.push('> This receipt has no commit-checkout run. Use `verify run` or pass a runner after `--` to record fresh evidence.', '');
  }
  lines.push('| Requirement | Status | Test | Next Action |', '| --- | --- | --- | --- |');
  for (const row of report.requirements) {
    const testLabel = row.test.file ? `${row.test.file} — ${row.test.name}` : row.test.name;
    lines.push(`| ${escapeCell(`${row.id}: ${row.requirement}`)} | ${row.status} | ${escapeCell(testLabel)} | ${escapeCell(row.nextAction)} |`);
  }
  return lines.join('\n') + '\n';
}
