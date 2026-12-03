import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createConfig,saveConfig} from '../src/config.mjs';
import {runCommand,verifyCommandReceipt} from '../src/commands.mjs';
import {getTask,mutateTask,resumeTask,taskProofStatus} from '../src/tasks.mjs';
import {run as runCli} from '../src/cli.mjs';
import {pathToFileURL} from 'node:url';
import {applyInstall} from '../src/install.mjs';
import {loadConfig} from '../src/config.mjs';

function fixture(t,{partial=false}={}) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'scopeway-proof-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.mkdirSync(path.join(root,'src'));
  fs.writeFileSync(path.join(root,'src/value.mjs'),'export const ratio=(value,total)=>value===null||total<=0?null:value/total;\n');
  fs.writeFileSync(path.join(root,'data.json'),JSON.stringify({used:41,total:100}));
  fs.writeFileSync(path.join(root,'verify.mjs'),"import assert from 'node:assert/strict';import fs from 'node:fs';import {ratio} from './src/value.mjs';const data=JSON.parse(fs.readFileSync('data.json','utf8'));assert.equal(ratio(data.used,data.total),0.41);assert.equal(ratio(null,100),null);\n");
  const config=createConfig(root),inputs=['src/value.mjs','data.json','verify.mjs','.scopeway/config.json'];
  config.commands.verify={executable:'node',args:['verify.mjs'],cwd:'.',inputs};
  config.commands.unrelated={executable:'node',args:['-e','process.exit(0)'],cwd:'.',inputs};
  saveConfig(root,config);
  const proof={commands:['verify'],inputs:['src/value.mjs','data.json','verify.mjs']};
  mutateTask(root,'start','capacity',{title:'Preserve capacity meaning',objective:'Preserve fractions and unknown values',authorization:'User request for exact data meaning',owns:['src/','data.json','verify.mjs'],criteria:[{id:'D1',outcome:'41 of 100 remains 0.41, not 41 or 0.0041',proof},{id:'D2',outcome:'Unknown stays unknown, never zero',...(partial?{}:{proof})}],nextAction:'Run the actual data checks.'},{actor:'owner',expect:0});
  mutateTask(root,'claim','capacity',{}, {actor:'owner',expect:1});
  return {root,config,proof};
}

function change(root,action,payload={}) {
  return mutateTask(root,action,'capacity',payload,{actor:'owner',expect:getTask(root,'capacity').revision});
}

function submit(root,receipt) {
  return change(root,'submit',{summary:'Check exact data meaning',changedFiles:['src/value.mjs'],criteria:[{id:'D1',status:'passed',evidence:'Fraction checked'},{id:'D2',status:'passed',evidence:'Unknown checked'}],checks:[{command:'node verify.mjs',cwd:'.',exitCode:0,outcome:'Claims a passing check',criteria:['D1','D2'],...(receipt?{receipt}:{})}],review:{actor:'owner',method:'source',evidence:'Reviewed the independent fraction and unknown assertions'},nextAction:'Complete only if executed proof is current.'});
}

test('proof-bound work refuses confident prose and exposes exact unfinished instructions',t=>{
  const {root}=fixture(t),review=submit(root);
  assert(review.criteria.every(criterion=>criterion.status==='unmet'));
  assert(review.submission.proofs.every(proof=>proof.status==='unmet'));
  assert.throws(()=>change(root,'complete'),/unfinished/);
  const status=taskProofStatus(root,'capacity');
  assert.equal(status.passed,false);assert.match(status.requirements[0].instruction,/41 of 100/);
  assert.deepEqual(resumeTask(root,'capacity').task.criteria[0].proof,getTask(root,'capacity').criteria[0].proof);
});

test('current real execution receipts satisfy all bound requirements and preserve the legacy task engine',async t=>{
  const {root}=fixture(t),run=await runCommand(root,'verify');
  assert.equal(verifyCommandReceipt(root,run.receipt,{commandId:'verify'}).commandId,'verify');
  const review=submit(root,run.receipt);assert(review.criteria.every(item=>item.status==='passed'));
  assert.equal(taskProofStatus(root,'capacity').passed,true);
  assert.equal(change(root,'complete').state,'done');
});

