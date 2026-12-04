import fs from 'node:fs';
import { assert, covers, digest, id, json, nonempty, normalizeClaim, overlaps, readJson, safePath, snapshot, withLock, writeAtomic } from './lib.mjs';
import { loadConfig } from './config.mjs';
import { verifyCommandReceipt } from './commands.mjs';

const store = 'docs/agent/tasks';
const states = new Set(['planned', 'active', 'review', 'done', 'handoff', 'blocked', 'paused', 'cancelled']);
const criterionStates = new Set(['pending', 'passed', 'unmet', 'failed', 'untested', 'abandoned']);
const heldStates = new Set(['active', 'review']);
const terminalStates = new Set(['done', 'cancelled']);
const observationMetrics = new Set(['elapsed_ms', 'model_tokens', 'input_tokens', 'output_tokens', 'cached_input_tokens', 'reasoning_tokens', 'tool_output_bytes', 'permission_requests', 'redundant_checks', 'false_stops', 'peak_memory_bytes', 'disk_write_bytes', 'process_count']);

const taskFile = taskId => `${store}/${id(taskId)}.json`;
const text = (value, name, maximum = 4000) => nonempty(value, name, maximum);
const optionalText = (value, name, maximum = 4000) => value == null ? null : text(value, name, maximum);
const timestamp = () => new Date().toISOString();
const same = (first, second) => json(first) === json(second);

function unique(values, name, normalize = value => value, maximum = 1000) {
  assert(Array.isArray(values) && values.length <= maximum, `Invalid ${name}`);
  const result = values.map(normalize);
  assert(new Set(result).size === result.length, `Duplicate ${name}`);
  return result;
}

function reference(root, relative, config, { claim = false, changed = false } = {}) {
  const normalized = normalizeClaim(relative);
  safePath(root, normalized);
  const parts = normalized.toLowerCase().split('/').filter(Boolean);
  assert(!parts.some(part => part === '.git' || part === 'secrets' || part === 'credentials' || /^credentials[.-]/.test(part) || /^\.env(?:\.|$)/.test(part) || /^(id_rsa|id_ed25519)(?:\.|$)/.test(part)), `Protected reference: ${relative}`);
  for (const protectedPath of config.source.protectedPaths) {
    const protectedClaim = normalizeClaim(protectedPath);
    assert(!(claim ? overlaps(normalized, protectedClaim) : covers(protectedClaim, normalized)), `Protected reference: ${relative}`);
  }
  if (claim || changed) {
    assert(!overlaps(normalized, `${store}/`) && !overlaps(normalized, '.work/scopeway/locks/'), 'Task records and coordinator locks are managed by the task engine');
  }
  if (!claim) assert(!normalized.endsWith('/'), 'Evidence references require exact files');
  return normalized;
}

function proofFrom(value) {
  if (value == null) return undefined;
  assert(typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(key => ['commands', 'inputs'].includes(key)), 'Invalid criterion proof binding');
  const commands = unique(value.commands, 'proof command IDs', command => {
    assert(typeof command === 'string' && /^[a-z0-9][a-z0-9:._-]{0,100}$/.test(command), 'Invalid proof command ID'); return command;
  }, 20);
  const inputs = unique(value.inputs, 'proof inputs', input => {
    const normalized = normalizeClaim(input);
    assert(input === normalized && normalized !== '.' && !normalized.endsWith('/') && !/[?*]/.test(normalized), 'Proof inputs require exact canonical files');
    return normalized;
  }, 100);
  assert(commands.length && inputs.length, 'Proof bindings need commands and relevant source/test/data inputs');
  return { commands, inputs };
}

