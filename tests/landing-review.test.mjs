import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {packageRoot} from '../src/lib.mjs';
import {runLandingReview,inspectLanding} from '../bench/landing-review.mjs';

test('landing review prepares both sides first and preserves static evidence limits',async t=>{
  const base=path.join(packageRoot(),'.work/landing-runner-tests');fs.mkdirSync(base,{recursive:true});
  const root=fs.mkdtempSync(path.join(base,'case-'));
  t.after(()=>{assert.equal(path.dirname(fs.realpathSync(root)),fs.realpathSync(base));fs.rmSync(root,{recursive:true,force:true});});
  let calls=0;const prompts=[];
  const modelRun=async(workspace,prompt,options)=>{
    calls++;prompts.push(prompt);assert.equal(options.model,'synthetic');
    const pair=path.dirname(workspace);
    assert(fs.existsSync(path.join(pair,'baseline/.git')) && fs.existsSync(path.join(pair,'treatment/.scopeway/install.json')));
    assert.equal(fs.existsSync(path.join(pair,'baseline/.scopeway')),false);
    fs.writeFileSync(path.join(workspace,'site/index.html'),'<!doctype html><html lang="en"><head><title>Scopeway</title><meta name="viewport" content="width=device-width"><style>body{color:black}</style></head><body><main><h1>Agent Scopeway</h1><section id="install"><code>node bin/scopeway.mjs init --root ./your-project --dry-run</code><button>Copy command</button></section><button>Inspect</button><button>Implement</button><button>Verify</button><a href="docs/quickstart.html">Setup</a><a href="docs/evidence.html">Evidence</a></main><script>document.title="Scopeway";</script></body></html>');
    return {execution:{status:'completed',exitCode:0},elapsedMs:10,usage:{complete:true},processTreeTermination:null};
  };
  const result=await runLandingReview(root,{live:true,id:'matched',model:'synthetic'},{modelRun});
  assert.equal(calls,2);assert.equal(prompts[0],prompts[1]);assert.equal(result.status,'completed');
  assert(result.runs.every(run=>run.startedAt>=result.preparedAt && run.staticPreconditions.passed && run.normalCheck.exitCode===0));
  assert(result.runs.every(run=>run.staticPreconditions.rendered==='not-observed' && run.staticPreconditions.interactions==='not-observed'));
  fs.appendFileSync(path.join(root,result.preparations.baseline.workspace,'site/index.html'),'<script src="https://invalid.example/tracker.js"></script>');
  assert.equal(inspectLanding(path.join(root,result.preparations.baseline.workspace)).passed,false);
  await assert.rejects(runLandingReview(root,{live:true,id:'matched',model:'synthetic'},{modelRun}),/already exists/);
});

test('a confirmed stopped baseline resumes only the untouched arm and retains its failure',async t=>{
  const base=path.join(packageRoot(),'.work/landing-runner-tests');fs.mkdirSync(base,{recursive:true});
  const root=fs.mkdtempSync(path.join(base,'resume-'));
  t.after(()=>{assert.equal(path.dirname(fs.realpathSync(root)),fs.realpathSync(base));fs.rmSync(root,{recursive:true,force:true});});
  const options={live:true,id:'interrupted',model:'synthetic',effort:'ultra'};
  const first=await runLandingReview(root,options,{modelRun:async()=>({execution:{status:'failed',exitCode:1,timedOut:true},elapsedMs:600000,usage:{complete:false},processTreeTermination:{required:true,confirmed:true}})});
  assert.equal(first.status,'stopped-failed-run');assert.equal(first.runs.length,1);
  const manifest=path.join(root,'.work/scopeway/benchmarks/interrupted/manifest.json');
  const original=fs.readFileSync(manifest);const baseline=fs.readFileSync(path.join(path.dirname(manifest),'baseline.json'));
  await assert.rejects(runLandingReview(root,{...options,resume:true,model:'different'},{modelRun:()=>assert.fail('must not run')}),/model and effort/);
  assert.deepEqual(fs.readFileSync(manifest),original);
  const unsafe=JSON.parse(original);unsafe.runs[0].processTreeTermination.confirmed=false;fs.writeFileSync(manifest,JSON.stringify(unsafe));
  await assert.rejects(runLandingReview(root,{...options,resume:true},{modelRun:()=>assert.fail('must not run')}),/unconfirmed/);
  fs.writeFileSync(manifest,original);
  let calls=0;
  const resumed=await runLandingReview(root,{...options,resume:true},{modelRun:async(workspace,prompt,settings)=>{
    calls++;assert.equal(path.basename(workspace),'treatment');assert.equal(settings.effort,'ultra');
    return {execution:{status:'completed',exitCode:0},elapsedMs:1,usage:{complete:true},processTreeTermination:null};
  }});
  assert.equal(calls,1);assert.equal(resumed.status,'completed-with-failed-runs');assert.equal(resumed.runs.length,2);
  assert.deepEqual(fs.readFileSync(path.join(path.dirname(manifest),'baseline.json')),baseline);
  assert.equal(resumed.runs[0].execution.timedOut,true);assert.equal(resumed.runs[0].usage.complete,false);
  await assert.rejects(runLandingReview(root,{...options,resume:true},{modelRun:()=>assert.fail('must not replay')}),/unattempted treatment/);
});
