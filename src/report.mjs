import { assert, exists, gitDiffBase, gitHead, safePath } from './lib.mjs';
import { runCheck } from './check.mjs';
import { checkUx } from './ux.mjs';
import { checkVerification } from './verify.mjs';
import { visual } from './visual.mjs';

function escape(value) {
  return String(value).replace(/[\r\n]+/g, ' ').replace(/[&<>|@\x60]/g, c => '&#' + c.charCodeAt(0) + ';').slice(0, 300);
}

export async function qualityReport(root, { base, strict, sha256 } = {}) {
  const revision = await gitHead(root);
  const ref = base ? await gitDiffBase(root, base) : undefined;
  const rows = [];
  const findings = [];
  async function gate(name, fn) {
    try {
      const { passed, summary } = await fn();
      rows.push({ name, passed, summary });
    } catch (error) {
      rows.push({ name, passed: false, summary: error.message.split('\n')[0] });
    }
  }
  await gate('Project checks', async () => {
    const result = await runCheck(root, { base: ref, strict });
    const h = result.hygiene;
    for (const issue of h?.issues ?? []) findings.push(issue.file + ':' + issue.line + ' ' + issue.rule);
    const failed = result.commands.filter(cmd => !cmd.passed).map(cmd => cmd.id);
    return { passed: result.passed, summary: [
      result.commands.length + ' commands', failed.length ? 'failed ' + failed.join(', ') : '',
      h ? h.checkedFiles.length + ' files, ' + h.errors + ' errors, ' + h.warnings + ' warnings' : 'hygiene disabled'
    ].filter(Boolean).join(' · ') };
  });
  await gate('UX', async () => {
    const u = await checkUx(root, { base: ref, strict });
    for (const issue of u.violations) findings.push(issue.file + ':' + issue.line + ' ' + issue.rule);
    for (const issue of u.stateWarnings) findings.push(issue.file + ' missing ' + issue.missingStates.join(', '));
    for (const issue of u.cardWarnings) findings.push(issue.file + ':' + issue.line + ' ' + issue.reasons.join(', '));
    return { passed: u.passed, summary: u.checkedFiles.length + ' UI files, ' + u.violations.length +
      ' violations, ' + (u.stateWarnings.length + u.cardWarnings.length) + ' warnings' };
  });
  if (exists(safePath(root, 'scopeway.acceptance.json')) || sha256 !== undefined) {
    await gate('Acceptance', async () => {
      const v = await checkVerification(root, { base: ref, sha256 });
      for (const row of v.requirements) if (row.status !== 'passed') findings.push(row.id + ' ' + row.status);
      const changes = v.changes;
      if (changes) for (const key of ['added', 'changed', 'removed']) {
        if (changes[key].length) findings.push('Requirements ' + key + ' — ' + changes[key].join(', '));
      }
      return { passed: v.passed, summary: v.requirements.filter(r => r.status === 'passed').length + '/' +
        v.requirements.length + ' tests · ' + (v.provenance ?? 'no evidence') + (v.integrity ? '' : ' · missing or invalid digest') };
    });
  }
  if (exists(safePath(root, '.scopeway/visual.json'))) {
    await gate('Visual', async () => {
      const v = await visual(root);
      for (const scene of v.results) if (!scene.passed) findings.push(scene.id + ' ' + (scene.mismatch ?? scene.changed + ' pixels changed'));
      return { passed: v.passed, summary: v.results.length + ' scenes' };
    });
  }
  assert(await gitHead(root) === revision, 'HEAD changed during checks');
  const passed = rows.every(r => r.passed);
  const markdown = [
    '## Scopeway quality report — ' + (passed ? 'PASS' : 'FAIL'), '',
    'Commit ' + revision.slice(0, 12) + (ref ? ' compared with ' + ref.slice(0, 12) : ''), '',
    '| Check | Result | Details |', '| --- | --- | --- |',
    ...rows.map(r => '| ' + r.name + ' | ' + (r.passed ? 'PASS' : 'FAIL') + ' | ' + escape(r.summary) + ' |'), '',
    ...findings.slice(0, 50).map(f => '- ' + escape(f)), ...(findings.length > 50 ? ['- Additional findings in JSON output'] : []), ''
  ].join('\n');
  return { schemaVersion: 2, kind: 'quality-report', passed, revision, base: ref, rows, findings, markdown };
}