function criteriaFrom(value, previous = []) {
  const prior = new Map(previous.map(item => [item.id, item]));
  const result = unique(value, 'criteria', item => {
    assert(item && typeof item === 'object' && !Array.isArray(item), 'Invalid criterion');
    assert(Object.keys(item).every(key => ['id', 'outcome', 'required', 'status', 'evidence', 'proof'].includes(key)), 'Unsupported criterion field');
    assert(typeof item.id === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(item.id), 'Invalid criterion identifier');
    assert(item.required === undefined || typeof item.required === 'boolean', 'Invalid required criterion flag');
    const outcome = text(item.outcome, 'criterion outcome', 12000);
    const required = item.required !== false;
    const old = prior.get(item.id);
    const proof = proofFrom(item.proof === undefined ? old?.proof : item.proof);
    const retained = old && old.outcome === outcome && old.required === required && same(old.proof ?? null, proof ?? null);
    return { id: item.id, outcome, required, ...(proof ? { proof } : {}), status: retained ? old.status : 'pending', evidence: retained ? old.evidence : null };
  });
  assert(result.length && new Set(result.map(item => item.id)).size === result.length, 'Criteria need unique stable IDs');
  assert(result.some(item => item.required), 'A task needs at least one required criterion');
  return result;
}

function contract(task) {
  return {
    title: task.title, objective: task.objective, authorization: task.authorization,
    parentObjective: task.parentObjective, parentTask: task.parentTask, scope: task.scope,
    currentMilestone: task.currentMilestone, releaseOrder: task.releaseOrder,
    nextParentMilestone: task.nextParentMilestone, mode: task.mode,
    owns: task.owns, resources: task.resources, dependsOn: task.dependsOn,
    criteria: task.criteria.map(({ id: criterionId, outcome, required, proof }) => ({ id: criterionId, outcome, required, ...(proof ? { proof } : {}) }))
  };
}

function validateRecord(record, expectedId) {
  assert(record && record.schemaVersion === 1, `Unsupported task schema version: ${record?.schemaVersion}`);
  assert(id(record.id) === expectedId && states.has(record.state), 'Invalid task identity or state');
  text(record.title, 'task title', 240); text(record.objective, 'task objective', 12000);
  text(record.authorization, 'authorization reference'); text(record.scope, 'task scope', 12000);
  text(record.nextAction, 'next action', 12000);
  assert(Number.isSafeInteger(record.revision) && record.revision >= 1, 'Invalid task revision');
  assert(['solo', 'parallel'].includes(record.mode), 'Invalid task mode');
  assert(Array.isArray(record.history) && record.history.length === record.revision, 'Task history and revision disagree');
  for (let index = 0; index < record.history.length; index++) assert(record.history[index].revision === index + 1, 'Invalid task history revision');
  for (const field of ['owns', 'resources', 'dependsOn', 'criteria', 'amendments', 'observations']) assert(Array.isArray(record[field]), `Invalid task ${field}`);
  const criteria = criteriaFrom(record.criteria);
  assert(criteria.length === record.criteria.length, 'Invalid criterion list');
  for (const item of record.criteria) {
    assert(criterionStates.has(item.status) && (item.evidence === null || typeof item.evidence === 'string'), 'Invalid criterion evidence');
    if (item.proof !== undefined) assert(item.proof && same(proofFrom(item.proof), item.proof), 'Invalid recorded proof binding');
  }
  record.owns.forEach(normalizeClaim); record.dependsOn.forEach(id);
  assert((record.owner !== null) === heldStates.has(record.state), 'Task owner and state disagree');
  if (record.owner !== null) text(record.owner, 'owner', 120);
  assert(record.acceptanceIdentity === digest(json(contract(record))), 'Task contract identity disagrees');
  if (record.state === 'review' || record.state === 'done') assert(record.submission && typeof record.submission === 'object', 'Review and completion require a submission');
  if (record.submission) {
    const submission = record.submission;
    assert(Array.isArray(submission.criteria) && submission.criteria.length === record.criteria.length, 'Submission criterion coverage disagrees');
    assert(new Set(submission.criteria.map(item => item.id)).size === record.criteria.length, 'Submission criterion IDs disagree');
    for (const criterion of record.criteria) {
      const report = submission.criteria.find(item => item.id === criterion.id);
      assert(report && report.status === criterion.status && report.evidence === criterion.evidence, 'Submission and current criterion evidence disagree');
    }
    assert(Array.isArray(submission.checks) && Array.isArray(submission.changedFiles) && Array.isArray(submission.evidenceInputs), 'Invalid submission inputs');
    assert(submission.snapshots && submission.inputSnapshots && submission.review, 'Invalid submission evidence');
  }
  if (record.state === 'done') assert(record.criteria.filter(item => item.required).every(item => item.status === 'passed') && record.submission.checks.every(check => check.exitCode === 0 && check.status === 'passed'), 'Completed task retains unfinished acceptance or checks');
  return record;
}

