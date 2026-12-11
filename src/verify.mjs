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

const GIT_SHA = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const VALID_STATUSES = new Set(['passed', 'failed', 'skipped', 'missing', 'ambiguous']);
const DEFAULT_CONTRACT = 'scopeway.acceptance.json';
const DEFAULT_EVIDENCE = '.work/acceptance-evidence.json';

const testKey = ({ file, name }) => JSON.stringify([file ?? '', name]);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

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
    const testFile = entry.test.file ? slash(nonempty(entry.test.file, `test file for ${reqId}`, 500)) : null;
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

export function parseJunitXml(xmlText, contract) {
  const cases = [];
  const tagPattern = /<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/gi;
  let match;
  while ((match = tagPattern.exec(xmlText)) !== null) {
    const attrs = match[1];
    const body = match[2] ?? '';
    const nameMatch = /\bname="([^"]+)"/.exec(attrs);
    if (!nameMatch) continue;
    const name = nameMatch[1]
      .replaceAll('&quot;', '"')
      .replaceAll('&apos;', "'")
      .replaceAll('&#39;', "'")
      .replaceAll('&lt;', '<')
      .replaceAll('&gt;', '>')
      .replaceAll('&amp;', '&');
    const fileMatch = /\bfile="([^"]+)"/.exec(attrs);
    const file = fileMatch ? slash(fileMatch[1]) : null;
    let status = 'passed';
    if (/<(?:failure|error)\b/i.test(body)) status = 'failed';
    else if (/<skipped\b/i.test(body)) status = 'skipped';
    cases.push({ file, name, status });
  }

  const suitePassed = cases.length > 0 && cases.every(c => c.status !== 'failed');
  const tests = contract.requirements.map(req => {
    const matches = cases.filter(c => c.name === req.test.name && (!req.test.file || !c.file || c.file.endsWith(req.test.file)));
    const status = matches.length === 0 ? 'missing' : matches.length > 1 ? 'ambiguous' : matches[0].status;
    return { ...req.test, status };
  });
  return { suitePassed, tests };
}

export function parseTapOutput(tapText, contract) {
  const cases = [];
  for (const line of tapText.split(/\r?\n/)) {
    const match = /^(ok|not ok)\s+\d*\s*(?:-\s*)?(.*)$/.exec(line.trim());
    if (!match) continue;
    const ok = match[1] === 'ok';
    const rawDesc = match[2].trim();
    const directiveMatch = /\s+#\s*(SKIP|TODO)\b/i.exec(rawDesc);
    const name = (directiveMatch ? rawDesc.slice(0, directiveMatch.index) : rawDesc).trim();
    const status = directiveMatch ? 'skipped' : ok ? 'passed' : 'failed';
    cases.push({ name, status });
  }

  const suitePassed = cases.length > 0 && cases.every(c => c.status !== 'failed');
  const tests = contract.requirements.map(req => {
    const matches = cases.filter(c => c.name === req.test.name);
    const status = matches.length === 0 ? 'missing' : matches.length > 1 ? 'ambiguous' : matches[0].status;
    return { ...req.test, status };
  });
  return { suitePassed, tests };
}

export async function runVerification(root, { contract: contractPath = DEFAULT_CONTRACT, out = DEFAULT_EVIDENCE, junit, tap } = {}) {
  assert(
    exists(safePath(root, contractPath)),
    `Missing acceptance contract "${contractPath}". Create ${contractPath} with schemaVersion: 2 and requirements before running verify.`
  );
  const rawContract = readText(root, contractPath);
  const contract = parseContract(rawContract);
  const contractSha256 = digest(rawContract);
  const revision = await gitHead(root);
  const clean = await gitIsClean(root);
  assert(clean, 'Commit your changes before recording verification evidence (working tree has tracked edits).');

  let result;
  let runner = 'node:test';
  let elapsedMs = 0;

  if (junit) {
    runner = 'junit-xml';
    result = parseJunitXml(readText(root, junit), contract);
  } else if (tap) {
    runner = 'tap';
    result = parseTapOutput(readText(root, tap), contract);
  } else {
    const targets = contract.requirements.map(req => {
      assert(req.test.file, `Requirement "${req.id}" needs test.file when using the built-in node:test runner`);
      safePath(root, req.test.file, { allowMissing: false });
      return { file: req.test.file, name: req.test.name };
    });
    const uniqueTargets = [...new Map(targets.map(t => [testKey(t), t])).values()];
    const run = await execute(process.execPath, [fileURLToPath(new URL('./node-test-runner.mjs', import.meta.url))], {
      cwd: root,
      input: JSON.stringify(uniqueTargets),
      timeoutMs: 180000
    });
    assert(run.exitCode === 0 && !run.timedOut, `Node test runner failed: ${run.errorOutput.trim() || run.output.trim()}`);
    result = JSON.parse(run.output);
    elapsedMs = run.elapsedMs;
  }

  const afterRevision = await gitHead(root);
  const afterClean = await gitIsClean(root);
  assert(afterClean && afterRevision === revision, 'Repository changed during verification run.');

  const evidence = {
    schemaVersion: 2,
    runner,
    revision,
    contractSha256,
    node: process.version,
    elapsedMs,
    recordedAt: new Date().toISOString(),
    result
  };
  writeAtomic(root, out, evidence);
  return {
    schemaVersion: 2,
    runner,
    revision,
    evidence: out,
    suitePassed: result.suitePassed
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

export async function checkVerification(root, { contract: contractPath = DEFAULT_CONTRACT, evidence: evidencePath = DEFAULT_EVIDENCE, base } = {}) {
  assert(
    exists(safePath(root, contractPath)),
    `Missing acceptance contract "${contractPath}". Create ${contractPath} with schemaVersion: 2 and requirements before running verify.`
  );
  const rawContract = readText(root, contractPath);
  const contract = parseContract(rawContract);
  const contractSha256 = digest(rawContract);
  const revision = await gitHead(root);
  const clean = await gitIsClean(root);
  const changes = await contractChangesFrom(root, contractPath, contract, base);

  let evidence = null;
  if (evidencePath && exists(safePath(root, evidencePath))) {
    evidence = readJson(root, evidencePath);
  }

  const stale = Boolean(
    evidence &&
      (!clean || evidence.revision !== revision || evidence.contractSha256 !== contractSha256)
  );

  const resultMap = new Map();
  if (evidence && !stale && Array.isArray(evidence.result?.tests)) {
    for (const item of evidence.result.tests) {
      if (VALID_STATUSES.has(item.status)) {
        resultMap.set(testKey(item), item.status);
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

  const suitePassed = evidence && !stale ? Boolean(evidence.result?.suitePassed) : null;
  const passed = suitePassed === true && requirements.every(row => row.status === 'passed');

  return {
    schemaVersion: 2,
    kind: 'acceptance-report',
    passed,
    revision,
    clean,
    runner: evidence?.runner ?? null,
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
  lines.push('| Requirement | Status | Test | Next Action |', '| --- | --- | --- | --- |');
  for (const row of report.requirements) {
    const testLabel = row.test.file ? `${row.test.file} — ${row.test.name}` : row.test.name;
    lines.push(`| ${escapeCell(`${row.id}: ${row.requirement}`)} | ${row.status} | ${escapeCell(testLabel)} | ${escapeCell(row.nextAction)} |`);
  }
  return lines.join('\n') + '\n';
}
