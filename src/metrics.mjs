import { assert, digest } from './lib.mjs';

const usageFields = ['input_tokens','cached_input_tokens','output_tokens','reasoning_tokens'];
export function collectUsage(events, { executionComplete = true } = {}) {
  const terminalTypes = new Set(['turn.completed','turn.failed','turn.aborted','turn.cancelled','turn.interrupted']);
  const turns = events.filter(event => terminalTypes.has(event.type)).map(event => event.usage ?? null);
  const started = events.filter(event => event.type === 'turn.started').length;
  const sum = key => {
    if (!turns.every(turn => turn && Number.isSafeInteger(turn[key]) && turn[key] >= 0)) return null;
    const total = turns.reduce((value, turn) => value + turn[key], 0);
    return Number.isSafeInteger(total) ? total : null;
  };
  const reported = Object.fromEntries(usageFields.map(key => [key, sum(key)]));
  const valid = executionComplete && turns.length > 0 && started <= turns.length && !events.some(event => event.type === 'error') && turns.every(turn => turn && turn.cached_input_tokens <= turn.input_tokens) && ['input_tokens','cached_input_tokens','output_tokens'].every(key => reported[key] !== null) && Number.isSafeInteger(reported.input_tokens + reported.output_tokens);
  const totals = Object.fromEntries(usageFields.map(key => [key, valid ? reported[key] : null]));
  return { complete: valid, turns: turns.length, ...totals, uncached_input_tokens: valid ? totals.input_tokens - totals.cached_input_tokens : null, billableTotalKnownTokens: valid ? totals.input_tokens + totals.output_tokens : null, note: 'Cached input is a subset of input. Reasoning may be included in output and is not added again. Failed or unfinished attempts without complete usage keep aggregate fields unknown.' };
}

export function evaluateTaskRecord(task) {
  const latest = new Map();
  for (const event of [...(task.events ?? []), ...(task.history ?? [])]) for (const observation of event.observations ?? event.details?.observations ?? []) latest.set(`${observation.caseId}:${observation.metric}`, observation);
  for(const observation of task.observations ?? []) latest.set(`${observation.caseId}:${observation.metric}`,observation);
  const metrics = {};
  for (const value of latest.values()) {
    const entry = metrics[value.metric] ?? { value: 0, cases: [], sources: [], evidence: [] };
    entry.value = entry.value === null || value.value === null ? null : entry.value + value.value;
    entry.cases.push(value.caseId);
    if (!entry.sources.includes(value.source)) entry.sources.push(value.source);
    entry.evidence.push(value.evidence); metrics[value.metric] = entry;
  }
  return { schemaVersion: 1, kind: 'task-evaluation', task: task.id, revision: task.revision, acceptanceSha256: digest(JSON.stringify(task.criteria.map(({id,outcome,required}) => ({id,outcome,required})))), outcome: { state: task.state, passed: task.criteria.filter(item => item.status === 'passed').map(item => item.id), unfinished: task.criteria.filter(item => item.required && item.status !== 'passed').map(item => item.id) }, metrics, limitations: ['Observations and actor labels are cooperative records, not authenticated telemetry.', 'Absent metrics are unknown; unit tests do not establish agent efficiency.'] };
}

export function compareEvaluations(baseline, treatment) {
  assert(baseline.kind === treatment.kind && baseline.acceptanceSha256 === treatment.acceptanceSha256, 'Comparisons require matching acceptance');
  const metrics = {};
  for (const name of new Set([...Object.keys(baseline.metrics), ...Object.keys(treatment.metrics)])) {
    const before = baseline.metrics[name], after = treatment.metrics[name];
    const same = before && after && before.value !== null && after.value !== null && JSON.stringify([...before.cases].sort()) === JSON.stringify([...after.cases].sort()) && JSON.stringify([...before.sources].sort()) === JSON.stringify([...after.sources].sort());
    metrics[name] = same ? { before: before.value, after: after.value, delta: after.value - before.value } : { status: 'unknown-or-incomparable' };
  }
  return { schemaVersion: 1, kind: 'task-comparison', outcome: { baseline: baseline.outcome, treatment: treatment.outcome }, metrics };
}

