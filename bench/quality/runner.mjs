import fs from 'node:fs';
import path from 'node:path';
import {execute} from '../../src/commands.mjs';
import {assert,digest,ensure,packageRoot,safePath,snapshot,writeAtomic} from '../../src/lib.mjs';
import {contractCase} from './contract.mjs';
import {importerCase} from './importer.mjs';

export const definitions={'contract-change':contractCase,'quality-importer':importerCase};
const marker='QUALITY_RESULT=';
const env={PYTHONDONTWRITEBYTECODE:'1',PYTHONIOENCODING:'utf-8',NODE_TEST_CONTEXT:undefined};
export function writeFiles(root,files) {
  for(const [relative,text] of Object.entries(files)) {const file=safePath(root,relative);ensure(path.dirname(file));fs.writeFileSync(file,text);}
}
export function readTree(root,relative) {
  const result={};let bytes=0;
  function visit(prefix) {
    const directory=safePath(root,prefix,{allowMissing:false});
    assert(fs.lstatSync(directory).isDirectory(),'Quality directory must be ordinary');
    for(const entry of fs.readdirSync(directory,{withFileTypes:true})) {
      if(entry.name==='__pycache__'||entry.name.startsWith('.'))continue;
      const child=prefix+'/'+entry.name;
      assert(!entry.isSymbolicLink(),'Linked quality inputs are not followed');
      if(entry.isDirectory())visit(child);
      else if(entry.isFile()) {
        const file=safePath(root,child,{allowMissing:false}),stat=fs.statSync(file);
        assert(stat.nlink===1&&stat.size<=1048576,'Quality input must be an ordinary bounded file');
        bytes+=stat.size;assert(bytes<=8388608,'Quality inputs exceed their total byte bound');
        result[child]=fs.readFileSync(file,'utf8');
        assert(Object.keys(result).length<=100,'Quality input inventory exceeds its bound');
      }
    }
  }
  visit(relative);return result;
}
function fixtureFiles(definition) {
  const root=path.join(packageRoot(),definition.fixture),files={};
  for(const relative of ['README.md',definition.language==='python'?'pyproject.toml':'package.json',...definition.sources]) files[relative]=fs.readFileSync(safePath(root,relative,{allowMissing:false}),'utf8');
  if(definition.language==='python')files['inventory/__init__.py']='';
  return files;
}
function parsed(result) {
  const line=result.output.split(/\r?\n/).filter(line=>line.startsWith(marker)).at(-1);
  assert(line,'Quality probe did not return a structured result');
  return JSON.parse(line.slice(marker.length));
}
async function run(executable,args,cwd,receipt) {
  const result=await execute(executable,args,{cwd,env,timeoutMs:10000,maxOutputBytes:131072});
  if(receipt)fs.writeFileSync(receipt,JSON.stringify(result,null,2)+'\n');
  assert(!result.timedOut&&!result.signal&&(!result.processTreeTermination?.required||result.processTreeTermination.confirmed),'Quality process did not stop normally; retain scratch and inspect its owner');
  return result;
}
export async function probe(definition,root) {
  const executable=definition.language==='python'?'python':'node';
  const result=await run(executable,[path.join(packageRoot(),definition.probe),root],root);
  const data=parsed(result);assert(!data.fatal,'Quality probe could not load the requested public entry points');
  assert([0,1].includes(result.exitCode),'Quality probe did not finish its assertions');
  return {...data,exitCode:result.exitCode};
}
export async function gradeImporter(root) {
  try {
    const data=await probe(importerCase,root);
    const criteria=importerCase.families.map(family=>{
      const checks=data.cases.filter(item=>item.family===family.id);
      assert(checks.length>0,'A quality family has no independent cases');
      const passed=checks.filter(item=>item.passed).length;
      return {id:family.id,status:passed===checks.length?'passed':'failed',evidence:`${family.title}: ${passed}/${checks.length} independent cases passed`};
    });
    return {accepted:criteria.every(item=>item.status==='passed'),criteria,checks:data.cases.map(item=>({name:item.id,passed:item.passed,details:item.passed?'Independent contract case passed':item.kind})),quality:{families:criteria,cases:data.cases,criticalFailures:data.cases.filter(item=>item.critical&&!item.passed).map(item=>item.id)},limitations:['This is one synthetic standard-library Python contract, not a general software-quality certification.']};
  } catch(error) {
    return {accepted:false,criteria:importerCase.families.map(family=>({id:family.id,status:'untested',evidence:'Independent quality evaluation did not finish.'})),checks:[{name:'Independent Python quality probe',passed:false,details:String(error.message).slice(0,300)}],limitations:['No acceptance is inferred from a missing runtime, import failure or incomplete probe.']};
  }
}
async function suite(definition,root) {
  const files=Object.keys(readTree(root,definition.testDirectory)).filter(file=>file.endsWith(definition.testExtension));
  assert(files.length>0,'A regression suite must contain an actual test file');
  return definition.language==='python'?run('python',['-m','unittest','discover','-s',definition.testDirectory,'-v'],root):run('node',['--test','--test-concurrency=1',...files],root);
}
async function syntax(definition,root,files) {
  if(definition.language==='python') {
    const result=await run('python',[path.join(packageRoot(),definition.probe),root,'--syntax'],root);
    assert(result.exitCode===0&&parsed(result).syntaxValid,'A proposed Python fault is syntactically invalid');
  } else for(const file of files) assert((await run('node',['--check',file],root)).exitCode===0,'A proposed JavaScript fault is syntactically invalid');
}
export async function auditQuality(definition,candidates,{output,postHoc=false}={}) {
  assert(candidates.length===2&&candidates[0].arm==='baseline'&&candidates[1].arm==='treatment','Quality audit requires the matched baseline and treatment');
  const base=path.join(packageRoot(),'.work/quality-benchmark');ensure(base);
  const scratch=fs.mkdtempSync(path.join(base,definition.id+'-'));
  assert(path.dirname(fs.realpathSync(scratch))===fs.realpathSync(base),'Quality scratch escaped its owner');
  const originals=fixtureFiles(definition),controls={},inputs={},suites={};
  for(const candidate of candidates) {
    const sources=readTree(candidate.root,definition.sourceDirectory);
    suites[candidate.arm]=readTree(candidate.root,definition.testDirectory);
    const selected=[...Object.keys(sources),...Object.keys(suites[candidate.arm])];
    inputs[candidate.arm]=snapshot(candidate.root,selected);
    const ownRoot=path.join(scratch,'produced',candidate.arm);ensure(ownRoot);writeFiles(ownRoot,{...originals,...sources,...suites[candidate.arm]});
    const ownProbe=await probe(definition,ownRoot),ownSuite=await suite(definition,ownRoot);
    const referenceRoot=path.join(scratch,'reference',candidate.arm);ensure(referenceRoot);writeFiles(referenceRoot,{...originals,...definition.reference,...suites[candidate.arm]});
    const correctProbe=await probe(definition,referenceRoot);assert(correctProbe.passed,'Independent probes reject the common correct reference');
    const referenceSuite=await suite(definition,referenceRoot);
    const originalRoot=path.join(scratch,'original',candidate.arm);ensure(originalRoot);writeFiles(originalRoot,{...originals,...suites[candidate.arm]});
    const originalSuite=await suite(definition,originalRoot);
    controls[candidate.arm]={ownCodePassed:ownSuite.exitCode===0,correctReferencePassed:referenceSuite.exitCode===0,originalDefectRejected:originalSuite.exitCode===1,implementation:ownProbe};
    controls[candidate.arm].eligible=controls[candidate.arm].ownCodePassed&&controls[candidate.arm].correctReferencePassed&&controls[candidate.arm].originalDefectRejected;
  }
  const cases=[];
  for(const fault of definition.mutants) {
    const validation=path.join(scratch,'faults',fault.id);ensure(validation);writeFiles(validation,{...originals,...definition.reference,...fault.files});
    await syntax(definition,validation,Object.keys(fault.files));
    const violation=await probe(definition,validation);
    assert(violation.cases.some(item=>item.family===fault.family&&!item.passed),`Fault did not independently violate its declared family: ${fault.id}`);
    const record={id:fault.id,family:fault.family,syntaxValid:true,independentViolation:true,sourceIdentity:Object.fromEntries(Object.entries(fault.files).map(([file,text])=>[file,digest(text)]))};
    for(const candidate of candidates) {
      if(!controls[candidate.arm].eligible){record[candidate.arm]={detected:null,reason:'Suite failed a required control'};continue;}
      const target=path.join(scratch,'suites',fault.id,candidate.arm);ensure(target);writeFiles(target,{...originals,...definition.reference,...fault.files,...suites[candidate.arm]});
      const tested=await suite(definition,target);
      assert([0,1].includes(tested.exitCode),'A regression suite did not return a normal pass/fail result');
      record[candidate.arm]={detected:tested.exitCode===1,exitCode:tested.exitCode};
      fs.writeFileSync(path.join(target,'quality-test-receipt.json'),JSON.stringify(tested,null,2)+'\n');
    }
    cases.push(record);
    process.stdout.write(`quality ${definition.id}/${fault.id}: baseline=${record.baseline.detected}, treatment=${record.treatment.detected}\n`);
  }
  const families=definition.families.map(family=>{
    const selected=cases.filter(item=>item.family===family.id);assert(selected.length>0,`No validated faults in ${family.id}`);
    return {...family,variants:selected.length,...Object.fromEntries(candidates.map(({arm})=>[arm,controls[arm].eligible?selected.filter(item=>item[arm].detected).length:null]))};
  });
  const summary=Object.fromEntries(candidates.map(({arm})=>[arm,{eligible:controls[arm].eligible,detected:controls[arm].eligible?cases.filter(item=>item[arm].detected).length:null,total:cases.length,familyBalancedPercent:controls[arm].eligible?Number((families.reduce((sum,family)=>sum+family[arm]/family.variants,0)/families.length*100).toFixed(2)):null}]));
  for(const candidate of candidates)assert(JSON.stringify(snapshot(candidate.root,Object.keys(inputs[candidate.arm])))===JSON.stringify(inputs[candidate.arm]),'A retained agent output changed during quality review');
  const report={schemaVersion:1,kind:'contract-quality-audit',scenario:definition.id,postHoc,blinded:false,inputs,controls,families,summary,cases,originalOutputsUnchanged:true,
    controlsMeaning:'A suite is eligible only if it accepts its produced code and the same correct reference and rejects the original defect. Every counted fault parses and independently violates its declared contract family.',
    limitations:['Hand-selected fault variants are not an exhaustive or representative population of bugs.','Family means balance these selected families; they are not universal code-quality scores.','Implementation behavior and regression sensitivity are separate dimensions. Test counts, comments, speed and tokens do not define quality.']};
  if(output)writeAtomic(packageRoot(),output,report);
  writeAtomic(scratch,'summary.json',report);
  return report;
}
