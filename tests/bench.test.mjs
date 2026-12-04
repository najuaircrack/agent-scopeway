import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {runBenchmark} from '../src/bench.mjs';
import {pairedAnalytics} from '../bench/paired-report.mjs';
import {digest,packageRoot,safePath} from '../src/lib.mjs';
import {execute as executeProcess} from '../src/commands.mjs';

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

test('paired analytics only calculates deltas for comparable observed results', () => {
  const baseline={execution:'completed',normalTest:{passed:true},behavior:{accepted:true},agentElapsedMs:100,
    usage:{total:1000,uncached:300},commands:{attempts:10}};
  const treatment={...baseline,agentElapsedMs:90,usage:{total:null,uncached:null},commands:{attempts:12}};
  const regression={arms:{baseline:{eligible:true},treatment:{eligible:true}}};
  assert.deepEqual(pairedAnalytics({baseline,treatment},regression),{
    completeAcceptedPair:true,agentElapsedMs:{difference:-10,percent:-10},totalTokens:null,uncachedInputTokens:null,
    commandAttempts:{difference:2,percent:20}
  });
  assert.equal(pairedAnalytics({baseline,treatment}).completeAcceptedPair,false);
  assert.deepEqual(pairedAnalytics({baseline,treatment:{...treatment,execution:'timed-out'}},regression),{
    completeAcceptedPair:false,agentElapsedMs:null,totalTokens:null,uncachedInputTokens:null,commandAttempts:null
  });
});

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
    assert.match(frozen.evaluatorIdentity['bench/evaluators.mjs'],/^[a-f0-9]{64}$/);
    assert.match(frozen.evaluatorIdentity['bench/quality/probe-dependency-plan.mjs'],/^[a-f0-9]{64}$/);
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
  assert(report.preparations[0].arms.treatment.preparationMs>=report.runs[1].setupMs);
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

test('a confirmed timeout retains the first arm and still gives the other arm its session', async testContext=>{
  const root=workspace(testContext);
  let attempts=0;
  const execute=async (executable,args,options)=>{
    if(args[0]==='--version')return result();
    attempts++;
    options.onLine(JSON.stringify({type:'turn.started'}));
    if(attempts===1)return result({exitCode:null,timedOut:true,processTreeTermination:{required:true,confirmed:true}});
    options.onLine(JSON.stringify({type:'turn.completed',usage:{input_tokens:5,cached_input_tokens:0,output_tokens:2}}));
    return result();
  };
  const report=await runBenchmark(root,{live:true,model:'synthetic-only',id:'confirmed-timeout'},
    {execute,evaluate:async()=>({accepted:false,criteria:[]})});
  assert.equal(attempts,2);
  assert.equal(report.runs[0].execution.timedOut,true);
  assert.equal(report.runs[0].usage.complete,false);
  assert.equal(report.runs[1].execution.status,'completed');
});

test('retained patches preserve their terminal newline, hash and unified-diff syntax', async t => {
  const root=workspace(t);
  const execute=async(executable,args,options)=>{
    if(args[0]==='--version') return result();
    const source=path.join(options.cwd,'src/jobs.mjs');
    fs.appendFileSync(source,'\nexport const patchSerializationProbe = true;\n');
    options.onLine(JSON.stringify({type:'turn.started'}));
    options.onLine(JSON.stringify({type:'turn.completed',usage:{input_tokens:5,cached_input_tokens:0,output_tokens:1}}));
    return result();
  };
  const report=await runBenchmark(root,{live:true,model:'synthetic-only',id:'patch-bytes'},{execute,evaluate:async()=>({accepted:true,criteria:[]})});
  for(const run of report.runs) {
    const file=path.join(root,'.work/scopeway/benchmarks/patch-bytes/bug-fix-1',`${run.arm}.patch`);
    const patch=fs.readFileSync(file,'utf8');
    assert(patch.endsWith('\n'));
    assert.equal(digest(patch),run.patchSha256);
    const repository=path.join(root,'.work/scopeway/benchmarks/patch-bytes/bug-fix-1',run.arm);
    const parsed=await executeProcess('git',['apply','--numstat',file],{cwd:repository,timeoutMs:10000});
    assert.equal(parsed.exitCode,0,parsed.errorOutput);
    assert(parsed.output.includes('src/jobs.mjs'));
  }
});
