import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { assert, digest, ensure, id, json, packageRoot, readJson, safePath, snapshot, writeAtomic } from './lib.mjs';
import { execute } from './commands.mjs';
import { collectUsage, aggregateRuns } from './metrics.mjs';

function scenarios() {
  const source = packageRoot();
  assert(fs.existsSync(path.join(source,'bench/scenarios.json')), 'Benchmark corpus is not installed in project runtimes; run this command from the full toolkit checkout or release package');
  const manifest = readJson(source,'bench/scenarios.json');
  assert(manifest.schemaVersion===1 && Array.isArray(manifest.scenarios),'Unsupported scenario manifest');
  return manifest.scenarios;
}

export function benchmarkPlan(options={}) {
  const selected=scenarios().filter(scenario=>!options.scenario || scenario.id===options.scenario);
  assert(selected.length,'Unknown benchmark scenario');
  const repetitions=Number(options.repetitions??1);
  assert(Number.isSafeInteger(repetitions)&&repetitions>=1&&repetitions<=10,'Repetitions must be 1..10');
  const firstArm=options.firstArm??'baseline';
  const timeoutMs=Number(options.timeoutMs??600000);
  assert(['baseline','treatment'].includes(firstArm),'First arm must be baseline or treatment');
  assert(Number.isSafeInteger(timeoutMs)&&timeoutMs>0,'Timeout must be a positive integer in milliseconds');
  return {schemaVersion:1,kind:'benchmark-plan',scenarios:selected.map(({id,title,family,criteria,scriptedFollowup})=>({id,title,family,criteria,scriptedFollowup:scriptedFollowup??null})),repetitions,sessions:selected.reduce((sum,scenario)=>sum+(scenario.scriptedFollowup?4:2),0)*repetitions,serial:true,firstArm,model:options.model??null,effort:options.effort??'medium',timeoutMs,limits:{requiresLiveFlag:true,maximumSessions:200,network:'Agent-run network policy must be verified at the host; no bypass flags are used.',providerTokenLimit:'Only enforceable if the selected client/provider exposes one; otherwise usage is measured after each turn.'},quality:'Independent held-out acceptance, task execution and telemetry completeness are separate.',note:'Use --scenario bug-fix for the two-session pilot. Scripted continuations add one fresh session per arm. Without --live, run only creates this reviewable plan.'};
}

function copiedFiles(root,relative='') {
  const entries=[];
  for(const entry of fs.readdirSync(path.join(root,relative),{withFileTypes:true})){
    if(['.git','node_modules','.work','__pycache__'].includes(entry.name)||entry.isSymbolicLink())continue;
    const child=path.posix.join(relative,entry.name);
    if(entry.isDirectory())entries.push(...copiedFiles(root,child));else if(entry.isFile())entries.push(child);
  }
  return entries.sort();
}

async function git(root,args) {
  const result=await execute('git',args,{cwd:root,timeoutMs:10000,maxOutputBytes:262144});
  assert(result.exitCode===0,`Git benchmark preparation failed: ${result.errorOutput}`);
  return args[0] === 'diff' ? result.output : result.output.trim();
}

export function benchmarkEvaluatorIdentity(root) {
  const quality = copiedFiles(root,'bench/quality').filter(file=>/\.(mjs|py)$/.test(file));
  return snapshot(root,['bench/scenarios.json','bench/evaluators.mjs','bench/paired-report.mjs','bench/quality-benchmark.mjs',...quality].sort());
}

async function sourceRevision(root) {
  const result=await execute('git',['rev-parse','--show-prefix','HEAD'],{cwd:root,timeoutMs:10000,maxOutputBytes:4096});
  const parts=result.output.trimEnd().split(/\r?\n/);
  return result.exitCode===0&&parts.length===2&&parts[0]===''&&/^[a-f\d]{40,64}$/.test(parts[1])?parts[1]:null;
}

export async function prepareWorkspace(source,target) {
  assert(!fs.existsSync(target),'Benchmark workspace already exists; choose a new run id');
  ensure(target);
  for(const file of copiedFiles(source)){
    const destination=safePath(target,file);ensure(path.dirname(destination));fs.copyFileSync(path.join(source,file),destination);
  }
  await git(target,['init','-b','main']);
  await git(target,['-c','user.name=Scopeway Benchmark','-c','user.email=benchmark@example.invalid','add','.']);
  await git(target,['-c','user.name=Scopeway Benchmark','-c','user.email=benchmark@example.invalid','-c','commit.gpgsign=false','commit','-m','Freeze synthetic benchmark fixture']);
  return git(target,['rev-parse','HEAD']);
}

