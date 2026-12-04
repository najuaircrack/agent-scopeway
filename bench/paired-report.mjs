import fs from 'node:fs';
import path from 'node:path';
import {performance} from 'node:perf_hooks';
import {fileURLToPath} from 'node:url';
import {execute} from '../src/commands.mjs';
import {assert,digest,id,packageRoot,readJson,safePath,writeAtomic} from '../src/lib.mjs';
import {benchmarkEvaluatorIdentity} from '../src/bench.mjs';
import {auditQuality,definitions} from './quality/runner.mjs';

const armOrder=['baseline','treatment'];
const scopewayPattern=/\bnode(?:\.exe)?\s+["']?(?:\.?[\\/])?tools[\\/]scopeway\.mjs["']?\s+([a-z-]+)/gi;
const privateText=/[A-Za-z]:[\\/](?:Users|Documents)[\\/]|thread_id|experimental_bearer_token|(?:api[_-]?key|access[_-]?token)\s*[:=]|-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/i;

function commands(events) {
  const calls=events.filter(event=>event.type==='item.completed'&&event.item?.type==='command_execution').map(event=>event.item);
  const actions={};
  for(const call of calls) {
    for(const [,action] of (call.command??'').matchAll(scopewayPattern))actions[action]=(actions[action]??0)+1;
  }
  return {attempts:calls.length,nonzero:calls.filter(call=>typeof call.exit_code==='number'&&call.exit_code!==0).length,
    unknownExit:calls.filter(call=>!Number.isInteger(call.exit_code)).length,scopewayActions:actions};
}

export function pairedAnalytics(arms,regression) {
  const baseline=arms.baseline,treatment=arms.treatment;
  const comparable=armOrder.every(arm=>arms[arm]?.execution==='completed'&&arms[arm].normalTest?.passed===true&&
    arms[arm].behavior?.accepted===true&&regression?.arms[arm]?.eligible===true);
  const difference=(before,after)=>{
    if(!comparable||!Number.isFinite(before)||!Number.isFinite(after))return null;
    return {difference:after-before,percent:before>0?Number(((after-before)/before*100).toFixed(2)):null};
  };
  return {completeAcceptedPair:comparable,agentElapsedMs:difference(baseline?.agentElapsedMs,treatment?.agentElapsedMs),
    totalTokens:difference(baseline?.usage?.total,treatment?.usage?.total),uncachedInputTokens:difference(baseline?.usage?.uncached,treatment?.usage?.uncached),
    commandAttempts:difference(baseline?.commands?.attempts,treatment?.commands?.attempts)};
}

function behavior(run) {
  const selected=run.acceptance?.quality;
  if(!selected?.cases?.length)return null;
  return {accepted:run.acceptance.accepted,passed:selected.cases.filter(check=>check.passed).length,total:selected.cases.length,
    criticalFailures:selected.criticalFailures,failedCases:selected.cases.filter(check=>!check.passed).map(check=>check.id),
    families:run.acceptance.criteria.map(({id,status})=>({id,status,passed:selected.cases.filter(check=>check.family===id&&check.passed).length,
      total:selected.cases.filter(check=>check.family===id).length}))};
}

function summarize(run) {
  const usage=run.usage?.complete ? {complete:true,input:run.usage.input_tokens,cached:run.usage.cached_input_tokens,
    uncached:run.usage.uncached_input_tokens,output:run.usage.output_tokens,total:run.usage.billableTotalKnownTokens} :
    {complete:false,input:null,cached:null,uncached:null,output:null,total:null};
  const hasOutput=run.patchSha256&&run.patchSha256!==digest('');
  const execution=run.execution.timedOut?'timed-out':run.execution.status;
  const failure=run.execution.failedEvents?.length>0?'model-client-reported-failure':run.execution.error?'client-execution-error':null;
  return {execution,failure,exitCode:run.execution.exitCode,agentMessageObserved:Boolean(run.finalAnswer?.trim()),
    agentElapsedMs:run.elapsedMs,setupMs:run.setupMs,setupFiles:run.setupFiles,
    heldOutEvaluationMs:run.evaluationMs,usage,commands:commands(run.events??[]),behavior:hasOutput||execution==='completed'?behavior(run):null,
    normalTest:null,patch:null};
}

async function gitDiff(root,paths) {
  const result=await execute('git',['diff','--no-ext-diff','HEAD',...(paths?['--',...paths]:[])],
    {cwd:root,timeoutMs:10000,maxOutputBytes:1048576});
  assert(result.exitCode===0&&!result.truncated,'Could not verify the recorded patch');
  return result.output;
}

async function gradeDelivered(root,run,summary,definition) {
  if(!run.patchSha256||(!summary.behavior&&summary.execution!=='completed'))return null;
  const workspace=safePath(root,run.workRelative,{allowMissing:false});
  assert(digest(await gitDiff(workspace))===run.patchSha256,'Delivered workspace differs from its recorded patch');
  const fixtureManifest=fs.readFileSync(path.join(root,definition.fixture,'package.json'));
  const candidateManifest=safePath(workspace,'package.json');
  let normalExecution=null;
  if(!fs.existsSync(candidateManifest)||!fs.readFileSync(candidateManifest).equals(fixtureManifest)) {
    summary.normalTest={passed:null,reason:'Delivered npm test declaration differs from the frozen fixture.'};
  } else {
    const ordinary=await execute('npm',['test'],{cwd:workspace,timeoutMs:30000,maxOutputBytes:131072});
    normalExecution=ordinary;
    assert(!ordinary.processTreeTermination?.required||ordinary.processTreeTermination.confirmed,'Normal test process cleanup is unconfirmed');
    const testCount=/^(?:#|ℹ) tests (\d+)\s*$/m.exec(ordinary.output)?.[1];
    const observedCount=testCount===undefined?null:Number(testCount);
    const passed=ordinary.exitCode===0&&!ordinary.timedOut;
    summary.normalTest={passed:passed&&observedCount===null?null:passed&&observedCount>0,
      exitCode:ordinary.exitCode,elapsedMs:ordinary.elapsedMs,testCount:observedCount};
  }
  assert(digest(await gitDiff(workspace))===run.patchSha256,'Project test changed the delivered patch');
  writeAtomic(root,run.workRelative+'.normal-check.json',{workspacePatchSha256:run.patchSha256,test:summary.normalTest,execution:normalExecution});
  return {arm:run.arm,root:workspace};
}

function regressionSummary(audit,elapsedMs) {
  const arms={};
  for(const arm of armOrder)arms[arm]={...audit.summary[arm],controls:audit.controls[arm].suiteOutcomes,
    confirmed:audit.cases.filter(entry=>entry[arm].detected===true).length,missed:audit.cases.filter(entry=>entry[arm].detected===false).length,
    unscored:audit.cases.filter(entry=>entry[arm].detected===null).map(entry=>entry.id)};
  return {elapsedMs,total:audit.cases.length,arms,families:audit.families,
    cases:audit.cases.map(({id,family,baseline,treatment})=>({id,family,baseline,treatment}))};
}

export async function pairedReport(root,runId,protocolCommit) {
  id(runId);
  assert(/^[a-f0-9]{7,40}$/.test(protocolCommit),'Use the recorded pre-execution protocol commit');
  const directory=`docs/benchmarks/evidence/${runId}`;
  assert(!fs.existsSync(safePath(root,directory)),'Public evidence already exists; preserve the earlier report');
  const manifest=readJson(root,`.work/scopeway/benchmarks/${runId}/manifest.json`,16*1024*1024);
  assert(manifest.id===runId&&manifest.status!=='running'&&manifest.plan.repetitions===1&&manifest.plan.scenarios.length===1,
    'Wait for the single-pair benchmark to finish before grading');
  const scenario=manifest.plan.scenarios[0].id,definition=definitions[scenario];
  assert(definition?.language==='javascript'&&manifest.plan.sessions===2,'Choose a JavaScript quality scenario with exactly two planned sessions');
  const evaluatorIdentity=benchmarkEvaluatorIdentity(root);
  assert(JSON.stringify(evaluatorIdentity)===JSON.stringify(manifest.evaluatorIdentity),'The evaluator differs from its pre-execution identity');
  const revision=await execute('git',['rev-parse','--verify',protocolCommit+'^{commit}'],{cwd:root,timeoutMs:10000});
  const commit=revision.output.trim();
  assert(revision.exitCode===0&&commit===manifest.protocolRevision,'The protocol revision differs from the recorded starting commit');
  const files=[...Object.keys(evaluatorIdentity),...Object.keys(manifest.fixtureHashes[scenario]).map(file=>definition.fixture+'/'+file)];
  const tracked=await execute('git',['ls-tree','-r','--name-only',commit,'--',...files],{cwd:root,timeoutMs:10000});
  assert(tracked.exitCode===0&&files.every(file=>tracked.output.split(/\r?\n/).includes(file)),'The protocol commit omits fixture or evaluator files');
  const diff=await execute('git',['diff','--quiet','--no-ext-diff',commit,'--',...files],{cwd:root,timeoutMs:10000});
  assert(diff.exitCode===0,'The evaluator or fixture differs from the specified protocol commit');
  const arms={baseline:null,treatment:null},candidates=[];
  for(const run of manifest.runs) {
    assert(armOrder.includes(run.arm)&&arms[run.arm]===null&&run.workRelative===`.work/scopeway/benchmarks/${runId}/${scenario}-1/${run.arm}`,
      'Recorded pair does not match the prepared fixture paths');
    const summary=arms[run.arm]=summarize(run);
    const candidate=await gradeDelivered(root,run,summary,definition);
    if(candidate)candidates.push(candidate);
  }
  let regression=null;
  if(candidates.length===2&&armOrder.every(arm=>arms[arm].behavior)) {
    const started=performance.now();
    const audit=await auditQuality(definition,armOrder.map(arm=>candidates.find(candidate=>candidate.arm===arm)));
    const elapsedMs=Math.round(performance.now()-started);
    regression=regressionSummary(audit,elapsedMs);
    writeAtomic(root,`.work/scopeway/benchmarks/${runId}/regression-audit.json`,{receipt:audit.receipt,elapsedMs});
  }
  const exports=[];
  for(const candidate of candidates) {
    const patch=await gitDiff(candidate.root,['src','test','tests']);
    const appOnly=patch.trim()!==''&&!privateText.test(patch)&&!/^GIT binary patch/m.test(patch);
    if(appOnly) {
      const file=`${candidate.arm}.patch`;
      exports.push({file,patch});
      arms[candidate.arm].patch={file,sha256:digest(patch)};
    }
  }
  const observed={schemaVersion:1,kind:'matched-quality-pair',id:runId,scenario,protocolCommit,status:manifest.status,
    conditions:{model:manifest.environment.model,effort:manifest.environment.effort,profile:manifest.environment.profile,
      timeoutMs:manifest.plan.timeoutMs,plannedSessions:manifest.plan.sessions,attemptOrder:manifest.runs.map(run=>run.arm),
      preparedBeforeBoth:manifest.preparations[0].completedBeforeAgentRun,cliVersion:manifest.cliVersion,
      promptSha256:manifest.promptSha256[scenario],startingFiles:manifest.fixtureHashes[scenario],evaluatorIdentity},
    arms,paired:pairedAnalytics(arms,regression),regression};
  assert(JSON.stringify(benchmarkEvaluatorIdentity(root))===JSON.stringify(evaluatorIdentity),'The evaluator changed during grading');
  assert(!privateText.test(JSON.stringify(observed)),'Public report needs privacy review');
  for(const {file,patch} of exports)writeAtomic(root,`${directory}/${file}`,patch);
  if(exports.length)writeAtomic(root,`${directory}/.gitattributes`,'*.patch -text\n');
  writeAtomic(root,`${directory}/results.json`,observed);
  writeAtomic(root,`.work/scopeway/benchmarks/${runId}/public-report-receipt.json`,{
    resultsSha256:digest(fs.readFileSync(safePath(root,`${directory}/results.json`))),
    patches:Object.fromEntries(exports.map(({file,patch})=>[file,digest(patch)]))
  });
  return observed;
}

export function verifyPairEvidence(root,runId,protocolCommit) {
  id(runId);
  const directory=`docs/benchmarks/evidence/${runId}`;
  const manifest=readJson(root,`.work/scopeway/benchmarks/${runId}/manifest.json`,16*1024*1024);
  const report=readJson(root,`${directory}/results.json`);
  assert(report.id===manifest.id&&report.id===runId&&report.protocolCommit===protocolCommit&&report.status===manifest.status,
    'Published evidence differs from the retained study identity');
  assert(report.conditions.preparedBeforeBoth===true&&report.conditions.promptSha256===manifest.promptSha256[report.scenario]&&
    JSON.stringify(report.conditions.startingFiles)===JSON.stringify(manifest.fixtureHashes[report.scenario]),'Shared prompt or starting fixture mismatch');
  assert(['model','effort','profile'].every(key=>report.conditions[key]===manifest.environment[key])&&
    report.conditions.timeoutMs===manifest.plan.timeoutMs&&report.conditions.plannedSessions===manifest.plan.sessions,'Settings mismatch');
  assert(JSON.stringify(report.conditions.attemptOrder)===JSON.stringify(manifest.runs.map(run=>run.arm)),'Attempt order mismatch');
  if(manifest.evaluatorIdentity){
    const exported=readJson(root,`.work/scopeway/benchmarks/${runId}/public-report-receipt.json`);
    assert(JSON.stringify(report.conditions.evaluatorIdentity)===JSON.stringify(manifest.evaluatorIdentity)&&
      exported.resultsSha256===digest(fs.readFileSync(safePath(root,`${directory}/results.json`))),
    'Published report diverges from the retained evaluator or export receipt');
    assert(armOrder.every(arm=>!report.arms[arm]?.patch||exported.patches[arm+'.patch']===report.arms[arm].patch.sha256),
      'Published patch was not recorded in the export receipt');
  }
  for(const run of manifest.runs) {
    const {normalTest,patch,...published}=report.arms[run.arm];
    const {normalTest:unusedTest,patch:unusedPatch,...recorded}=summarize(run);
    assert(JSON.stringify(published)===JSON.stringify(recorded),'Published arm measurements differ from the recorded events');
    if(normalTest) {
      const normal=readJson(root,run.workRelative+'.normal-check.json');
      assert(normal.workspacePatchSha256===run.patchSha256&&JSON.stringify(normalTest)===JSON.stringify(normal.test),
        'Normal test measurements differ from the retained check');
    }
    if(patch) {
      assert(patch.file===run.arm+'.patch','Unexpected delivered patch path');
      const bytes=fs.readFileSync(safePath(root,`${directory}/${patch.file}`,{allowMissing:false}));
      assert(digest(bytes)===patch.sha256&&!privateText.test(bytes.toString('utf8')),'Published patch differs from its retained identity');
    }
  }
  if(report.regression) {
    const audit=readJson(root,`.work/scopeway/benchmarks/${runId}/regression-audit.json`);
    assert(JSON.stringify(report.regression)===JSON.stringify(regressionSummary(readJson(root,audit.receipt),audit.elapsedMs)),
      'Regression measurements differ from the retained audit');
  }
  const historicalControls={arms:{baseline:{eligible:true},treatment:{eligible:true}}};
  assert(JSON.stringify(report.paired)===JSON.stringify(pairedAnalytics(report.arms,manifest.evaluatorIdentity?report.regression:historicalControls)),
    'Paired analytics were not derived from reported observations');
  return {id:runId,verified:true,attempted:manifest.runs.length,completeAcceptedPair:report.paired.completeAcceptedPair};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    if(process.argv[2]==='verify')console.log(JSON.stringify(verifyPairEvidence(packageRoot(),process.argv[3],process.argv[4])));
    else {
      const result=await pairedReport(packageRoot(),process.argv[2],process.argv[3]);
      console.log(JSON.stringify({arms:result.arms,paired:result.paired,regression:result.regression?.arms??null}));
    }
  } catch(error) {console.error(error.message);process.exitCode=1;}
}
