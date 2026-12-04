import fs from 'node:fs';
import path from 'node:path';
import { assert } from './lib.mjs';
import { readDesignPreferences } from './preferences.mjs';

const text = (value, label, maximum = 1200) => {
  assert(typeof value === 'string' && value.trim() && value.length <= maximum && !/[\x00-\x1f\x7f]/.test(value), `Invalid design ${label}`);
  return value;
};

function list(value, label, maximum = 30) {
  assert(Array.isArray(value) && value.length > 0 && value.length <= maximum, `Design ${label} needs 1..${maximum} entries`);
  return value.map(item => text(item, label));
}

function fields(value, allowed, label) {
  assert(value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(key => allowed.includes(key)), `Invalid design ${label}`);
}

function repositoryFile(value, label) {
  const file = text(value, label);
  assert(file !== '.' && file === path.posix.normalize(file) && !file.includes('\\') && !file.startsWith('/') && !file.startsWith('./') && !file.split('/').includes('..') && !file.includes(':') && !/[?*]/.test(file) && !file.endsWith('/'), `${label} needs an exact repository-relative file`);
  return file;
}

function requirementList(value) {
  assert(Array.isArray(value) && value.length > 0 && value.length <= 30, 'Design requirements need 1..30 entries');
  const seen = new Set();
  return value.map(item => {
    fields(item, ['id', 'instruction', 'source', 'required', 'proof'], 'requirement');
    assert(typeof item.id === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(item.id) && !seen.has(item.id), 'Invalid or duplicate requirement ID'); seen.add(item.id);
    assert(item.required === undefined || typeof item.required === 'boolean', 'Invalid required design requirement flag');
    fields(item.proof, ['commands', 'inputs'], 'requirement proof');
    const commands = list(item.proof.commands, 'proof commands', 20), inputs = list(item.proof.inputs, 'proof inputs', 100);
    assert(commands.every(id => /^[a-z0-9][a-z0-9:._-]{0,100}$/.test(id)) && new Set(commands).size === commands.length, 'Invalid proof command IDs');
    inputs.forEach(file => repositoryFile(file, 'Proof input'));
    assert(new Set(inputs).size === inputs.length, 'Duplicate proof inputs');
    return { id: item.id, instruction: text(item.instruction, 'exact instruction'), source: text(item.source, 'instruction source'), required: item.required !== false, proof: { commands, inputs } };
  });
}

function scopedSystem(value, requirements) {
  fields(value, ['name', 'source', 'requirement', 'cornerStyle', 'radii', 'exceptions'], 'system');
  assert(['continuous', 'rounded', 'square'].includes(value.cornerStyle), 'Declare the project corner style');
  assert(requirements.some(item => item.id === value.requirement && item.required), 'The design system needs a required proof-bound requirement ID');
  const source = repositoryFile(value.source, 'System source');
  assert(requirements.find(item => item.id === value.requirement).proof.inputs.includes(source), 'System proof omits its approved profile source');
  fields(value.radii, Object.keys(value.radii ?? {}), 'radii');
  const radii = Object.entries(value.radii);
  assert(radii.length > 0 && radii.length <= 20 && radii.every(([role, size]) => /^[a-z][a-z0-9-]{0,47}$/.test(role) && typeof size === 'number' && Number.isFinite(size) && size >= 0 && size <= 200), 'Declare finite role-based CSS-pixel radii');
  if (value.cornerStyle === 'square') assert(radii.every(([, size]) => size === 0), 'Square geometry conflicts with nonzero radii');
  return { name: text(value.name, 'system name'), source, requirement: value.requirement, cornerStyle: value.cornerStyle, radii: { ...value.radii }, ...(value.exceptions ? { exceptions: list(value.exceptions, 'geometry exceptions') } : {}) };
}

function referenceList(value) {
  assert(Array.isArray(value) && value.length > 0 && value.length <= 6, 'Design references need 1..6 relevant sources');
  return value.map(item => {
    fields(item, ['url', 'principle', 'application'], 'reference');
    const url = new URL(text(item.url, 'reference URL'));
    assert(url.protocol === 'https:' && !url.username && !url.password, 'Design references need public HTTPS URLs without credentials');
    return { url: item.url, principle: text(item.principle, 'reference principle'), application: text(item.application, 'specific reference application') };
  });
}

function dataList(value, requirements) {
  assert(Array.isArray(value) && value.length > 0 && value.length <= 12, 'Design data needs 1..12 declared relationships');
  const seen = new Set();
  return value.map(item => {
    fields(item, ['id', 'source', 'question', 'relationship', 'representation', 'unit', 'missing', 'denominator', 'requirement'], 'data contract');
    assert(typeof item.id === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(item.id) && !seen.has(item.id), 'Invalid or duplicate data relationship ID'); seen.add(item.id);
    assert(['comparison', 'trend', 'composition', 'capacity', 'lookup', 'distribution', 'correlation'].includes(item.relationship), 'Declare the actual data relationship');
    assert(['table', 'bar', 'line', 'ring', 'scatter', 'matrix', 'none'].includes(item.representation), 'Declare a supported representation');
    assert(requirements.some(requirement => requirement.id === item.requirement && requirement.required), 'Each data relationship needs a required proof-bound requirement ID');
    const source = repositoryFile(item.source, 'Data source');
    assert(requirements.find(requirement => requirement.id === item.requirement).proof.inputs.includes(source), 'Data proof omits its actual source file');
    if (item.representation === 'ring') assert(['composition', 'capacity'].includes(item.relationship) && item.denominator, 'A ring requires a real composition/capacity denominator, not a decorative score or trend');
    return { id: item.id, source, question: text(item.question, 'data question'), relationship: item.relationship, representation: item.representation, unit: text(item.unit, 'data unit'), missing: text(item.missing, 'missing-data behavior'), requirement: item.requirement, ...(item.denominator ? { denominator: text(item.denominator, 'denominator') } : {}) };
  });
}

