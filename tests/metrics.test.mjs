import test from 'node:test';
import assert from 'node:assert/strict';
import { collectUsage, aggregateRuns, compareEvaluations, evaluateTaskRecord } from '../src/metrics.mjs';

test('benchmark aggregate withholds deltas on an accepted output after timeout',()=>{
  const usage={complete:true,input_tokens:75,output_tokens:25};
  const baseline={arm:'baseline',scenario:'example',repetition:1,execution:{status:'completed',timedOut:false},
    acceptance:{accepted:true},usage,elapsedMs:120};
  const treatment={...baseline,arm:'treatment',elapsedMs:60};
  assert.deepEqual(aggregateRuns([baseline,treatment]).comparison,{
    acceptancePreserved:true,tokenReductionPercent:0,elapsedReductionPercent:50
  });
  const partial={...baseline,execution:{status:'failed',timedOut:true}};
  const observed=aggregateRuns([partial,treatment]);
  assert.equal(observed.arms.baseline.elapsedMs,120);
  assert.deepEqual(observed.comparison,{acceptancePreserved:true,tokenReductionPercent:null,elapsedReductionPercent:null});
});

test('benchmark aggregate cannot swap accepted workloads between arms',()=>{
  const completed={execution:{status:'completed'},elapsedMs:100,usage:{complete:true,input_tokens:80,output_tokens:20},repetition:1};
  const sample=(scenario,arm,accepted)=>({...completed,scenario,arm,acceptance:{accepted}});
  const result=aggregateRuns([
    sample('first','baseline',true),sample('first','treatment',false),
    sample('second','baseline',false),sample('second','treatment',true)
  ]);
  assert.equal(result.arms.baseline.accepted,1);
  assert.equal(result.arms.treatment.accepted,1);
  assert.deepEqual(result.comparison,{acceptancePreserved:false,tokenReductionPercent:null,elapsedReductionPercent:null});
});

test('benchmark treats missing time and ungraded cases as unknown',()=>{
  const available={repetition:1,scenario:'sample',execution:{status:'completed'},acceptance:{accepted:true},elapsedMs:100,evaluationMs:30};
  const missingTime=aggregateRuns([{...available,arm:'baseline'},{...available,arm:'treatment',elapsedMs:null,evaluationMs:1000}]);
  assert.equal(missingTime.arms.treatment.evaluationMs,1000);
  assert.equal(missingTime.comparison.elapsedReductionPercent,null);
  const ungraded={...available,repetition:2,acceptance:{accepted:false,criteria:[{status:'untested'}]}};
  const mixed=aggregateRuns([{...available,arm:'baseline'},{...available,arm:'treatment'},
    {...ungraded,arm:'baseline'},{...ungraded,arm:'treatment'}]);
  assert.equal(mixed.arms.baseline.ungraded,1);
  assert.equal(mixed.arms.baseline.acceptanceRate,1);
  assert.equal(mixed.comparison.elapsedReductionPercent,null);
});

test('usage keeps missing telemetry unknown and never double counts cache', () => {
  assert.equal(collectUsage([]).input_tokens, null);
  const result = collectUsage([{ type:'turn.completed',usage:{input_tokens:100,cached_input_tokens:40,output_tokens:20} }]);
  assert.equal(result.uncached_input_tokens, 60); assert.equal(result.billableTotalKnownTokens, 120); assert.equal(result.reasoning_tokens, null);
  assert.equal(collectUsage([{type:'turn.completed',usage:{input_tokens:10,cached_input_tokens:20,output_tokens:0}}]).complete, false);
});

test('failed attempts count toward effort per accepted task', () => {
  const usage = { complete:true,input_tokens:100,output_tokens:20 };
  const result = aggregateRuns([{arm:'baseline',acceptance:{accepted:false},usage,elapsedMs:100},{arm:'baseline',acceptance:{accepted:true},usage,elapsedMs:100},{arm:'treatment',acceptance:{accepted:true},usage,elapsedMs:90}]);
  assert.equal(result.arms.baseline.tokensPerAccepted, 240);
  assert.equal(result.arms.treatment.tokensPerAccepted, 120);
  assert.equal(result.comparison.acceptancePreserved, false);
  assert.throws(() => compareEvaluations({kind:'x',acceptanceSha256:'a'}, {kind:'x',acceptanceSha256:'b'}), /matching/);
});

test('failed, cancelled and unfinished turns cannot be hidden by later usage', () => {
  const completed = {type:'turn.completed',usage:{input_tokens:100,cached_input_tokens:10,output_tokens:20}};
  for (const missing of [
    {type:'turn.failed'}, {type:'turn.aborted'}, {type:'turn.cancelled'}, {type:'turn.interrupted'}, {type:'error'}
  ]) {
    const usage = collectUsage([missing,completed]);
    assert.equal(usage.complete, false);
    assert.equal(usage.input_tokens, null);
    assert.equal(usage.billableTotalKnownTokens, null);
  }
  const unfinished = collectUsage([{type:'turn.started'},completed,{type:'turn.started'}]);
  assert.equal(unfinished.complete, false);
  assert.equal(collectUsage([completed],{executionComplete:false}).complete, false);
  const knownFailure = collectUsage([{type:'turn.failed',usage:{input_tokens:5,cached_input_tokens:0,output_tokens:1}},completed]);
  assert.equal(knownFailure.complete, true);
  assert.equal(knownFailure.billableTotalKnownTokens, 126);
});

test('task metrics propagate unknown current cases and count corrected history only once', () => {
  const unknown = {caseId:'first',metric:'model_tokens',value:null,source:'host',evidence:'No usage'};
  const known = {...unknown,caseId:'second',value:30,evidence:'Usage receipt'};
  const task = {id:'metrics',revision:1,state:'active',criteria:[],history:[{details:{observations:[unknown,known]}}],observations:[unknown,known]};
  const missing = evaluateTaskRecord(task);
  assert.equal(missing.metrics.model_tokens.value,null);
  assert.deepEqual(missing.metrics.model_tokens.cases,['first','second']);
  assert.deepEqual(compareEvaluations(missing,missing).metrics.model_tokens,{status:'unknown-or-incomparable'});
  const correction = {...unknown,value:20,evidence:'Recovered usage receipt'};
  task.history.push({details:{observations:[correction]}});
  task.observations.push(correction);
  const repaired = evaluateTaskRecord(task);
  assert.equal(repaired.metrics.model_tokens.value,50);
  assert.deepEqual(repaired.metrics.model_tokens.cases,['first','second']);
  assert.deepEqual(compareEvaluations(repaired,repaired).metrics.model_tokens,{before:50,after:50,delta:0});
});