export function aggregateRuns(runs) {
  const known=run=>typeof run.acceptance?.accepted==='boolean'&&run.acceptance.evaluated!==false&&
    !run.acceptance.criteria?.some(criterion=>criterion.status==='untested');
  const measured=value=>Number.isFinite(value)&&value>=0;
  const arms = {};
  for (const arm of ['baseline','treatment']) {
    const selected = runs.filter(run => run.arm === arm);
    const evaluated = selected.filter(known);
    const accepted = evaluated.filter(run => run.acceptance.accepted).length;
    const usageComplete = selected.length > 0 && selected.every(run => run.usage?.complete&&measured(run.usage.input_tokens)&&measured(run.usage.output_tokens));
    const elapsedMs = selected.length && selected.every(run => measured(run.elapsedMs))
      ? selected.reduce((sum, run) => sum + run.elapsedMs, 0) : null;
    const evaluationMs = selected.length && selected.every(run => measured(run.evaluationMs))
      ? selected.reduce((sum, run) => sum + run.evaluationMs, 0) : null;
    const totalTokens = usageComplete ? selected.reduce((sum, run) => sum + run.usage.input_tokens + run.usage.output_tokens, 0) : null;
    arms[arm] = { attempted:selected.length, evaluated:evaluated.length, ungraded:selected.length-evaluated.length,
      accepted, acceptanceRate:evaluated.length?accepted/evaluated.length:null, usageComplete, totalTokens, elapsedMs, evaluationMs,
      tokensPerAccepted:usageComplete&&accepted?totalTokens/accepted:null, msPerAccepted:elapsedMs!==null&&accepted?elapsedMs/accepted:null };
  }
  const matches=new Map();
  let identitiesValid=true;
  for(const run of runs) {
    if(!['baseline','treatment'].includes(run.arm)||typeof run.scenario!=='string'||
      !Number.isInteger(run.repetition)||run.repetition<1) { identitiesValid=false; break; }
    const key=JSON.stringify([run.scenario,run.repetition]), pair=matches.get(key)??{};
    if(Object.hasOwn(pair,run.arm)) { identitiesValid=false; break; }
    pair[run.arm]=run;
    matches.set(key,pair);
  }
  const pairs=[...matches.values()];
  const matched=identitiesValid&&pairs.length>0&&pairs.every(pair=>pair.baseline&&pair.treatment);
  const comparable=matched&&arms.baseline.accepted>0&&pairs.every(({baseline,treatment})=>
    known(baseline)&&known(treatment)&&baseline.acceptance.accepted===treatment.acceptance.accepted)&&
    runs.every(run=>run.execution?.status==='completed'&&!run.execution.timedOut);
  const comparison={acceptancePreserved:matched&&pairs.every(({baseline,treatment})=>
    known(baseline)&&known(treatment)&&
    (!baseline.acceptance.accepted||treatment.acceptance.accepted)),
    tokenReductionPercent:comparable&&arms.baseline.tokensPerAccepted>0&&arms.treatment.tokensPerAccepted!==null
      ?100*(1-arms.treatment.tokensPerAccepted/arms.baseline.tokensPerAccepted):null,
    elapsedReductionPercent:comparable&&arms.baseline.msPerAccepted>0&&arms.treatment.msPerAccepted!==null
      ?100*(1-arms.treatment.msPerAccepted/arms.baseline.msPerAccepted):null};
  return { schemaVersion:2, arms, comparison, note:'Effort includes failed attempts. Acceptance rates use evaluated attempts. Agent and evaluator time are separate. Zero accepted tasks has no per-accepted denominator.' };
}
