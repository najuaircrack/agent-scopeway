import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {qualityPlan,checkQuality} from '../src/quality.mjs';
import {run as runCli} from '../src/cli.mjs';
import {createConfig,saveConfig} from '../src/config.mjs';
import {runCommand} from '../src/commands.mjs';
import {packageRoot,safePath,writeAtomic} from '../src/lib.mjs';

const files=['package.json','quality.json','src/retry.mjs','test/retry.test.mjs'];

function fixture(t) {
  const base=safePath(packageRoot(),'.work/quality-tests');
  fs.mkdirSync(base,{recursive:true});
  const root=fs.mkdtempSync(path.join(base,'case-'));
  for(const file of files) {
    const target=safePath(root,file); fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.copyFileSync(safePath(packageRoot(),`examples/quality-contract/${file}`),target);
  }
  t.after(()=>{
    assert.equal(path.dirname(fs.realpathSync(root)),fs.realpathSync(base));
    assert.match(path.basename(root),/^case-[a-z0-9]+$/i);
    fs.rmSync(root,{recursive:true,force:true});
  });
  const config=createConfig(root);
  config.commands.test={executable:'node',args:['--test','--test-concurrency=1','test/retry.test.mjs'],cwd:'.',inputs:['src/retry.mjs','test/retry.test.mjs','.scopeway/config.json']};
  saveConfig(root,config);
  const spec=JSON.parse(fs.readFileSync(safePath(root,'quality.json'),'utf8'));
  return {root,spec,config};
}

function evidence(plan,receipt) {
  return {schemaVersion:1,planSha256:plan.planSha256,cases:plan.cases.map(item=>({id:item.id,status:'passed',receipt,test:{file:'test/retry.test.mjs',selector:`'${item.id}'`},outcome:'The named parameterized assertion passed in the explicitly cited normal test run.'}))};
}

test('contract planning names null, wrong-type, nonfinite, valid maximum and default cases without guessing limits', t=>{
  const {root,spec}=fixture(t),plan=qualityPlan(root,spec);
  const byId=new Map(plan.cases.map(value=>[value.id,value]));
  for(const id of ['input.attempts.null','input.attempts.type-string','input.attempts.nonfinite-nan','input.backoff-ms.nonfinite-positive-infinity','behavior.retry-budget'])assert.equal(byId.has(id),true,id);
  assert.equal(byId.get('input.attempts.maximum').value,6);
  assert.equal(byId.get('input.attempts.default').value,3);
  assert.equal(byId.get('input.backoff-ms.fractional').expected,'accept');
  assert.equal(byId.get('input.attempts.fractional').expected,'reject');
  const unbounded={...spec,inputs:[{id:'label',kind:'string',required:true}],behaviors:[]};
  const other=qualityPlan(root,unbounded);
  assert.equal(other.cases.some(value=>value.kind === 'maximum' || value.kind === 'default'),false);
  assert.equal(other.exclusions.some(value=>value.kind === 'default'),true);
  assert.equal(other.exclusions.some(value=>value.kind === 'composition'),true);
  const reordered={...spec,inputs:[...spec.inputs].reverse()};
  assert.deepEqual(qualityPlan(root,reordered).cases,plan.cases);
  assert.equal(qualityPlan(root,reordered).planSha256,plan.planSha256);
});

test('numeric cases never require a fraction or outside value the runtime cannot represent', testContext=>{
  const {root,spec}=fixture(testContext);
  const inputs=[
    {id:'huge-range',kind:'number',required:true,minimum:2**52,maximum:Number.MAX_VALUE},
    {id:'min-int',kind:'integer',required:true,minimum:-Number.MAX_VALUE,maximum:-1},
    {id:'near-zero',kind:'number',required:true,minimum:0,maximum:Number.MIN_VALUE},
    {id:'near-negative-limit',kind:'number',required:true,minimum:-(2**52),maximum:-(2**52)+1}
  ];
  const plan=qualityPlan(root,{...spec,inputs,behaviors:[]});
  const cases=new Map(plan.cases.map(item=>[item.id,item]));
  for(const [input,kind] of [['huge-range','fractional'],['huge-range','above-maximum'],['min-int','below-minimum']]) {
    assert.equal(cases.has('input.'+input+'.'+kind),false);
    assert(plan.exclusions.some(item=>item.inputId===input&&item.kind===kind));
  }
  assert.equal(cases.get('input.near-zero.fractional').value,Number.MIN_VALUE);
  assert.equal(cases.get('input.near-negative-limit.fractional').value,-(2**52)+0.5);
  assert(cases.has('input.huge-range.below-minimum'));
  assert(cases.has('input.min-int.above-maximum'));
});