test('binding an easy criterion cannot leave another required instruction unverified',async t=>{
  const {root}=fixture(t,{partial:true}),run=await runCommand(root,'verify'),review=submit(root,run.receipt);
  assert.equal(review.criteria[0].status,'passed');assert.equal(review.criteria[1].status,'unmet');
  assert.match(review.criteria[1].evidence,/lacks an executed-proof binding/);
  assert.throws(()=>change(root,'complete'),/unfinished/);
});

for(const variant of ['data-drift','source-drift','registry-drift','incomplete-inputs','unrelated','failed-run','tampered-timeout']) {
  test(`executed proof rejects ${variant} without accepting the claim`,async t=>{
    const {root,config}=fixture(t);
    if(variant==='incomplete-inputs'){config.commands.verify.inputs=config.commands.verify.inputs.filter(file=>file!=='data.json');saveConfig(root,config);}
    if(variant==='failed-run')fs.writeFileSync(path.join(root,'src/value.mjs'),'export const ratio=(value,total)=>value/total;\n');
    const run=await runCommand(root,variant==='unrelated'?'unrelated':'verify');
    if(variant==='data-drift')fs.writeFileSync(path.join(root,'data.json'),JSON.stringify({used:42,total:100}));
    if(variant==='source-drift')fs.appendFileSync(path.join(root,'src/value.mjs'),'export const changed=true;\n');
    if(variant==='registry-drift'){config.commands.verify.args=['-e','process.exit(0)'];saveConfig(root,config);}
    if(variant==='tampered-timeout'){const file=path.join(root,run.receipt),receipt=JSON.parse(fs.readFileSync(file,'utf8'));receipt.timedOut=true;fs.writeFileSync(file,JSON.stringify(receipt));}
    const review=submit(root,run.receipt);
    assert(review.criteria.every(item=>item.status==='unmet'));
    assert.equal(taskProofStatus(root,'capacity').passed,false);
    assert.throws(()=>change(root,'complete'),/unfinished/);
  });
}

test('changing data after submission invalidates completion even when the prose remains green',async t=>{
  const {root}=fixture(t),run=await runCommand(root,'verify');submit(root,run.receipt);
  fs.writeFileSync(path.join(root,'data.json'),JSON.stringify({used:0,total:100}));
  assert.throws(()=>change(root,'complete'),/proof|drift/i);assert.equal(getTask(root,'capacity').state,'review');
});

test('an explicitly named JSON dataset is permitted but a newly protected dataset is refused',async t=>{
  const {root,config}=fixture(t),run=await runCommand(root,'verify');
  assert.equal(verifyCommandReceipt(root,run.receipt,{commandId:'verify'}).commandId,'verify');
  config.source.protectedPaths.push('data.json');saveConfig(root,config);
  assert.throws(()=>verifyCommandReceipt(root,run.receipt,{commandId:'verify'}),/protected/);
});

test('unrelated amendments retain proof bindings and malformed bindings cannot enter a contract',t=>{
  const {root,proof}=fixture(t);
  change(root,'handoff',{summary:'Clarify outcome',reason:'Preserve exact data constraints',nextAction:'Amend wording without dropping verification.'});
  const old=getTask(root,'capacity');
  const amended=change(root,'amend',{authorization:'User clarification',reason:'Clarify display without dropping checks',criteria:old.criteria.map(({id,outcome})=>({id,outcome})),nextAction:'Resume actual verification.'});
  assert.deepEqual(amended.criteria[0].proof,proof);assert.deepEqual(amended.amendments.at(-1).priorContract.criteria[0].proof,proof);
  for(const invalid of [{commands:['verify; echo false'],inputs:['src/value.mjs']},{commands:['verify'],inputs:['../outside']},{commands:['verify'],inputs:['.env']},{commands:['verify'],inputs:[]},{commands:['verify'],inputs:['src/value.mjs'],imagined:true}]) {
    assert.throws(()=>change(root,'amend',{authorization:'Test malformed input',reason:'Malformed binding must not apply',criteria:[{id:'D1',outcome:'Preserve data',proof:invalid}],nextAction:'Continue valid work.'}));
  }
});

test('task verify is a read-only public entry point and does not invent a passing result',async t=>{
  const {root}=fixture(t);const file=path.join(root,'docs/agent/tasks/capacity.json'),before=fs.readFileSync(file);let output='';
  const result=await runCli(['task','verify','capacity','--root',root],{write:value=>{output+=value;}});
  assert.equal(result.passed,false);assert.equal(process.exitCode,1);process.exitCode=0;
  assert.match(output,/task-proof-status/);assert.deepEqual(fs.readFileSync(file),before);
});