export function getTask(root, taskId) {
  const config = loadConfig(root);
  return validateRecord(readJson(root, taskFile(taskId), config.resources.maxTaskBytes), taskId);
}

export function listTasks(root, options = {}) {
  const directory = safePath(root, store);
  if (!fs.existsSync(directory)) return [];
  assert(fs.statSync(directory).isDirectory(), 'Task store is not a directory');
  const records = fs.readdirSync(directory).filter(name => name.endsWith('.json')).sort().map(name => getTask(root, name.slice(0, -5)));
  const selected = records.filter(record => {
    if (options.task && record.id !== options.task) return false;
    if (options.state && !(Array.isArray(options.state) ? options.state : [options.state]).includes(record.state)) return false;
    if (options.owner && record.owner !== options.owner) return false;
    if (options.query && !`${record.id} ${record.title} ${record.objective}`.toLowerCase().includes(String(options.query).toLowerCase())) return false;
    return true;
  });
  if (options.limit !== undefined) assert(Number.isSafeInteger(options.limit) && options.limit > 0 && selected.length <= options.limit, 'Task list exceeds limit; narrow the query or increase the explicit limit');
  return selected;
}

export function resumeTask(root, taskId, { full = false } = {}) {
  const task = getTask(root, taskId);
  if (full) return { schemaVersion: 1, full: true, task };
  const { id: taskIdValue, title, objective, authorization, parentObjective, parentTask, scope, currentMilestone, releaseOrder, nextParentMilestone, state, revision, owner, owns, resources, dependsOn, nextAction, acceptanceIdentity, latestAmendment } = task;
  return {
    schemaVersion: 1, full: false,
    task: { id: taskIdValue, title, objective, authorization, parentObjective, parentTask, scope, currentMilestone, releaseOrder, nextParentMilestone, state, revision, owner, owns, resources, dependsOn, nextAction, acceptanceIdentity, latestAmendment, criteria: task.criteria.map(({ id: criterionId, status, required, proof }) => ({ id: criterionId, status, required, ...(proof ? { proof } : {}) })) },
    fullContext: `Read resume ${task.id} --full before implementation to load every criterion outcome and its evidence.`
  };
}

function dependenciesReady(root, task) {
  for (const dependency of task.dependsOn) assert(getTask(root, dependency).state === 'done', `Dependency is unfinished: ${dependency}`);
}

function claimsAvailable(root, task) {
  for (const other of listTasks(root)) {
    if (other.id === task.id || !heldStates.has(other.state)) continue;
    const collision = task.owns.find(first => other.owns.some(second => overlaps(first, second)));
    assert(!collision, `Ownership conflict with ${other.id}: ${collision}`);
    const resource = task.resources.find(value => other.resources.includes(value));
    assert(!resource, `Resource conflict with ${other.id}: ${resource}`);
  }
}

function requireOwner(task, actor) {
  assert(heldStates.has(task.state) && task.owner === actor, `Task ${task.id} is not held by ${actor}`);
}

