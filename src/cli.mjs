import fs from 'node:fs';
import path from 'node:path';
import { assert, bounded, finiteInteger, json, packageRoot, parseFlags, readJson, readText, recoverLock, rootOf } from './lib.mjs';
import {loadConfig} from './config.mjs';

const manifest = readJson(packageRoot(),'package.json');
const help = `Agent Scopeway ${manifest.version}
Usage: scopeway COMMAND [arguments] [--root PATH] [--json]

init|upgrade|remove [--dry-run]       managed installation lifecycle
recover --owner-stopped              roll back an interrupted installation
doctor|verify [--full]               prerequisites and structural checks
discover                            bounded project metadata and commands
status [--state STATE]               concise task roster
resume ID [--full]                   every acceptance id, decisions and next step
context ID                          complete task contract
task start SPEC_JSON --actor A --expect 0
task claim|complete ID --actor A --expect N
task verify ID                       inspect required executed proof, read-only
task note|submit|amend|handoff|block|pause|cancel|recover ID INPUT_JSON --actor A --expect N
route [--file FILE|--module ID|--query TEXT|--task ID] [--phase inspect|implement|verify|review]
route --files FILE...                complete routing for up to 100 changed files
search --path PATH --text LITERAL    bounded authorized source search
rules list|verify|show ID|route --tag TAGS
skills list [--all] [--full] [--category design]
                                    installed skill metadata
skills match --query TEXT           bounded relevant skill suggestions
skills show ID|verify [--all]        verified skill loading and integrity
roles list|discover|import --path PATH [--native]
graph status|index|query|path|explain|affected
run COMMAND_ID [-- EXTRA_ARGS]       registered command and receipt
resources [recover ID --owner-stopped]
evaluate ID [--baseline JSON]        recorded observations, unknowns preserved
quality plan CONTRACT_JSON          contract-derived boundary cases, no execution
quality check CONTRACT_JSON EVIDENCE_JSON
pr run CONTRACT_JSON --out .work/EVIDENCE_JSON
pr check CONTRACT_JSON [EVIDENCE_JSON] [--base SHA] [--format markdown] [--require]
design brief [BRIEF_JSON]           compact design, interaction and review plan
design preferences add SPEC_JSON|list|remove ID
                                    explicit project preferences with provenance
bench plan|run|report                controlled local agent comparisons

JSON input paths are repository-relative; '-' reads stdin. No saved command executes on resume.
`;

function commandFlags(args) {
  if (!args.includes('route')) return parseFlags(args);
  // Collect route file selectors before the general parser rejects repeated flags.
  const remaining = [], files = [];
  let singles = 0, lists = 0;
  for (let index = 0; index < args.length; index++) {
    const match = /^--(file|files)(?:=(.*))?$/.exec(args[index]);
    if (!match) { remaining.push(args[index]); continue; }
    if (match[1] === 'file') singles++; else lists++;
    if (match[2] !== undefined) files.push(match[2]);
    else {
      const start = files.length;
      while (index + 1 < args.length && !args[index + 1].startsWith('--')) {
        files.push(args[++index]);
        if (match[1] === 'file') break;
      }
      assert(files.length > start, `Route --${match[1]} requires a file`);
    }
  }
  const parsed = parseFlags(remaining);
  if (parsed.positionals[0] !== 'route') return parseFlags(args);
  assert(!singles || !lists, 'Use either --file or --files for routing');
  assert(lists <= 1, 'Duplicate option: --files');
  assert(parsed.positionals.length === 1, 'Use route --file FILE or --files FILE...');
  if (singles === 1) parsed.flags.file = files[0];
  else if (singles || lists) parsed.flags.files = files;
  return parsed;
}