test('one real unfamiliar retry suite can support every case, but omitted evidence remains visible despite green tests', async t=>{
  const {root,spec}=fixture(t),plan=qualityPlan(root,spec),run=await runCommand(root,'test');
  assert.equal(run.exitCode,0,run.output);
  const complete=evidence(plan,run.receipt);
  const omitted=complete.cases.filter(value=>/\.null$|\.nonfinite-|\.type-/.test(value.id));
  const partial={...complete,cases:complete.cases.filter(value=>!omitted.includes(value))};
  const gaps=checkQuality(root,spec,partial);
  assert.equal(gaps.passed,false);
  assert.deepEqual(gaps.gaps.map(value=>value.id).sort(),omitted.map(value=>value.id).sort());
  const checked=checkQuality(root,spec,complete);
  assert.equal(checked.passed,true);
  assert.equal(checked.summary.evidenced,plan.cases.length);
  assert.equal(checkQuality(root,spec).summary.gaps,plan.cases.length);
  assert.match(checked.limitations.join(' '),/do not prove/);
  const changed=structuredClone(spec); changed.inputs[0].maximum=7;
  assert.equal(checkQuality(root,changed,complete).passed,false);
  assert.match(checkQuality(root,changed,complete).gaps[0].reasons.join(' '),/different declared contract/);
});

test('public quality CLI plans a contract and returns failure status while evidence gaps remain', async t=>{
  const {root,spec}=fixture(t),output=[];
  await runCli(['quality','plan','quality.json','--root',root],{write:value=>output.push(value)});
  const plan=JSON.parse(output.join(''));
  assert.equal(plan.kind,'quality-plan');
  const run=await runCommand(root,'test'); assert.equal(run.exitCode,0,run.output);
  const partial=evidence(plan,run.receipt); partial.cases.pop();
  fs.writeFileSync(safePath(root,'evidence.json'),JSON.stringify(partial));
  output.length=0;
  const priorExitCode=process.exitCode;
  try {
    process.exitCode=0;
    await runCli(['quality','check','quality.json','evidence.json','--root',root],{write:value=>output.push(value)});
    assert.equal(process.exitCode,1);
    const checked=JSON.parse(output.join(''));
    assert.equal(checked.passed,false);
    assert.equal(checked.summary.gaps,1);
  } finally {
    process.exitCode=priorExitCode;
  }
});

test('malformed or contradictory contracts fail instead of creating convenient defaults', t=>{
  const {root,spec}=fixture(t);
  for(const input of [
    {...spec.inputs[0],default:7}, {...spec.inputs[0],required:true}, {...spec.inputs[0],default:null},
    {...spec.inputs[0],minimum:7}, {...spec.inputs[0],minimum:1.5}, {...spec.inputs[0],minimum:NaN},
    {id:'mode',kind:'enum',required:false,values:['fast','slow'],default:'other'},
    {id:'mode',kind:'enum',required:true,values:['fast','fast']},
    {id:'label',kind:'string',required:true,maximum:20},
    {id:'label',kind:'string',required:'yes'}
  ])assert.throws(()=>qualityPlan(root,{...spec,inputs:[input]}));
  assert.throws(()=>qualityPlan(root,{...spec,inputs:[spec.inputs[0],spec.inputs[0]]}),/Duplicate/);
  assert.throws(()=>qualityPlan(root,{...spec,behaviors:[spec.behaviors[0],spec.behaviors[0]]}),/Duplicate/);
  assert.throws(()=>qualityPlan(root,{...spec,tests:[...spec.tests,...spec.tests]}),/distinct/);
  assert.throws(()=>qualityPlan(root,{...spec,inputs:[{id:'enabled',kind:'boolean',required:false,default:0}]}),/default/);
  const valid=qualityPlan(root,{...spec,inputs:[{id:'enabled',kind:'boolean',required:false,default:false},{id:'mode',kind:'enum',required:false,values:['fast','slow'],default:'slow'}]});
  assert.equal(valid.cases.some(value=>value.value === false && value.kind === 'default'),true);
  assert.equal(valid.cases.filter(value=>value.kind.startsWith('enum-value-')).length,2);
});