function checkFrom(root, value, config, criterionIds) {
  assert(value && typeof value === 'object', 'Invalid check');
  const command = text(value.command, 'check command', 8000);
  const cwd = value.cwd === '.' ? '.' : reference(root, value.cwd, config, { claim: true }).replace(/\/$/, '');
  safePath(root, cwd, { allowRoot: cwd === '.' });
  assert(value.exitCode === null || Number.isSafeInteger(value.exitCode), 'Check exitCode must be an observed integer or null');
  const status = value.status ?? (value.exitCode === null ? 'not-run' : value.exitCode === 0 ? 'passed' : 'failed');
  assert(['passed', 'failed', 'interrupted', 'not-run', 'pending'].includes(status), 'Invalid check status');
  assert(status !== 'passed' || value.exitCode === 0, 'Passing check requires exit code zero');
  assert(value.exitCode !== 0 || status === 'passed', 'Zero exit code must be reported as passed');
  assert(value.exitCode === null || value.exitCode === 0 || status === 'failed' || status === 'interrupted', 'Nonzero check is a failure');
  const criteria = unique(value.criteria ?? [], 'check criteria', item => {
    assert(criterionIds.has(item), `Unknown check criterion: ${item}`); return item;
  });
  const inputFiles = unique(value.inputFiles ?? [], 'check input files', relative => reference(root, relative, config));
  return { command, cwd, exitCode: value.exitCode, status, outcome: text(value.outcome, 'check outcome', 12000), criteria, inputFiles, evidenceRef: value.evidenceRef == null ? null : reference(root, value.evidenceRef, config), ...(value.receipt === undefined ? {} : { receipt: reference(root, value.receipt, config) }) };
}

function executedProofs(root, task, checks) {
  const results = [], requiredInputs = new Map(), receipts = new Map();
  for (const criterion of task.criteria) for (const commandId of criterion.proof?.commands ?? []) {
    const inputs = requiredInputs.get(commandId) ?? new Set();
    criterion.proof.inputs.forEach(input => inputs.add(input)); requiredInputs.set(commandId, inputs);
  }
  if (task.criteria.some(criterion => criterion.proof)) for (const criterion of task.criteria) {
    if (criterion.required && !criterion.proof) results.push({ criterion: criterion.id, commandId: null, status: 'unmet', reason: 'Required criterion lacks an executed-proof binding.' });
  }
  for (const criterion of task.criteria) for (const commandId of criterion.proof?.commands ?? []) {
    const candidates = checks.filter(check => check.status === 'passed' && check.criteria.includes(criterion.id) && check.receipt);
    let verified, reason = 'No matching executed receipt was supplied.';
    for (const check of candidates) {
      const key = commandId + ':' + check.receipt;
      if (!receipts.has(key)) {
        try { receipts.set(key, { value: verifyCommandReceipt(root, check.receipt, { commandId, inputs: [...requiredInputs.get(commandId)] }) }); }
        catch (error) { receipts.set(key, { error: error.message }); }
      }
      const result = receipts.get(key);
      if (result.value) { verified = result.value; break; }
      reason = result.error;
    }
    results.push({ criterion: criterion.id, commandId, status: verified ? 'passed' : 'unmet', ...(verified ? { receipt: verified.receipt, inputs: verified.inputs } : { reason }) });
  }
  return results;
}

export function taskProofStatus(root, taskId) {
  const task = getTask(root, taskId);
  const proofs = executedProofs(root, task, task.submission?.checks ?? []);
  const unbound = task.criteria.filter(item => item.required && !item.proof).map(item => item.id);
  return { schemaVersion: 1, kind: 'task-proof-status', task: task.id, revision: task.revision,
    passed: unbound.length === 0 && proofs.filter(proof => task.criteria.find(item => item.id === proof.criterion).required).every(proof => proof.status === 'passed'),
    unboundRequired: unbound, requirements: task.criteria.map(({ id, outcome, required, proof, status }) => ({ id, instruction: outcome, required, ...(proof ? { proof } : {}), claimedStatus: status })), proofs,
    limitations: ['This inspects current registered execution evidence; it does not execute saved commands.', 'Receipts and local reviewer labels are cooperative evidence, not authenticated assertions or a guarantee that tests cover intent.', 'Unbound legacy tasks remain compatible, but this report does not certify their execution.'] };
}

