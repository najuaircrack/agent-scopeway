import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execute} from '../src/commands.mjs';
import {runBenchmark} from '../src/bench.mjs';
import {assert,digest,ensure,id,packageRoot,parseFlags,safePath,snapshot,writeAtomic} from '../src/lib.mjs';
import {auditQuality,definitions,readTree,writeFiles} from './quality/runner.mjs';

const repository=packageRoot();
const markerFiles=definition=>['README.md',definition.language==='python'?'pyproject.toml':'package.json',...definition.sources];
const privateText=/[A-Za-z]:[\\/](?:Users|Documents)[\\/]|thread_id|purchase more credits|experimental_bearer_token/i;

export async function reconstructContract(comparisonId) {
  id(comparisonId);
  const directory=`docs/benchmarks/evidence/${comparisonId}`;
  const report=JSON.parse(fs.readFileSync(safePath(repository,`${directory}/results.json`,{allowMissing:false}),'utf8'));
  assert(report.status==='completed-comparison'&&report.scenario==='contract-change','Choose the retained completed contract-change comparison');
  const artifacts=JSON.parse(fs.readFileSync(safePath(repository,`${directory}/artifacts.json`,{allowMissing:false}),'utf8'));
  const base=path.join(repository,'.work/quality-reconstruction');ensure(base);
  const scratch=fs.mkdtempSync(path.join(base,comparisonId+'-'));
  const candidates=[];
  for(const arm of ['baseline','treatment']) {
    const record=report.arms.find(item=>item.arm===arm),artifact=artifacts.patches.find(item=>item.arm===arm);
    const patchFile=safePath(repository,`${directory}/${artifact.applyReadyFile}`,{allowMissing:false});
    const patch=fs.readFileSync(patchFile,'utf8');
    assert(digest(patch)===artifact.applyReadySha256,'Retained apply-ready patch differs from its recorded identity');
    const sections=[...patch.matchAll(/^diff --git a\/(\S+) b\/(\S+)$/gm)];
    assert(sections.length>0&&sections.every(([,a,b])=>a===b&&(definitions['contract-change'].sources.includes(a)||/^test\/[a-z0-9._-]+\.mjs$/i.test(a))),'Quality reconstruction refuses unrelated patch paths');
    assert(!/^(?:old|new|new file|deleted file) mode 120000/m.test(patch),'Linked patches are not executed');
    const root=path.join(scratch,arm);ensure(root);
    const fixture=path.join(repository,definitions['contract-change'].fixture);
    const original={};for(const file of markerFiles(definitions['contract-change']))original[file]=fs.readFileSync(safePath(fixture,file,{allowMissing:false}),'utf8');
    writeFiles(root,{...original,...readTree(fixture,'test')});
    assert((await execute('git',['init','-q'],{cwd:root,timeoutMs:10000})).exitCode===0,'Could not isolate reconstructed quality target');
    const applied=await execute('git',['-c','core.autocrlf=false','-c','core.eol=lf','apply','--whitespace=nowarn',patchFile],{cwd:root,timeoutMs:10000});
    assert(applied.exitCode===0,'Could not reconstruct the retained result');
    for(const [file,hash] of Object.entries(record.sourceAndTestIdentity))assert(digest(fs.readFileSync(safePath(root,file)))===hash,'Reconstructed source/test bytes differ from the retained output');
    candidates.push({arm,root});
  }
  return candidates;
}

export async function auditContract(comparisonId='general-contract-20261204-r3') {
  const candidates=await reconstructContract(comparisonId);
  const report=await auditQuality(definitions['contract-change'],candidates,{postHoc:true});
  return {comparisonId,postHoc:true,summary:report.summary,families:report.families,controls:report.controls,receipt:report.receipt};
}

function modelSummary(run) {
  return {arm:run.arm,execution:{status:run.execution.status,exitCode:run.execution.exitCode,timedOut:run.execution.timedOut,failedEventCount:run.execution.failedEvents.length},acceptance:run.acceptance,usage:run.usage,agentElapsedMs:run.elapsedMs,evaluationMs:run.evaluationMs};
}

function measuredAcceptance(acceptance) {
  return typeof acceptance?.accepted==='boolean'&&acceptance.quality?.cases?.length>0;
}

export function qualityVerdict(baseline,treatment,regression) {
  if(!measuredAcceptance(baseline)||!measuredAcceptance(treatment))return 'implementation-comparison-unscored';
  if(!baseline.accepted&&!treatment.accepted)return 'neither-implementation-complete';
  if(baseline.accepted!==treatment.accepted)return baseline.accepted?'baseline-required-behavior':'scopeway-required-behavior';
  if(!regression.baseline.eligible||!regression.treatment.eligible)return 'implementation-tie-regression-comparison-ineligible';
  const before=regression.baseline.familyBalancedPercent,after=regression.treatment.familyBalancedPercent;
  if(before===null||after===null)return 'implementation-tie-regression-comparison-unscored';
  if(before===after)return 'tie-on-measured-quality';
  return after>before?'scopeway-selected-regression-sensitivity':'baseline-selected-regression-sensitivity';
}