test('proof removal needs an explicit authorizing amendment and a long claim stays bounded',t=>{
  const {root}=fixture(t);
  const task=getTask(root,'capacity');
  const review=change(root,'submit',{summary:'Long but unsupported claim',changedFiles:['src/value.mjs'],criteria:task.criteria.map(item=>({id:item.id,status:'passed',evidence:'x'.repeat(12000)})),checks:[],review:{actor:'owner',method:'source',evidence:'No receipt was observed'},nextAction:'Run required proof.'});
  assert(review.criteria.every(item=>item.status==='unmet'&&item.evidence.length===12000));
  change(root,'handoff',{summary:'Revise scope',reason:'Do not silently remove proof',nextAction:'Inspect the requested amendment.'});
  const payload={authorization:'User-scope change would be required',reason:'Explicitly test proof removal',criteria:getTask(root,'capacity').criteria.map(({id,outcome})=>({id,outcome,proof:null})),nextAction:'Continue only under the authorized contract.'};
  assert.throws(()=>change(root,'amend',payload),/allowProofRemoval/);
  const amended=change(root,'amend',{...payload,allowProofRemoval:true});
  assert(amended.criteria.every(item=>item.proof===undefined&&item.status==='pending'));
  assert(amended.amendments.at(-1).priorContract.criteria.every(item=>item.proof));
  assert.equal(taskProofStatus(root,'capacity').passed,false);
});

test('the installed pinned runtime enforces actual proof instead of only installing guidance',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'scopeway-installed-proof-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  fs.mkdirSync(path.join(root,'src'));
  fs.writeFileSync(path.join(root,'package.json'),JSON.stringify({name:'unfamiliar-room-project',scripts:{check:'node verify.mjs'}}));
  fs.writeFileSync(path.join(root,'src/value.mjs'),'export const available=14;\n');
  fs.writeFileSync(path.join(root,'data.json'),JSON.stringify({total:37,occupied:23}));
  fs.writeFileSync(path.join(root,'verify.mjs'),"import assert from 'node:assert/strict';import fs from 'node:fs';import {available} from './src/value.mjs';const data=JSON.parse(fs.readFileSync('data.json','utf8'));assert.equal(available,data.total-data.occupied);\n");
  await applyInstall(root);
  const config=loadConfig(root);config.commands.verify={executable:'node',args:['verify.mjs'],cwd:'.',inputs:['src/value.mjs','data.json','verify.mjs','.scopeway/config.json']};saveConfig(root,config);
  const engine=await import(pathToFileURL(path.join(root,'.scopeway/runtime/src/tasks.mjs')).href);
  const commands=await import(pathToFileURL(path.join(root,'.scopeway/runtime/src/commands.mjs')).href);
  let task=engine.mutateTask(root,'start','seats',{title:'Keep exact seat data',authorization:'Local integration test',owns:['src/'],criteria:[{id:'Seats',outcome:'37 minus 23 remains 14 seats',proof:{commands:['verify'],inputs:['src/value.mjs','data.json','verify.mjs']}}],nextAction:'Run the actual verifier.'},{actor:'worker',expect:0});
  task=engine.mutateTask(root,'claim',task.id,{}, {actor:'worker',expect:task.revision});
  const payload=receipt=>({summary:'Exact counts',changedFiles:['src/value.mjs'],criteria:[{id:'Seats',status:'passed',evidence:'Claims 14 seats'}],checks:[{command:'node verify.mjs',cwd:'.',exitCode:0,criteria:['Seats'],outcome:'Expected data assertion',...(receipt?{receipt}:{})}],review:{actor:'worker',method:'source',evidence:'Inspected arithmetic and source data'},nextAction:'Finish only with real proof.'});
  task=engine.mutateTask(root,'submit',task.id,payload(),{actor:'worker',expect:task.revision});assert.equal(task.criteria[0].status,'unmet');
  assert.throws(()=>engine.mutateTask(root,'complete',task.id,{}, {actor:'worker',expect:task.revision}),/unfinished/);
  const run=await commands.runCommand(root,'verify');assert.equal(run.exitCode,0);
  task=engine.mutateTask(root,'submit',task.id,payload(run.receipt),{actor:'worker',expect:task.revision});
  task=engine.mutateTask(root,'complete',task.id,{}, {actor:'worker',expect:task.revision});assert.equal(task.state,'done');
});