function makeSubmission(root, task, payload, actor, config) {
  const changedFiles = unique(payload.changedFiles, 'changed files', relative => reference(root, relative, config, { changed: true }));
  for (const file of changedFiles) assert(task.owns.some(claim => covers(claim, file)), `Changed file is outside ownership: ${file}`);
  const criteriaIds = new Set(task.criteria.map(item => item.id));
  const reports = unique(payload.criteria, 'criterion reports', value => {
    assert(value && criteriaIds.has(value.id) && criterionStates.has(value.status), 'Invalid criterion report');
    if (value.outcome !== undefined) assert(value.outcome === task.criteria.find(item => item.id === value.id).outcome, 'Submission cannot change an acceptance outcome');
    return { id: value.id, status: value.status, evidence: text(value.evidence, 'criterion evidence', 12000) };
  });
  assert(reports.length === criteriaIds.size && new Set(reports.map(value => value.id)).size === criteriaIds.size, 'Submission must account for every criterion exactly once');
  const checks = unique(payload.checks, 'checks', value => checkFrom(root, value, config, criteriaIds));
  for (const check of checks.filter(item => item.status !== 'passed')) {
    for (const criterionId of check.criteria) {
      const report = reports.find(item => item.id === criterionId);
      if (report.status === 'passed') { report.reportedStatus = 'passed'; report.status = 'unmet'; }
    }
  }
  const proofs = executedProofs(root, task, checks);
  for (const proof of proofs.filter(proof => proof.status !== 'passed')) {
    const report = reports.find(item => item.id === proof.criterion);
    if (report.status === 'passed') { report.reportedStatus = 'passed'; report.status = 'unmet'; }
    const explanation = ` Executed proof ${proof.commandId ?? 'binding'} is unmet: ${proof.reason}`;
    if (report.evidence.length + explanation.length <= 12000) report.evidence += explanation;
  }
  assert(payload.review && typeof payload.review === 'object', 'Submission needs a review');
  const review = { actor: text(payload.review.actor, 'review actor', 120), method: text(payload.review.method, 'review method', 120), evidence: text(payload.review.evidence, 'review evidence', 12000) };
  assert(payload.evidenceInputs === undefined || Array.isArray(payload.evidenceInputs), 'Invalid evidence inputs');
  const evidenceInputs = unique([...new Set(['.scopeway/config.json', ...(payload.evidenceInputs ?? []), ...checks.flatMap(item => item.inputFiles), ...task.criteria.flatMap(item => item.proof?.inputs ?? []), ...proofs.filter(item => item.status === 'passed').flatMap(item => [...item.inputs, item.receipt])])], 'evidence inputs', relative => reference(root, relative, config));
  return {
    actor, at: timestamp(), summary: text(payload.summary, 'submission summary', 12000), changedFiles, criteria: reports,
    checks, ...(proofs.length ? { proofs } : {}), review, limitations: unique(payload.limitations ?? [], 'limitations', value => text(value, 'limitation', 4000)),
    nextAction: text(payload.nextAction, 'next action', 12000), integrationEvidence: optionalText(payload.integrationEvidence, 'integration evidence', 12000),
    acceptanceIdentity: task.acceptanceIdentity, snapshots: snapshot(root, changedFiles), evidenceInputs, inputSnapshots: snapshot(root, evidenceInputs)
  };
}

function observationsFrom(root, values, config) {
  return unique(values ?? [], 'observations', value => {
    assert(value && typeof value === 'object' && observationMetrics.has(value.metric), 'Invalid observation metric');
    assert(value.value === null || typeof value.value === 'number' && Number.isFinite(value.value) && value.value >= 0, 'Observation is a nonnegative number or unknown null');
    return { caseId: text(value.caseId, 'observation case', 120), metric: value.metric, value: value.value, source: text(value.source, 'observation source', 120), evidence: text(value.evidence, 'observation evidence', 4000), evidenceRef: value.evidenceRef == null ? null : reference(root, value.evidenceRef, config) };
  });
}