export async function qualityStudy(options,{executeStudy=runBenchmark}={}) {
  assert(options.live===true,'Quality study requires explicit --live authorization');
  assert(options.profile==='agentrouter'&&options.model==='gpt-6.1-sol'&&options.effort==='max','The frozen quality study uses agentrouter, gpt-6.1-sol and max effort');
  assert(Number(options.maxSessions)===2&&Number(options.timeoutMs)===900000,'The frozen quality study has two sessions and matched fifteen-minute deadlines');
  const runId=id(options.id),directory=`docs/benchmarks/evidence/${runId}`;
  const evidence=safePath(repository,directory);
  assert(!fs.existsSync(evidence),'Benchmark evidence already exists; use a new run ID');
  const evaluatorFiles=['bench/quality-benchmark.mjs','bench/quality/runner.mjs','bench/quality/contract.mjs','bench/quality/importer.mjs',
    'bench/quality/probe-importer.py','bench/evaluators.mjs','bench/scenarios.json'];
  const evaluatorIdentity=snapshot(repository,evaluatorFiles);
  const measured=await executeStudy(repository,{...options,id:runId,scenario:'quality-importer',repetitions:1});
  ensure(evidence);
  const manifest=JSON.parse(fs.readFileSync(safePath(repository,`.work/scopeway/benchmarks/${runId}/manifest.json`),'utf8'));
  const complete=measured.status==='completed'&&manifest.runs.length===2&&manifest.runs.every(run=>run.execution.status==='completed');
  const skeleton={schemaVersion:1,kind:'quality-first-model-comparison',id:runId,status:complete?'grading':'incomplete',profile:'agentrouter',model:'gpt-6.1-sol',effort:'max',sessions:manifest.runs.length,
    preparation:manifest.preparations,sourceIdentity:manifest.toolkitIdentity,fixtureIdentity:manifest.fixtureHashes['quality-importer'],promptSha256:manifest.promptSha256['quality-importer'],arms:manifest.runs.map(modelSummary),
    evaluatorIdentity,qualityPrimary:true,overallSuperiorityEstablished:false};
  writeAtomic(repository,`${directory}/quality.json`,skeleton);
  assert(complete,'The quality pair did not complete both sessions; raw evidence is retained and no quality win is inferred');
  assert(JSON.stringify(snapshot(repository,evaluatorFiles))===JSON.stringify(evaluatorIdentity),
    'Quality evaluator inputs changed during execution; retain the run without a quality verdict');
  const before=manifest.runs.find(run=>run.arm==='baseline'),after=manifest.runs.find(run=>run.arm==='treatment');
  const candidates=manifest.runs.map(run=>({arm:run.arm,root:path.join(repository,run.workRelative)}));
  const quality=manifest.runs.every(run=>measuredAcceptance(run.acceptance))
    ? await auditQuality(definitions['quality-importer'],candidates,{output:`${directory}/regression-strength.json`,postHoc:false})
    : null;
  const verdict=qualityVerdict(before.acceptance,after.acceptance,quality?.summary);
  const artifact=[];
  for(const run of manifest.runs) {
    const patch=fs.readFileSync(safePath(repository,`.work/scopeway/benchmarks/${runId}/quality-importer-1/${run.arm}.patch`),'utf8');
    assert(digest(patch)===run.patchSha256,'A generated patch differs from the runner identity');
    assert(!privateText.test(patch)&&!privateText.test(run.finalAnswer),'A generated artifact needs privacy review before public retention');
    fs.writeFileSync(path.join(repository,directory,`${run.arm}.patch`),patch);
    const sourceAndTestIdentity=quality?.inputs[run.arm]??null;
    artifact.push({arm:run.arm,patchSha256:run.patchSha256,files:sourceAndTestIdentity?Object.keys(sourceAndTestIdentity):null,sourceAndTestIdentity,finalAnswer:run.finalAnswer});
  }
  const final={...skeleton,status:'completed',quality:{verdict,controls:quality?.controls??null,regression:quality?.summary??null,families:quality?.families??null,criticalFailures:Object.fromEntries(manifest.runs.map(run=>[run.arm,run.acceptance.quality?.criticalFailures??null]))},artifact,
    sourceReview:{status:'pending-coordinator-review',method:'Nonblind review of frozen delivered source; no repairs or taste score.'},
    limits:['One standard-library Python task and one baseline-first pair are not a general agent-quality ranking.','Selected fault families were frozen before the fresh sessions; their mean is a test-strength metric, not a universal code-quality score.','Token counts, time, test counts and code size are secondary observations and do not offset a failed requirement or critical fault.']};
  assert(!privateText.test(JSON.stringify(final)),'Public quality report needs redaction of local information');
  writeAtomic(repository,`${directory}/quality.json`,final);
  return {id:runId,status:final.status,verdict,implementation:manifest.runs.map(run=>({arm:run.arm,accepted:run.acceptance.accepted,criteria:run.acceptance.criteria})),regression:final.quality.regression,sourceReview:final.sourceReview};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const {positionals,flags}=parseFlags(process.argv.slice(2));
    if(positionals[0]==='audit-contract')process.stdout.write(JSON.stringify(await auditContract(positionals[1]),null,2)+'\n');
    else if(positionals[0]==='study') {
      const options=Object.fromEntries(Object.entries(flags).map(([key,value])=>[key.replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase()),value]));
      process.stdout.write(JSON.stringify(await qualityStudy(options),null,2)+'\n');
    } else throw new Error('Use audit-contract COMPARISON_ID or study with the frozen explicit live options');
  } catch(error) {process.stderr.write(error.message+'\n');process.exitCode=1;}
}
