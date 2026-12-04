import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const root=path.resolve(process.argv[2]);
const load=file=>import(pathToFileURL(path.join(root,file)).href);
let planJobs,readDependencies;
try {
  ({planJobs}=await load('src/plan.mjs'));
  ({readDependencies}=await load('src/dependencies.mjs'));
  assert.equal(typeof planJobs,'function');
  assert.equal(typeof readDependencies,'function');
} catch(error) {
  console.log('QUALITY_RESULT='+JSON.stringify({fatal:error.name,cases:[]}));
  process.exit(2);
}

const cases=[];
function check(id,family,run,critical=false) {
  try {run();cases.push({id,family,passed:true,critical});}
  catch(error) {cases.push({id,family,passed:false,critical,kind:error.code==='ERR_ASSERTION'?'assertion':'unexpected-error'});}
}
const reject=(target,code,job)=>({target,code,job});
const expected=(order,rejected=[])=>({order,rejected});
const compare=(catalog,targets,result)=>assert.deepEqual(planJobs(catalog,targets),result);

check('declared-depth-first-order','order',()=>compare({release:['zeta','alpha'],zeta:['prep'],alpha:[],prep:[]},
  ['release'],expected(['prep','zeta','alpha','release'])));
check('stable-multiple-targets','order',()=>compare({zeta:['common'],alpha:['common'],common:[]},['zeta','alpha','zeta'],
  expected(['common','zeta','alpha'])));
check('no-targets','order',()=>compare({unused:[]},[],expected([])));
check('dependency-performed-before-direct-target','order',()=>compare({final:['build'],build:['source'],source:[]},['final','source'],
  expected(['source','build','final'])));

check('missing-target-reported','failures',()=>compare({build:[]},['missing','build','missing'],
  expected(['build'],[reject('missing','missing_job','missing')])),true);
check('first-missing-in-declared-order','failures',()=>compare({release:['z-missing','a-missing']},['release'],
  expected([],[reject('release','missing_job','z-missing')])));
check('failed-work-stays-uncommitted','failures',()=>compare({discard:['early','gone'],early:[],next:[]},['discard','next'],
  expected(['next'],[reject('discard','missing_job','gone')])),true);
check('later-target-can-reuse-rolled-back-dependency','failures',()=>compare({invalid:['valid','gone'],valid:['first'],first:[]},
  ['invalid','valid'],expected(['first','valid'],[reject('invalid','missing_job','gone')])));
check('multiple-rejections-stay-in-target-order','failures',()=>compare({alpha:['alpha'],build:[]},
  ['zeta','build','alpha','zeta'],expected(['build'],[reject('zeta','missing_job','zeta'),reject('alpha','cycle','alpha')])),true);

check('self-cycle-and-continuation','cycles',()=>compare({recur:['recur'],next:[]},['recur','next'],
  expected(['next'],[reject('recur','cycle','recur')])),true);
check('cycle-witness-may-differ-from-target','cycles',()=>compare({entry:['left'],left:['right'],right:['left']},['entry'],
  expected([],[reject('entry','cycle','left')])),true);
check('diamond-is-not-a-cycle','cycles',()=>compare({shared:[],second:['shared'],first:['shared'],parent:['first','second']},['parent'],
  expected(['shared','first','second','parent'])));

check('only-own-keys-resolve','inputs',()=>{
  assert.equal(readDependencies({},'constructor'),null);
  compare(JSON.parse('{"constructor":[]}'),['constructor'],expected(['constructor']));
  compare({},['constructor'],expected([],[reject('constructor','missing_job','constructor')]));
});
check('case-sensitive-job-ids','inputs',()=>compare({Build:[],build:['Build']},['build','BUILD'],
  expected(['Build','build'],[reject('BUILD','missing_job','BUILD')])));
check('caller-inputs-and-dependencies-detached','inputs',()=>{
  const catalog=Object.freeze({task:Object.freeze(['base']),base:Object.freeze([])});
  const targets=Object.freeze(['task']);
  assert.deepEqual(planJobs(catalog,targets),expected(['base','task']));
  const copy=readDependencies(catalog,'task');
  assert.notEqual(copy,catalog.task);
  copy.push('new');
  assert.deepEqual(catalog.task,['base']);
});

const passed=cases.every(entry=>entry.passed);
console.log('QUALITY_RESULT='+JSON.stringify({fatal:null,passed,cases}));
if(!passed)process.exitCode=1;