function startTask(root, taskId, payload, actor, config) {
  const file = safePath(root, taskFile(taskId));
  assert(!fs.existsSync(file), `Task already exists: ${taskId}`);
  assert(payload.schemaVersion === undefined || payload.schemaVersion === 1, 'Unsupported task spec version');
  if (payload.id !== undefined) assert(payload.id === taskId, 'Task spec ID disagrees');
  const title = text(payload.title, 'task title', 240);
  const objective = text(payload.objective ?? title, 'task objective', 12000);
  const mode = payload.mode ?? 'solo';
  assert(['solo', 'parallel'].includes(mode), 'Invalid task mode');
  const task = {
    schemaVersion: 1, id: taskId, title, objective, authorization: text(payload.authorization, 'authorization reference'),
    parentObjective: optionalText(payload.parentObjective, 'parent objective', 12000), parentTask: payload.parentTask == null ? null : id(payload.parentTask),
    scope: text(payload.scope ?? objective, 'task scope', 12000), currentMilestone: optionalText(payload.currentMilestone ?? payload.milestone, 'current milestone'),
    releaseOrder: unique(payload.releaseOrder ?? [], 'release order', value => text(value, 'release milestone')),
    nextParentMilestone: optionalText(payload.nextParentMilestone, 'next parent milestone'),
    mode, state: 'planned', revision: 0, owner: null,
    owns: unique(payload.owns ?? [], 'ownership claims', relative => reference(root, relative, config, { claim: true })),
    resources: unique(payload.resources ?? [], 'resource claims', value => text(value, 'resource claim', 240)),
    dependsOn: unique(payload.dependsOn ?? [], 'dependencies', id), criteria: criteriaFrom(payload.criteria),
    nextAction: text(payload.nextAction ?? `Claim ${taskId} and implement the current acceptance contract.`, 'next action', 12000),
    acceptanceIdentity: null, latestAmendment: null, amendments: [], observations: [], submission: null, history: [], createdAt: timestamp(), updatedAt: timestamp()
  };
  assert(!task.dependsOn.includes(taskId) && task.parentTask !== taskId, 'A task cannot depend on or parent itself');
  for (const criterion of task.criteria) for (const input of criterion.proof?.inputs ?? []) reference(root, input, config);
  task.acceptanceIdentity = digest(json(contract(task)));
  return { task, summary: 'Created task contract', details: { contract: contract(task) } };
}

function amendTask(root, task, payload, config) {
  assert(!task.owner && !terminalStates.has(task.state), 'Amendment requires an unfinished unclaimed task');
  const reason = text(payload.reason, 'amendment reason');
  const authorization = text(payload.authorization, 'amendment authorization reference');
  const priorContract = contract(task);
  const priorCriteria = structuredClone(task.criteria);
  for (const [field, maximum] of [['title', 240], ['objective', 12000], ['scope', 12000]]) if (payload[field] !== undefined) task[field] = text(payload[field], field, maximum);
  for (const field of ['parentObjective', 'currentMilestone', 'nextParentMilestone']) if (payload[field] !== undefined) task[field] = optionalText(payload[field], field, 12000);
  if (payload.parentTask !== undefined) task.parentTask = payload.parentTask === null ? null : id(payload.parentTask);
  if (payload.releaseOrder !== undefined) task.releaseOrder = unique(payload.releaseOrder, 'release order', value => text(value, 'release milestone'));
  if (payload.owns !== undefined) task.owns = unique(payload.owns, 'ownership claims', value => reference(root, value, config, { claim: true }));
  if (payload.resources !== undefined) task.resources = unique(payload.resources, 'resource claims', value => text(value, 'resource claim', 240));
  if (payload.dependsOn !== undefined) task.dependsOn = unique(payload.dependsOn, 'dependencies', id);
  if (payload.criteria !== undefined) {
    const next = criteriaFrom(payload.criteria, task.criteria);
    const removesProof = task.criteria.some(previous => previous.proof && !next.some(item => item.id === previous.id && item.proof));
    assert(!removesProof || payload.allowProofRemoval === true, 'Proof removal requires explicit allowProofRemoval and the authorizing amendment reason');
    task.criteria = next;
  }
  for (const criterion of task.criteria) for (const input of criterion.proof?.inputs ?? []) reference(root, input, config);
  assert(!task.dependsOn.includes(task.id) && task.parentTask !== task.id, 'A task cannot depend on or parent itself');
  task.authorization = authorization;
  task.submission = null;
  if (payload.nextAction !== undefined) task.nextAction = text(payload.nextAction, 'next action', 12000);
  task.acceptanceIdentity = digest(json(contract(task)));
  const amendment = { revision: task.revision + 1, at: timestamp(), reason, authorization, priorContract, priorCriteria, contract: contract(task), nextAction: task.nextAction };
  task.amendments.push(amendment);
  task.latestAmendment = { revision: amendment.revision, reason, authorization, nextAction: task.nextAction };
  return { summary: reason, details: { amendment } };
}