export function designPrinciplesPath(root) {
  return fs.existsSync(path.join(root, '.scopeway/runtime/docs'))
    ? '.scopeway/runtime/docs/design/principles.md' : 'docs/design/principles.md';
}

export function designBrief(root, spec) {
  const principles = designPrinciplesPath(root);
  const prefix = principles.slice(0, -'docs/design/principles.md'.length);
  const result = {
    schemaVersion: 1, kind: 'design-brief',
    firstTask: 'Name the audience, primary decision, evidence and next action before choosing layout.',
    preferences: 'Reuse applicable recorded decisions. Ask only about consequential unresolved preferences; a settled direction proceeds.',
    read: [principles, `${prefix}docs/workflows/design.md`, `${prefix}docs/design/interaction-principles.md`],
    codeFirst: 'Implement readable working code and actual controls. A screenshot, test count or comment does not establish completion.',
    workflow: [
      'Use design brief BRIEF_JSON for a compact task-specific packet. Keep product facts and scoped choices in that brief.',
      'For a new visual direction, compare two layouts with real content. Choose the product object that should organize the page and explain what it changes in the structure.',
      'Apply the project’s visual system where it exists. Remove decorative sections and copy that serve no task.',
      'Preserve exact instructions as proof-bound criteria. Use task verify before completion; a missing, failed or stale receipt leaves the requirement unfinished.',
      'Build the complete primary journey, then inspect its real desktop, short-height and narrow render.',
      'Exercise the primary action and its failure path, keyboard navigation and reduced motion. Static markup checks cannot establish these.',
      'Try swapping in an unrelated product name and image. If the composition works unchanged, revise the hierarchy, grouping, or next action and inspect the new render.'
    ]
  };
  if (spec === undefined) {
    const { preferences } = readDesignPreferences(root);
    return { ...result, ...(preferences.length ? { recordedPreferences: preferences } : {}) };
  }
  assert(spec !== null && typeof spec === 'object' && !Array.isArray(spec), 'Design brief must be an object');
  const allowed = ['schemaVersion', 'audience', 'question', 'primaryAction', 'returnPath', 'direction', 'facts', 'constraints', 'interactions', 'requirements', 'system', 'references', 'data', 'targetFiles'];
  assert(Object.keys(spec).every(key => allowed.includes(key)), 'Design brief has unsupported fields');
  assert(Buffer.byteLength(JSON.stringify(spec)) <= 32768, 'Design brief exceeds its byte budget');
  assert(spec.schemaVersion === 1, 'Unsupported design brief version');
  const { preferences } = readDesignPreferences(root, { targetFiles: spec.targetFiles === undefined ? [] : spec.targetFiles });
  const brief = { schemaVersion: 1 };
  if (spec.targetFiles !== undefined) brief.targetFiles = [...spec.targetFiles];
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
  if (spec.requirements !== undefined) brief.requirements = requirementList(spec.requirements);
  if (spec.system !== undefined) brief.system = scopedSystem(spec.system, brief.requirements ?? []);
  if (spec.references !== undefined) brief.references = referenceList(spec.references);
  if (spec.data !== undefined) brief.data = dataList(spec.data, brief.requirements ?? []);
  return {
    ...result, brief,
    ...(preferences.length ? { recordedPreferences: preferences } : {}),
    ...(brief.requirements ? { taskCriteria: brief.requirements.map(({ id, instruction, required, proof }) => ({ id, outcome: instruction, required, proof })) } : {}),
    acceptance: [
      { id: 'decision', outcome: `A new visitor can answer: ${brief.question}` },
      { id: 'action', outcome: `The visible primary action performs: ${brief.primaryAction}` },
      { id: 'content', outcome: 'Claims follow the supplied facts and constraints; illustrative material remains identifiable.' },
      ...(brief.requirements ? [{ id: 'exact-instructions', outcome: 'Every taskCriteria entry requires current executed proof. Exact instructions and their sources remain in brief.requirements.' }] : []),
      ...brief.interactions.map(item => ({ id: `interaction.${item.id}`, outcome: item.expected, negativeControl: item.failure })),
      { id: 'composition', outcome: 'A real product object shapes the hierarchy or interaction. Replacing the name and image would leave a structural mismatch.' },
      { id: 'render', outcome: 'Inspect the first viewport and the outcome at desktop, short-height and narrow sizes. Exercise the next action, focus and a relevant failure or empty state.' }
    ],
    evidence: { rendered: 'not-observed', interactions: 'not-observed', note: 'Planning output only. Record actual observations in the existing task or check report; this packet does not execute or certify a browser.' }
  };
}