test('protected, linked, wildcard and escaping source/test paths cannot broaden the plan', t=>{
  const {root,spec,config}=fixture(t);
  fs.mkdirSync(safePath(root,'secrets'),{recursive:true});
  fs.writeFileSync(safePath(root,'secrets/private.mjs'),'export const secret=1;');
  fs.mkdirSync(safePath(root,'generated'),{recursive:true});
  fs.writeFileSync(safePath(root,'generated/result.mjs'),'export const generated=1;');
  config.source.generatedPaths.push('generated/'); saveConfig(root,config);
  fs.linkSync(safePath(root,'src/retry.mjs'),safePath(root,'src/linked.mjs'));
  for(const relative of ['../outside.mjs','src/*.mjs','secrets/private.mjs','generated/result.mjs','.work/receipt.json','src/linked.mjs'])assert.throws(()=>qualityPlan(root,{...spec,entrypoint:relative,sources:[relative]}));
});

test('failed, unexecuted, stale, malformed and tampered receipts remain evidence gaps', async t=>{
  const {root,spec,config}=fixture(t),plan=qualityPlan(root,spec),run=await runCommand(root,'test');
  assert.equal(run.exitCode,0);
  const complete=evidence(plan,run.receipt),original=JSON.parse(fs.readFileSync(safePath(root,run.receipt),'utf8'));
  const mutations=[
    value=>{value.errorOutput='(node:1) Warning: node:test run() is being called recursively within a test file. skipping running files.\n';},
    value=>{value.exitCode=1;}, value=>{value.timedOut=true;}, value=>{value.signal='SIGTERM';},
    value=>{value.processTreeTermination={required:true,confirmed:false};},
    value=>{value.command.cwd='src';}, value=>{value.args.push('--test-name-pattern=unexecuted');},
    value=>{value.commandId='not-registered';}, value=>{value.id='run-1-deadbeef';},
    value=>{delete value.inputIdentity.before['src/retry.mjs'];},
    value=>{value.inputIdentity.after['test/retry.test.mjs']='a'.repeat(64);},
    value=>{value.inputIdentity.changed=true;}
  ];
  for(const mutate of mutations) {
    const modified=structuredClone(original); mutate(modified); writeAtomic(root,run.receipt,modified);
    assert.equal(checkQuality(root,spec,complete).passed,false);
  }
  writeAtomic(root,run.receipt,'not-json'); assert.equal(checkQuality(root,spec,complete).passed,false);
  writeAtomic(root,run.receipt,original);
  const unexecuted=structuredClone(complete); unexecuted.cases[0].status='not-run';
  assert.equal(checkQuality(root,spec,unexecuted).gaps[0].id,complete.cases[0].id);
  const failed=structuredClone(complete); failed.cases[0].status='failed';
  assert.equal(checkQuality(root,spec,failed).passed,false);
  const unknown=structuredClone(complete); unknown.cases[0].test.selector='missing-test-selector';
  assert.equal(checkQuality(root,spec,unknown).passed,false);
  const escaped=structuredClone(complete); escaped.cases[0].receipt='../../private.json';
  assert.equal(checkQuality(root,spec,escaped).passed,false);
  const duplicate=structuredClone(complete); duplicate.cases.push(duplicate.cases[0]);
  assert.throws(()=>checkQuality(root,spec,duplicate),/duplicate/);
  const repeatedSelector=structuredClone(complete); repeatedSelector.cases[1].test=repeatedSelector.cases[0].test;
  assert.throws(()=>checkQuality(root,spec,repeatedSelector),/selector/);
  fs.appendFileSync(safePath(root,'src/retry.mjs'),'\nexport const added=1;\n');
  assert.equal(checkQuality(root,spec,complete).passed,false);
  fs.writeFileSync(safePath(root,'src/retry.mjs'),fs.readFileSync(safePath(packageRoot(),'examples/quality-contract/src/retry.mjs')));
  config.commands.test.args.push('--test-only'); saveConfig(root,config);
  assert.equal(checkQuality(root,spec,complete).passed,false);
});

test('a green receipt without the full current source/test/config identity is not enough', async t=>{
  const {root,spec,config}=fixture(t),plan=qualityPlan(root,spec);
  config.commands.test.inputs=['src/retry.mjs']; saveConfig(root,config);
  const run=await runCommand(root,'test'); assert.equal(run.exitCode,0);
  const checked=checkQuality(root,spec,evidence(plan,run.receipt));
  assert.equal(checked.passed,false);
  assert.match(checked.gaps[0].reasons.join(' '),/omit relevant source, tests or config/);
});