function finishChecks(root, task, config) {
  assert(task.state === 'review' && task.submission, 'Completion requires a current review submission');
  dependenciesReady(root, task);
  const submission = task.submission;
  submission.changedFiles.forEach(value => reference(root, value, config, { changed: true }));
  submission.evidenceInputs.forEach(value => reference(root, value, config));
  assert(submission.acceptanceIdentity === task.acceptanceIdentity, 'Acceptance changed after submission');
  assert(task.criteria.filter(item => item.required).every(item => item.status === 'passed'), 'Required acceptance remains unfinished');
  const proofs = executedProofs(root, task, submission.checks).filter(proof => {
    const criterion = task.criteria.find(item => item.id === proof.criterion);
    return criterion.required || criterion.status === 'passed';
  });
  assert(proofs.every(proof => proof.status === 'passed'), 'Required executed proof is missing, failed or stale; verify and submit again');
  assert(submission.checks.every(item => item.status === 'passed' && item.exitCode === 0), 'Required checks are failed, pending or unexecuted');
  assert(same(snapshot(root, submission.changedFiles), submission.snapshots), 'Changed files drifted after submission; verify and submit again');
  assert(same(snapshot(root, submission.evidenceInputs), submission.inputSnapshots), 'Evidence inputs drifted after submission; verify and submit again');
  if (task.mode === 'parallel') {
    assert(submission.review.actor !== task.owner && submission.review.method === 'independent', 'Parallel work needs review by a different actor');
    assert(submission.integrationEvidence, 'Parallel work needs composed integration evidence');
  }
}

