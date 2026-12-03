import fs from 'node:fs';
import path from 'node:path';
import { assert } from './lib.mjs';

const text = (value, label, maximum = 1200) => {
  assert(typeof value === 'string' && value.trim() && value.length <= maximum && !/[\x00-\x1f\x7f]/.test(value), `Invalid design ${label}`);
  return value;
};

function list(value, label, maximum = 30) {
  assert(Array.isArray(value) && value.length > 0 && value.length <= maximum, `Design ${label} needs 1..${maximum} entries`);
  return value.map(item => text(item, label));
}

export function designBrief(root, spec) {
  const prefix = fs.existsSync(path.join(root, '.scopeway/runtime/docs')) ? '.scopeway/runtime/' : '';
  const result = {
    schemaVersion: 1, kind: 'design-brief',
    firstTask: 'Name the audience, primary decision, evidence and next action before choosing layout.',
    preferences: 'Reuse applicable recorded decisions. Ask only about consequential unresolved preferences; a settled direction proceeds.',
    read: [`${prefix}docs/workflows/design.md`, `${prefix}docs/design/interaction-principles.md`],
    codeFirst: 'Implement readable working code and actual controls. A screenshot, test count or comment does not establish completion.',
    workflow: [
      'Use design brief BRIEF_JSON for a compact task-specific packet. Keep product facts and scoped choices in that brief.',
      'Build the complete primary journey, then inspect its real desktop, short-height and narrow render.',
      'Exercise the primary action and its failure path, keyboard navigation and reduced motion. Static markup checks cannot establish these.',
      'Inspect and correct observed defects, then revisit the affected view. Record unresolved limits without inventing a defect or a passing check.'
    ]
  };
  if (spec === undefined) return result;
  assert(spec !== null && typeof spec === 'object' && !Array.isArray(spec), 'Design brief must be an object');
  const fields = ['schemaVersion', 'audience', 'question', 'primaryAction', 'returnPath', 'direction', 'facts', 'constraints', 'interactions'];
  assert(Object.keys(spec).every(key => fields.includes(key)), 'Design brief has unsupported fields');
  assert(Buffer.byteLength(JSON.stringify(spec)) <= 16000, 'Design brief exceeds its byte budget');
  assert(spec.schemaVersion === 1, 'Unsupported design brief version');
  const brief = { schemaVersion: 1 };
  for (const key of ['audience', 'question', 'primaryAction', 'returnPath', 'direction']) brief[key] = text(spec[key], key);
  brief.facts = list(spec.facts, 'facts');
  brief.constraints = list(spec.constraints, 'constraints');
  assert(Array.isArray(spec.interactions) && spec.interactions.length > 0 && spec.interactions.length <= 12, 'Design interactions need 1..12 entries');
  const ids = new Set();
  brief.interactions = spec.interactions.map(item => {
    assert(item && typeof item === 'object' && !Array.isArray(item) && Object.keys(item).every(key => ['id', 'action', 'expected', 'failure'].includes(key)), 'Invalid design interaction');
    assert(typeof item.id === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(item.id) && !ids.has(item.id), 'Invalid or duplicate design interaction ID');
    ids.add(item.id);
    return { id: item.id, action: text(item.action, 'action'), expected: text(item.expected, 'expected outcome'), failure: text(item.failure, 'failure path') };
  });
  return {
    ...result, brief,
    acceptance: [
      { id: 'decision', outcome: `A new visitor can answer: ${brief.question}` },
      { id: 'action', outcome: `The visible primary action performs: ${brief.primaryAction}` },
      { id: 'content', outcome: 'Claims follow the supplied facts and constraints; illustrative material remains identifiable.' },
      ...brief.interactions.map(item => ({ id: `interaction.${item.id}`, outcome: item.expected, negativeControl: item.failure })),
      { id: 'render', outcome: 'Review the first viewport and full journey at desktop, short-height and narrow sizes; inspect readable type, overflow, focus and the next action.' }
    ],
    evidence: { rendered: 'not-observed', interactions: 'not-observed', note: 'Planning output only. Record actual observations in the existing task or check report; this packet does not execute or certify a browser.' }
  };
}