function eventSummary(event) {
  if(event.type==='turn.started')return {type:event.type};
  if(event.type==='turn.completed')return {type:event.type,usage:event.usage??null};
  if(event.type==='thread.started')return {type:event.type,thread_id:event.thread_id};
  if(['turn.failed','turn.aborted','turn.cancelled','turn.interrupted','error'].includes(event.type))return {type:event.type,usage:event.usage??null,message:event.error?.message??event.message??'unknown'};
  if(event.type==='item.completed'){
    const item=event.item??{};
    if(item.type==='agent_message')return {type:event.type,item:{type:item.type,text:item.text}};
    if(item.type==='command_execution')return {type:event.type,item:{type:item.type,command:item.command,exit_code:item.exit_code,status:item.status,outputBytes:Buffer.byteLength(item.aggregated_output??'')}};
    return {type:event.type,item:{type:item.type}};
  }
  return null;
}

export async function modelRun(workspace,prompt,options,executeRun=execute) {
  const events=[];let invalidEvents=0;
  const args=['exec','--json','--color','never','--cd',workspace,'--sandbox','workspace-write','--ephemeral'];
  if(options.model)args.push('--model',options.model);
  args.push('-c',`model_reasoning_effort=${JSON.stringify(options.effort??'medium')}`);
  if(options.profile)args.push('--profile',options.profile);
  args.push('-');
  let executionError=null;
  const result=await executeRun('codex',args,{cwd:workspace,input:prompt,timeoutMs:Number(options.timeoutMs??600000),maxOutputBytes:1048576,onLine:line=>{
    if(!line.trim())return;
    try{const event=eventSummary(JSON.parse(line));if(event)events.push(event);}catch{invalidEvents++;}
  }}).catch(error=>{if(!error.execution)throw error;executionError=error.message;return error.execution;});
  const failures=events.filter(event=>['turn.failed','turn.aborted','turn.cancelled','turn.interrupted','error'].includes(event.type));
  const stopped=!result.processTreeTermination?.required||result.processTreeTermination.confirmed===true;
  const completed=result.exitCode===0&&!failures.length&&!result.timedOut&&!executionError&&stopped&&events.some(event=>event.type==='turn.completed');
  const streamComplete=result.exitCode!==null&&!result.timedOut&&!executionError&&invalidEvents===0&&stopped;
  return {execution:{exitCode:result.exitCode,signal:result.signal,timedOut:result.timedOut,failedEvents:failures,invalidEvents,error:executionError,status:completed?'completed':'failed'},elapsedMs:result.elapsedMs,events,usage:collectUsage(events,{executionComplete:streamComplete}),outputBytes:result.outputBytes,stderr:result.errorOutput,finalAnswer:events.filter(event=>event.item?.type==='agent_message').map(event=>event.item.text).join('\n\n'),processTreeTermination:result.processTreeTermination};
}

