import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {runBenchmark} from '../src/bench.mjs';
import {packageRoot,safePath} from '../src/lib.mjs';

function workspace(t) {
  const base = safePath(packageRoot(),'.work/benchmark-runner-tests');
  fs.mkdirSync(base,{recursive:true});
  const root = fs.mkdtempSync(path.join(base,'case-'));
  t.after(() => {
    const resolved = fs.realpathSync(root);
    assert.equal(path.dirname(resolved),fs.realpathSync(base));
    assert.match(path.basename(resolved),/^case-[a-z0-9]+$/i);
    fs.rmSync(resolved,{recursive:true,force:true});
  });
  return root;
}

const result = overrides => ({exitCode:0,signal:null,timedOut:false,elapsedMs:10,output:'synthetic client 1.0',errorOutput:'',outputBytes:12,processTreeTermination:null,...overrides});

test('both matched workspaces and all treatment setup finish before timed execution', async t => {
  const root = workspace(t);
  let calls = 0;
  const execute = async (executable,args,options) => {
    assert.equal(executable,'codex');
    if(args[0] === '--version') return result();
    calls++;
    const pair = path.join(root,'.work/scopeway/benchmarks/prepared/bug-fix-1');
    for(const arm of ['baseline','treatment']) assert.equal(fs.existsSync(path.join(pair,arm,'.git')),true);
    assert.equal(fs.existsSync(path.join(pair,'treatment','.scopeway/install.json')),true);
    assert.equal(fs.existsSync(path.join(pair,'baseline','.scopeway')),false);
    if(calls === 1) for(const file of ['README.md','package.json','src/jobs.mjs','test/jobs.test.mjs']) {
      assert.deepEqual(fs.readFileSync(path.join(pair,'baseline',file)),fs.readFileSync(path.join(pair,'treatment',file)));
    }
    const frozen = JSON.parse(fs.readFileSync(path.join(path.dirname(pair),'manifest.json'),'utf8'));
    assert.equal(frozen.preparations[0].completedBeforeAgentRun,true);
    options.onLine(JSON.stringify({type:'turn.started'}));
    options.onLine(JSON.stringify({type:'turn.completed',usage:{input_tokens:5,cached_input_tokens:0,output_tokens:2}}));
    return result();
  };
  const report = await runBenchmark(root,{live:true,model:'synthetic-only',id:'prepared'}, {execute,evaluate:async()=>({accepted:true,criteria:[]})});
  assert.equal(calls,2);
  assert.equal(report.status,'completed');
  assert.equal(report.runs[0].elapsedMs,10);
  assert.equal(report.runs[1].elapsedMs,10);
  assert.equal(report.runs[1].setupMs >= 0,true);
  assert.equal(report.summary.arms.treatment.totalTokens,7);
  assert.equal(report.preparations.length,1);
  for(const run of report.runs) assert.equal(run.agentStartedAt >= report.preparations[0].completedAt,true);
});

test('unconfirmed timeout preserves the workspace without grading or producing a patch', async t => {
  const root = workspace(t);
  let evaluated = 0,executed = 0;
  const execute = async (executable,args,options) => {
    if(args[0] === '--version') return result();
    executed++;
    options.onLine(JSON.stringify({type:'turn.started'}));
    return result({exitCode:null,timedOut:true,processTreeTermination:{required:true,confirmed:false,reason:'Synthetic unconfirmed owner'}});
  };
  const report = await runBenchmark(root,{live:true,model:'synthetic-only',id:'unconfirmed'}, {execute,evaluate:async()=>{evaluated++;return {accepted:true};}});
  assert.equal(executed,1);
  assert.equal(evaluated,0);
  assert.equal(report.status,'stopped-unconfirmed-process');
  assert.equal(report.runs[0].acceptance.accepted,null);
  assert.equal(report.runs[0].usage.complete,false);
  assert.equal(report.runs[0].patchSha256,null);
  const pair = path.join(root,'.work/scopeway/benchmarks/unconfirmed/bug-fix-1');
  assert.equal(fs.existsSync(path.join(pair,'baseline.patch')),false);
  assert.equal(fs.existsSync(path.join(pair,'baseline/src/jobs.mjs')),true);
});

test('known failed-turn usage is measured independently of execution acceptance', async t => {
  const root = workspace(t);
  const execute = async (executable,args,options) => {
    if(args[0] === '--version') return result();
    options.onLine(JSON.stringify({type:'turn.started'}));
    options.onLine(JSON.stringify({type:'turn.failed',error:{message:'Synthetic failed task'},usage:{input_tokens:9,cached_input_tokens:0,output_tokens:1}}));
    return result({exitCode:1});
  };
  const report = await runBenchmark(root,{live:true,model:'synthetic-only',id:'failed-turn'}, {execute,evaluate:async()=>({accepted:false,criteria:[]})});
  assert.equal(report.runs.every(run=>run.execution.status === 'failed'),true);
  assert.equal(report.runs.every(run=>run.acceptance.accepted === false),true);
  assert.equal(report.runs.every(run=>run.usage.complete),true);
  assert.equal(report.summary.arms.baseline.totalTokens,10);
  assert.equal(report.summary.arms.baseline.tokensPerAccepted,null);
});