export function mutateTask(root, requestedAction, taskId, payload = {}, options = {}) {
  const action = ({ blocked: 'block', user_pause: 'pause', cancelled: 'cancel', recover: 'recover' })[requestedAction] ?? requestedAction;
  assert(['start', 'claim', 'note', 'submit', 'amend', 'complete', 'handoff', 'block', 'pause', 'cancel', 'recover'].includes(action), `Unknown task action: ${requestedAction}`);
  assert(payload && typeof payload === 'object' && !Array.isArray(payload), 'Task payload must be an object');
  const actor = text(options.actor ?? 'agent', 'actor', 120);
  assert(Number.isSafeInteger(options.expect) && options.expect >= 0, 'Mutation needs an explicit expected revision');
  id(taskId);
  return withLock(root, 'tasks', () => {
    const config = loadConfig(root);
    let task, summary, details = {};
    if (action === 'start') {
      assert(options.expect === 0, 'New task expects revision zero');
      ({ task, summary, details } = startTask(root, taskId, payload, actor, config));
    } else {
      task = getTask(root, taskId);
      assert(task.revision === options.expect, `Stale task revision: expected ${options.expect}, current ${task.revision}`);
      assert(!terminalStates.has(task.state), `Task is immutable in state ${task.state}`);
      if (action === 'claim') {
        assert(!task.owner && ['planned', 'handoff', 'blocked', 'paused'].includes(task.state), 'Task is already held');
        if (task.state === 'paused') assert(payload.userResume === true && payload.authorization, 'A user pause requires an explicit authorized user resume');
        task.owns.forEach(value => reference(root, value, config, { claim: true }));
        dependenciesReady(root, task); claimsAvailable(root, task);
        details = { priorState: task.state, priorOwner: task.owner };
        task.state = 'active'; task.owner = actor; task.submission = null;
        summary = 'Claimed task and declared resources';
      } else if (action === 'amend') {
        ({ summary, details } = amendTask(root, task, payload, config));
      } else if (action === 'recover') {
        assert(task.owner && heldStates.has(task.state), 'Recovery requires an interrupted claimed task');
        assert(payload.ownerStopped === true, 'Recovery requires explicit confirmation that the previous writer stopped');
        summary = text(payload.summary ?? payload.reason, 'recovery summary');
        details = { priorOwner: task.owner, reason: text(payload.reason, 'recovery reason'), ownerStopped: true };
        task.state = 'handoff'; task.owner = null; task.submission = null;
        task.nextAction = text(payload.nextAction, 'next action', 12000);
      } else if (action === 'cancel' || action === 'pause') {
        assert(payload.userRequested === true && payload.authorization, `${action} requires an explicit user request and authorization reference`);
        if (task.owner) requireOwner(task, actor);
        summary = text(payload.summary ?? payload.reason, `${action} summary`);
        details = { reason: text(payload.reason, `${action} reason`), authorization: text(payload.authorization, `${action} authorization`), priorState: task.state };
        task.nextAction = text(payload.nextAction, 'next action', 12000);
        task.state = action === 'pause' ? 'paused' : 'cancelled'; task.owner = null;
      } else {
        requireOwner(task, actor);
        if (action === 'note') {
          summary = text(payload.summary, 'note summary', 12000);
          task.nextAction = text(payload.nextAction, 'next action', 12000);
          if (payload.checkpoint !== undefined) {
            assert(payload.checkpoint && typeof payload.checkpoint === 'object' && !Array.isArray(payload.checkpoint), 'Invalid checkpoint');
            const checkpoint = {};
            for (const field of ['objective', 'decisions', 'blockers']) if (payload.checkpoint[field] !== undefined) checkpoint[field] = text(payload.checkpoint[field], `checkpoint ${field}`, 12000);
            checkpoint.references = unique(payload.checkpoint.references ?? [], 'checkpoint references', value => reference(root, value, config));
            checkpoint.revision = task.revision + 1; checkpoint.acceptanceIdentity = task.acceptanceIdentity; checkpoint.nextAction = task.nextAction;
            details.checkpoint = checkpoint;
          }
          const observations = observationsFrom(root, payload.observations, config);
          task.observations.push(...observations.map(value => ({ ...value, at: timestamp(), revision: task.revision + 1, actor })));
          if (observations.length) details.observations = observations;
        } else if (action === 'submit') {
          const submission = makeSubmission(root, task, payload, actor, config);
          for (const report of submission.criteria) {
            const criterion = task.criteria.find(item => item.id === report.id);
            criterion.status = report.status; criterion.evidence = report.evidence;
          }
          task.submission = submission; task.state = 'review'; task.nextAction = submission.nextAction;
          summary = submission.summary; details = { submission: structuredClone(submission) };
        } else if (action === 'complete') {
          finishChecks(root, task, config);
          task.state = 'done'; task.owner = null;
          summary = text(payload.summary ?? task.submission.summary, 'completion summary', 12000);
          if (payload.nextAction !== undefined) task.nextAction = text(payload.nextAction, 'next action', 12000);
          details = { acceptanceIdentity: task.acceptanceIdentity, submissionAt: task.submission.at };
        } else {
          assert(action === 'handoff' || action === 'block', 'Unsupported owner action');
          summary = text(payload.summary ?? payload.reason, `${action} summary`, 12000);
          task.nextAction = text(payload.nextAction, 'next action', 12000);
          const reason = text(payload.reason, `${action} reason`);
          if (action === 'block') assert(['missing-input', 'ownership-conflict', 'host-refusal', 'execution-limit', 'missing-authority', 'external-dependency'].includes(payload.blockerType), 'Block requires a concrete blocking boundary, not merely a failed strategy');
          details = { reason, blockerType: action === 'block' ? payload.blockerType : null, priorState: task.state };
          task.state = action === 'block' ? 'blocked' : 'handoff'; task.owner = null;
        }
      }
    }
    task.revision++;
    task.updatedAt = timestamp();
    task.history.push({ revision: task.revision, at: task.updatedAt, actor, action, summary, nextAction: task.nextAction, details });
    validateRecord(task, taskId);
    assert(Buffer.byteLength(json(task)) <= config.resources.maxTaskBytes, 'Task exceeds configured size; preserve evidence externally and reduce the new payload');
    writeAtomic(root, taskFile(taskId), task);
    return task;
  });
}