export async function run(args, io = {}) {
  const write = io.write ?? (value => process.stdout.write(value));
  const separator = args.indexOf('--');
  const extra = separator < 0 ? [] : args.slice(separator+1);
  const {flags,positionals} = commandFlags(separator < 0 ? args : args.slice(0,separator));
  const [command,subcommand,...rest] = positionals;
  const root = rootOf(flags.root);
  const options = Object.fromEntries(Object.entries(flags).map(([key,value])=>[key.replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase()),value]));
  const print = value => write(json(value));
  const input = file => file === '-' ? JSON.parse(fs.readFileSync(0,'utf8')) : readJson(root,file);
  if (!command || command === 'help' || flags.help) { write(help); return; }
  if (command === 'version' || flags.version) { print({name:manifest.name,version:manifest.version}); return; }
  const budget = flags.budget ? finiteInteger(flags.budget,'budget',1000,4194304)
    : ['doctor','verify'].includes(command) ? 10000 : loadConfig(root).context.maxBytes;
  let result;
  if (['init','upgrade','remove','recover'].includes(command)) {
    const installer = await import('./install.mjs');
    const operation = command === 'init' ? 'Install' : command[0].toUpperCase()+command.slice(1);
    if (flags.plan) options.plan = input(flags.plan);
    if (flags.config) options.config = input(flags.config);
    const fn = command === 'recover' ? installer.recoverInstall : installer[`${flags['dry-run'] ? 'plan' : 'apply'}${operation}`];
    assert(fn,`Unsupported installation operation: ${command}`);
    result = await fn(root,options);
  } else if (command === 'doctor' || command === 'verify') {
    const checks = await import('./verify.mjs'); result = await checks[command](root,options);
    if (result.passed === false || result.nodeSupported === false) process.exitCode = 1;
  } else if (command === 'discover') {
    result = (await import('./discovery.mjs')).discover(root,options);
    if(!flags.full) {
      const limit=flags.limit?finiteInteger(flags.limit,'limit',1,1000):20;
      result={...result,sources:result.sources.slice(0,limit),omittedSources:Math.max(0,result.sources.length-limit)};
    }
    write(bounded(result,budget));return result;
  }
  else if (['status','resume','context','task'].includes(command)) {
    const tasks = await import('./tasks.mjs');
    const action = command === 'task' ? subcommand : command;
    const taskArgs = command === 'task' ? rest : positionals.slice(1);
    if (action === 'status' || action === 'resume' && !taskArgs[0]) result = {schemaVersion:1,tasks:tasks.listTasks(root,options).filter(task=>flags.all || !['done','cancelled'].includes(task.state)).map(task=>({id:task.id,title:task.title,state:task.state,revision:task.revision,owner:task.owner,unfinished:task.criteria.filter(item=>item.required&&item.status!=='passed').map(item=>item.id),...(flags.details ? {nextAction:task.nextAction}: {})}))};
    else if (action === 'resume' || action === 'context') {
      const full = action==='context'||Boolean(flags.full);
      assert(taskArgs[0],'Task id required'); result = tasks.resumeTask(root,taskArgs[0],{full});
      write(bounded(result,full&&!flags.budget?Math.max(budget,64000):budget)); return result;
    } else if (command === 'task' && action === 'verify') {
      assert(taskArgs[0],'Task id required'); result = tasks.taskProofStatus(root,taskArgs[0]);
      if (!result.passed) process.exitCode = 1;
    } else {
      let taskId = taskArgs[0], payload = {};
      if (action === 'start') { payload=input(taskArgs[0]);taskId=payload.id; }
      else if (taskArgs[1]) payload=input(taskArgs[1]);
      const value = tasks.mutateTask(root,action,taskId,payload,{actor:flags.actor ?? 'agent',expect:finiteInteger(flags.expect,'expected revision')});
      result={schemaVersion:1,id:value.id,state:value.state,revision:value.revision,nextAction:value.nextAction};
    }
  } else if (command === 'route' || command === 'search' || command === 'graph') {
    const context = await import('./context.mjs');
    if (command === 'route') result=await context.route(root,{...options,compact:options.full!==true,budget});
    else if(command === 'search') result=context.search(root,{...options,budget});
    else if(subcommand === 'status' || !subcommand) result=context.graphStatus(root);
    else if(subcommand === 'index') result=context.graphIndex(root,options);
    else result=context.graphQuery(root,{...options,query:flags.query??rest.join(' '),operation:subcommand});
    write(bounded(result,flags.budget?budget:Math.max(budget,12000)));return result;
  } else if (command === 'rules') {
    const rules=await import('./rules.mjs');
    if(subcommand === 'verify') result=rules.verifyRules();
    else if(subcommand === 'show') { result=rules.listRulePacks().flatMap(pack=>pack.rules).find(rule=>rule.id===rest[0]);assert(result,'Unknown rule id'); }
    else if(subcommand === 'route') result=rules.selectRules(root,String(flags.tag??flags.tags??'code-change').split(','));
    else result={schemaVersion:1,packs:rules.listRulePacks().map(pack=>({id:pack.id,title:pack.title,rules:pack.rules.length,sources:pack.sources.length}))};
  } else if(command === 'skills') {
    const skills=await import('./skills.mjs');
    assert(['list','match','show','verify'].includes(subcommand), 'Use skills list, match, show or verify');
    if(subcommand==='verify') result=skills.verifySkills(root,options);
    else if(subcommand==='show') result=skills.readSkill(root,rest[0]);
    else if(subcommand==='match') result=skills.matchSkills(root,options);
    else result=(options.full ? skills.listSkills : skills.skillIndex)(root,options);
    if(result.ok===false)process.exitCode=1;
    write(bounded(result,flags.budget?budget:options.full||['list','show'].includes(subcommand)?Math.max(budget,64000):budget));return result;
  } else if(command === 'roles') {
    const roles=await import('./roles.mjs'); result=subcommand==='discover'?await roles.discoverRoleCatalog():subcommand==='import'?await roles.importRole(root,options):roles.listRoles(root);
  } else if(command === 'run') {
    assert(subcommand,'Command id required');
    result=await(await import('./commands.mjs')).runCommand(root,subcommand,{...options,args:extra});
    if(result.timedOut||result.signal||result.processTreeTermination?.required&&!result.processTreeTermination.confirmed)process.exitCode=1;
    else if(result.exitCode!==0)process.exitCode=result.exitCode??1;
  }
  else if(command === 'resources') {
    const commands=await import('./commands.mjs');result=subcommand==='recover'?commands.recoverResource(root,rest[0],Boolean(flags['owner-stopped'])):commands.resourceStatus(root);
  } else if(command === 'lock' && subcommand==='recover') result=recoverLock(root,rest[0],Boolean(flags['owner-stopped']));
  else if(command === 'evaluate') {
    const {getTask}=await import('./tasks.mjs');const metrics=await import('./metrics.mjs');result=metrics.evaluateTaskRecord(getTask(root,subcommand));if(flags.baseline)result=metrics.compareEvaluations(input(flags.baseline),result);
  } else if(command === 'quality') {
    assert(['plan','check'].includes(subcommand),'Use quality plan CONTRACT_JSON or quality check CONTRACT_JSON EVIDENCE_JSON');
    assert(rest[0],'Quality contract JSON path is required');
    const quality=await import('./quality.mjs');
    const spec=input(rest[0]);
    if(subcommand==='plan') result=quality.qualityPlan(root,spec);
    else {
      assert(rest[1],'Quality evidence JSON path is required');
      result=quality.checkQuality(root,spec,input(rest[1]));
      if(result.passed===false)process.exitCode=1;
    }
    write(bounded(result,flags.budget?budget:Math.max(budget,64000)));return result;
  } else if (command === 'pr') {
    assert(['run', 'check'].includes(subcommand) && rest[0], 'Use pr run or pr check with an acceptance contract');
    const pr = await import('./pr.mjs');
    if (subcommand === 'run') {
      assert(rest.length === 1 && typeof flags.out === 'string', 'Use pr run CONTRACT_JSON --out .work/EVIDENCE_JSON');
      result = await pr.runPrAcceptance(root, rest[0], flags.out);
    } else {
      assert(rest.length <= 2 && [undefined, 'json', 'markdown'].includes(flags.format) &&
        [undefined, true].includes(flags.require), 'Use pr check CONTRACT_JSON [EVIDENCE_JSON] [--format json|markdown] [--require]');
      result = await pr.checkPrAcceptance(root, rest[0], rest[1], { base: flags.base });
      if (flags.require && !result.passed) process.exitCode = 1;
      if (flags.format === 'markdown') { write(pr.formatPrAcceptance(result)); return result; }
    }
  } else if(command === 'design' && subcommand==='brief') {
    result=(await import('./design.mjs')).designBrief(root,rest[0] ? input(rest[0]) : undefined);
    write(bounded(result,budget));return result;
  } else if(command === 'design' && subcommand==='preferences') {
    const preferences = await import('./preferences.mjs');
    const [action, value, ...unused] = rest;
    assert(!unused.length && (action === 'list' && value === undefined || ['add', 'remove'].includes(action) && typeof value === 'string'), 'Use design preferences add SPEC_JSON, list or remove ID');
    result = action === 'list' ? preferences.listDesignPreferences(root)
      : action === 'add' ? preferences.recordDesignPreference(root, input(value))
      : preferences.removeDesignPreference(root, value);
    write(bounded(result,flags.budget ? budget : Math.max(budget,64000)));return result;
  }
  else if(command === 'bench') {const benchmark=await import('./bench.mjs');result=subcommand==='run'?await benchmark.runBenchmark(root,options):subcommand==='report'?benchmark.benchmarkReport(root,options):benchmark.benchmarkPlan(options);}
  else throw new Error(`Unknown command: ${command}; run scopeway help`);
  print(result);return result;
}