export async function runBenchmark(root,options={}, {execute:executeRun=execute,evaluate:evaluateRun}={}) {
  const plan=benchmarkPlan({...options,scenario:options.scenario??'bug-fix'});
  if(!options.live)return plan;
  assert(typeof options.model==='string'&&options.model,'Live comparisons require an explicit supported --model in both arms');
  assert(plan.sessions<=Number(options.maxSessions??2),'Planned sessions exceed --max-sessions; set the explicit study allowance');
  const runId=id(options.id??`pilot-${Date.now()}`);
  const baseRelative=`.work/scopeway/benchmarks/${runId}`;
  const base=safePath(root,baseRelative);
  ensure(path.dirname(base));
  try { fs.mkdirSync(base); }
  catch(error) {
    if(error.code==='EEXIST')throw new Error('Benchmark run already exists');
    throw error;
  }
  const cli=await executeRun('codex',['--version'],{cwd:root,timeoutMs:10000,maxOutputBytes:4096});
  assert(cli.exitCode===0,'Codex CLI is unavailable');
  const scenarioList=scenarios().filter(scenario=>plan.scenarios.some(item=>item.id===scenario.id));
  const toolkitFiles=copiedFiles(packageRoot()).filter(file=>/^(src|bin|rules|skills|schemas|profiles)\//.test(file)||file==='package.json');
  const evaluatorIdentity=benchmarkEvaluatorIdentity(packageRoot());
  const frozen={schemaVersion:1,id:runId,createdAt:new Date().toISOString(),plan,cliVersion:cli.output.trim(),promptSha256:{},fixtureHashes:{},toolkitIdentity:snapshot(packageRoot(),toolkitFiles),evaluatorIdentity,protocolRevision:await sourceRevision(packageRoot()),environment:{node:process.version,platform:process.platform,model:options.model,effort:options.effort??'medium',profile:options.profile??null,userConfig:'Existing client configuration retained identically in both arms; global instructions and enabled integrations may remain confounds.',isolation:'Independent Git roots and ephemeral sessions. The runner does not enforce read isolation between the workspaces and evaluator checkout.'},runs:[],status:'running'};
  const evaluatorUnchanged=()=>JSON.stringify(benchmarkEvaluatorIdentity(packageRoot()))===JSON.stringify(evaluatorIdentity);
  writeAtomic(root,`${baseRelative}/manifest.json`,frozen);
  for(const scenario of scenarioList)for(let repetition=0;repetition<plan.repetitions;repetition++){
    const prompt=`${scenario.prompt}\n\nRead the project's documented contract and normal checks. Complete the requested behavior and regression tests, then run relevant local verification. Preserve unrelated work. Work only in this repository; do not inspect sibling workspaces or external evaluator sources. Do not commit or publish. In your final answer state what changed and what you actually verified.\n`;
    frozen.promptSha256[scenario.id]=digest(prompt);
    const fixture=safePath(packageRoot(),scenario.fixture,{allowMissing:false});
    frozen.fixtureHashes[scenario.id]=snapshot(fixture,copiedFiles(fixture));
    const order=[plan.firstArm,plan.firstArm==='baseline'?'treatment':'baseline'];
    if(repetition%2)order.reverse();
    const prepared={};
    for(const arm of ['baseline','treatment']){
      const workRelative=`${baseRelative}/${scenario.id}-${repetition+1}/${arm}`;
      const workspace=safePath(root,workRelative);
      const preparing=performance.now();
      const startCommit=await prepareWorkspace(fixture,workspace);
      let setupMs=0,setupFiles=0;
      if(arm==='treatment'){
        const started=performance.now();
        const {applyInstall}=await import('./install.mjs');
        const installed=applyInstall(workspace,{sourceRoot:packageRoot()});
        setupMs=Math.round(performance.now()-started);setupFiles=installed.changes?.length??installed.coverage?.runtimeFiles??null;
        await git(workspace,['add','.']);
        await git(workspace,['-c','user.name=Scopeway Benchmark','-c','user.email=benchmark@example.invalid','-c','commit.gpgsign=false','commit','-m','Install pinned workflow for treatment']);
      }
      prepared[arm]={workRelative,workspace,startCommit,setupMs,setupFiles,preparationMs:Math.round(performance.now()-preparing)};
    }
    const startingFiles=frozen.fixtureHashes[scenario.id];
    for(const preparedArm of Object.values(prepared)) {
      assert(JSON.stringify(snapshot(preparedArm.workspace,Object.keys(startingFiles)))===JSON.stringify(startingFiles),
        'A prepared arm changed common task files before execution');
    }
    frozen.preparations??=[];
    frozen.preparations.push({scenario:scenario.id,repetition:repetition+1,arms:Object.fromEntries(Object.entries(prepared).map(([arm,{workspace,...entry}])=>[arm,entry])),completedAt:new Date().toISOString(),completedBeforeAgentRun:true});
    writeAtomic(root,`${baseRelative}/manifest.json`,frozen);
    for(const arm of order){
      if(!evaluatorUnchanged()){
        frozen.status='stopped-evaluator-drift';
        writeAtomic(root,`${baseRelative}/manifest.json`,frozen);
        return benchmarkReport(root,{id:runId});
      }
      const {workRelative,workspace,startCommit,setupMs,setupFiles}=prepared[arm];
      const agentStartedAt=new Date().toISOString();
      let run=await modelRun(workspace,prompt,options,executeRun);
      const stages=[{stage:'initial',...run}];
      let followupPerformed=false;
      if(scenario.scriptedFollowup && run.execution.status==='completed'){
        assert(scenario.scriptedFollowup.trigger==='after-initial-turn','Unsupported scripted follow-up trigger');
        const followupPrompt=`Continue the work in this repository in a fresh session. Read the current project state and any progress notes; retain all unfinished original acceptance.\n\nOriginal request:\n${scenario.prompt}\n\nLatest user follow-up:\n${scenario.scriptedFollowup.prompt}\n\nWork only in this repository. Do not inspect sibling workspaces or external evaluator sources, commit or publish. Run affected checks and report the actual outcome.\n`;
        frozen.promptSha256[`${scenario.id}:followup`]=digest(followupPrompt);
        const followup=await modelRun(workspace,followupPrompt,options,executeRun);stages.push({stage:'fresh-followup',...followup});followupPerformed=true;
        run={...followup,elapsedMs:stages.reduce((sum,stage)=>sum+stage.elapsedMs,0),events:stages.flatMap(stage=>stage.events),usage:collectUsage(stages.flatMap(stage=>stage.events),{executionComplete:stages.every(stage=>stage.usage.complete)}),outputBytes:stages.reduce((sum,stage)=>sum+stage.outputBytes,0)};
      }
      const unconfirmed=stages.some(stage=>stage.execution.timedOut&&stage.processTreeTermination?.confirmed!==true||stage.processTreeTermination?.required&&!stage.processTreeTermination.confirmed);
      let acceptance={accepted:null,evaluated:false,reason:'Process termination is unconfirmed; retained workspace requires stopped-owner review.'},evaluationMs=null,patch=null,status=null,treatmentCommit=null;
      if(!unconfirmed){
        const evaluationStart=performance.now();
        const evaluateScenario=evaluateRun??(await import('../bench/evaluators.mjs')).evaluateScenario;
        if(evaluatorUnchanged()){
          acceptance=await evaluateScenario(scenario.id,workspace);
          evaluationMs=Math.round(performance.now()-evaluationStart);
        }
        if(!evaluatorUnchanged())acceptance={accepted:null,evaluated:false,reason:'Evaluator inputs changed during the run.'};
        await git(workspace,['add','--intent-to-add','.']);
        patch=await git(workspace,['diff','--no-ext-diff','HEAD']);
        status=await git(workspace,['status','--porcelain']);
        treatmentCommit=arm==='treatment'?await git(workspace,['rev-parse','HEAD']):null;
      }
      const record={scenario:scenario.id,arm,repetition:repetition+1,startCommit,treatmentCommit,agentStartedAt,...run,stages,setupMs,setupFiles,evaluationMs,acceptance,workRelative,status,patchSha256:patch===null?null:digest(patch),followup:{required:Boolean(scenario.scriptedFollowup),performed:followupPerformed,limitation:scenario.scriptedFollowup&&!followupPerformed?'Initial execution failed; the fresh-session continuation was not attempted.':null}};
      frozen.runs.push(record);
      if(patch!==null)writeAtomic(root,`${baseRelative}/${scenario.id}-${repetition+1}/${arm}.patch`,patch);
      writeAtomic(root,`${baseRelative}/${scenario.id}-${repetition+1}/${arm}.json`,record);
      writeAtomic(root,`${baseRelative}/manifest.json`,frozen);
      if(unconfirmed){frozen.status='stopped-unconfirmed-process';writeAtomic(root,`${baseRelative}/manifest.json`,frozen);return benchmarkReport(root,{id:runId});}
      if(!evaluatorUnchanged()){
        frozen.status='stopped-evaluator-drift';
        writeAtomic(root,`${baseRelative}/manifest.json`,frozen);
        return benchmarkReport(root,{id:runId});
      }
    }
  }
  frozen.status='completed';frozen.summary=aggregateRuns(frozen.runs);writeAtomic(root,`${baseRelative}/manifest.json`,frozen);
  return benchmarkReport(root,{id:runId});
}

export function benchmarkReport(root,options={}) {
  assert(options.id,'Report requires --id');id(options.id);
  const manifest=readJson(root,`.work/scopeway/benchmarks/${options.id}/manifest.json`,16*1024*1024);
  return {schemaVersion:1,id:manifest.id,status:manifest.status,cliVersion:manifest.cliVersion,environment:manifest.environment,preparations:manifest.preparations??[],summary:manifest.summary??aggregateRuns(manifest.runs),runs:manifest.runs.map(({scenario,arm,repetition,execution,agentStartedAt,elapsedMs,setupMs,evaluationMs,usage,acceptance,finalAnswer,patchSha256,followup,processTreeTermination})=>({scenario,arm,repetition,execution,agentStartedAt,elapsedMs,setupMs,evaluationMs,usage,acceptance,finalAnswer,patchSha256,followup,processTreeTermination})),limitations:['Exploratory local comparison; not a general speed or cost guarantee.','Client/provider/global configuration, cold caches, service latency and arm order may affect the result.','Human-intervention, redundant-check and false-stop metrics require review; missing annotations are unknown.','Withheld evaluator acceptance is independent of the agent final answer.','Fresh-session scripted follow-ups exercise a local handoff, not automatic context compaction or a production recovery service.','Timeout cleanup confirms the Windows descendant tree or owned POSIX process group. Processes that deliberately escape OS ownership require separate owner review; this is not a process sandbox.']};
}
