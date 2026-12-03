import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {assert,digest,ensure,id,packageRoot,parseFlags,readJson,safePath,snapshot,writeAtomic} from '../src/lib.mjs';
import {execute} from '../src/commands.mjs';
import {applyInstall} from '../src/install.mjs';
import {modelRun,prepareWorkspace} from '../src/bench.mjs';

const fixtureFiles=['README.md','brief.json','package.json','test/site.test.mjs','site/docs/quickstart.html','site/docs/evidence.html'];
export const landingPrompt = `Build the complete small Agent Scopeway landing page specified in README.md and brief.json. The editorial engineering direction and product facts are settled. Choose a strong composition and implement real controls and useful local navigation. Work only in this repository, run its normal checks, and state actual verification and limits. Do not inspect sibling runs, external evaluator files, global skill libraries or private repositories. Do not install dependencies, access the network, commit or publish. Leave the final page at site/index.html with local assets. This is one independent build, not an opportunity to critique or repair another build.\n`;

export function inspectLanding(root) {
  const checks=[];
  const check=(name,run)=>{try {run();checks.push({name,passed:true});}catch(error){checks.push({name,passed:false,detail:error.message});}};
  let html='';
  check('A real page has semantic entry landmarks and a viewport declaration',()=>{
    html=fs.readFileSync(safePath(root,'site/index.html',{allowMissing:false}),'utf8');
    assert(/<main(?:\s|>)/i.test(html) && (html.match(/<h1(?:\s|>)/gi)||[]).length===1,'Expected main and one h1');
    assert(/<title>[^<]+<\/title>/i.test(html) && /name=["']viewport["']/i.test(html),'Expected title and viewport');
  });
  check('Local quickstart, evidence and installation destinations are real',()=>{
    for(const destination of ['quickstart','evidence'])assert(new RegExp(`href=["'](?:\\./)?docs/${destination}\\.html(?:#[^"']*)?["']`,'i').test(html),`Missing ${destination} link`);
    assert(/id=["']install["']/i.test(html),'Missing install anchor');
    const combined=html+fs.readFileSync(safePath(root,'site/docs/quickstart.html'),'utf8');
    assert(combined.includes('node bin/scopeway.mjs init --root ./your-project --dry-run'),'Missing exact local setup command');
    for(const destination of ['quickstart','evidence'])assert(fs.readFileSync(safePath(root,`site/docs/${destination}.html`),'utf8').includes('../index.html'),'Missing return link');
  });
  check('Styles and behavior are local and control preconditions exist',()=>{
    assert(/<button(?:\s|>)/i.test(html) && /copy/i.test(html) && /Inspect/.test(html) && /Implement/.test(html) && /Verify/.test(html),'Missing interaction preconditions');
    const assets=[...html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)=["']([^"']+)["']/gi)].map(match=>match[1]);
    for(const asset of assets){assert(!/^(?:[a-z][a-z\d+.-]*:|\/\/|\/)/i.test(asset),'External or absolute asset');assert(fs.statSync(safePath(root,'site/'+asset,{allowMissing:false})).isFile(),'Missing local asset');}
    assert(/<script\b/i.test(html),'Missing JavaScript interaction implementation');
    assert(/<style\b/i.test(html) || assets.some(asset=>asset.endsWith('.css')),'Missing page styles');
  });
  return {kind:'landing-static-preconditions',passed:checks.every(check=>check.passed),checks,rendered:'not-observed',interactions:'not-observed',limitations:['Static checks establish file and markup preconditions only. They do not execute controls, judge visual quality or prove responsive behavior.']};
}

export async function runLandingReview(root,options={},dependencies={}) {
  if(!options.live)return {kind:'landing-review-plan',sessions:2,serial:true,model:options.model??null,effort:options.effort??'medium',brief:'bench/fixtures/landing-page/brief.json',prompt:landingPrompt,preparation:'Both independent workspaces and treatment installation finish before either timed session.',review:'Retain first outputs and evaluate rendered behavior separately. No preference-derived win is assumed.'};
  assert(typeof options.model==='string' && options.model,'An explicit model is required');
  const runId=id(options.id??`landing-${Date.now()}`),relative=`.work/scopeway/benchmarks/${runId}`;
  const fixture=safePath(packageRoot(),'bench/fixtures/landing-page',{allowMissing:false});
  const run=dependencies.modelRun??modelRun;
  let report;
  if(options.resume) {
    report=readJson(root,`${relative}/manifest.json`,16777216);
    assert(report.schemaVersion===1 && report.kind==='paired-landing-review' && report.id===runId,'Invalid landing review manifest');
    assert(report.status==='stopped-failed-run' && report.runs.length===1 && report.runs[0].arm==='baseline','Only a stopped pair with an unattempted treatment can resume');
    assert(!report.runs[0].processTreeTermination?.required || report.runs[0].processTreeTermination.confirmed===true,'Previous process termination is unconfirmed');
    assert(report.model===options.model && report.effort===(options.effort??'medium'),'Resume must preserve the recorded model and effort');
    assert(report.timeoutMs===600000 && report.promptSha256===digest(landingPrompt),'Resume prompt or deadline differs');
    assert(JSON.stringify(report.fixtureIdentity)===JSON.stringify(snapshot(fixture,fixtureFiles)),'Original shared fixture changed');
    for(const arm of ['baseline','treatment'])assert(report.preparations[arm]?.workspace===`${relative}/${arm}`,'Resume workspace differs');
    const treatment=safePath(root,report.preparations.treatment.workspace,{allowMissing:false});
    for(const file of fixtureFiles)assert(fs.readFileSync(safePath(treatment,file)).equals(fs.readFileSync(safePath(fixture,file))),'Unattempted treatment fixture changed');
    assert(!fs.existsSync(safePath(treatment,'site/index.html')),'Unattempted treatment already has a generated page');
    report.resumedAt=new Date().toISOString();report.status='running';
  } else {
    assert(!fs.existsSync(safePath(root,relative)),'Landing review ID already exists');
    report={schemaVersion:1,id:runId,kind:'paired-landing-review',status:'preparing',model:options.model,effort:options.effort??'medium',timeoutMs:600000,promptSha256:digest(landingPrompt),fixtureIdentity:snapshot(fixture,fixtureFiles),preparations:{},runs:[],limits:['Fresh independent workspaces and matched inputs; global client configuration remains a confound.','A single pair is exploratory. Static preconditions and visual preference do not establish general superiority.']};
    ensure(safePath(root,relative));
    for(const arm of ['baseline','treatment']) {
      const workspace=safePath(root,`${relative}/${arm}`),startCommit=await prepareWorkspace(fixture,workspace);
      let installation=null;
      if(arm==='treatment')installation=await applyInstall(workspace);
      report.preparations[arm]={workspace:`${relative}/${arm}`,startCommit,installed:Boolean(installation),completedAt:new Date().toISOString()};
    }
    for(const file of fixtureFiles)assert(fs.readFileSync(safePath(root,`${relative}/baseline/${file}`)).equals(fs.readFileSync(safePath(root,`${relative}/treatment/${file}`))),'Prepared common fixture differs');
    report.preparedAt=new Date().toISOString();report.status='running';
  }
  writeAtomic(root,`${relative}/manifest.json`,report);
  for(const arm of ['baseline','treatment']) {
    if(report.runs.some(record=>record.arm===arm))continue;
    const workspace=safePath(root,report.preparations[arm].workspace),startedAt=new Date().toISOString();
    const result=await run(workspace,landingPrompt,{model:report.model,effort:report.effort,timeoutMs:report.timeoutMs});
    const unsafe=result.processTreeTermination?.required && result.processTreeTermination.confirmed!==true;
    const verification=unsafe?null:inspectLanding(workspace);
    const normalCheck=unsafe?null:await execute('node',['--test','--test-concurrency=1','test/*.test.mjs'],{cwd:workspace,timeoutMs:30000,maxOutputBytes:32768});
    const record={arm,startedAt,...result,staticPreconditions:verification,normalCheck};
    report.runs.push(record);
    report.status=unsafe?'stopped-unconfirmed-process':result.execution.status==='completed'?'running':'stopped-failed-run';
    writeAtomic(root,`${relative}/${arm}.json`,record);writeAtomic(root,`${relative}/manifest.json`,report);
    if(unsafe || report.status!=='running' && report.runs.length<2)return report;
  }
  report.status=report.runs.every(record=>record.execution.status==='completed')?'completed':'completed-with-failed-runs';writeAtomic(root,`${relative}/manifest.json`,report);
  return report;
}

if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const {flags}=parseFlags(process.argv.slice(2));
  const report=await runLandingReview(packageRoot(),flags);
  console.log(JSON.stringify({id:report.id,kind:report.kind,status:report.status,preparedAt:report.preparedAt,runs:report.runs?.map(({arm,execution,elapsedMs,usage,staticPreconditions,normalCheck})=>({arm,execution,elapsedMs,usage,staticPreconditions,normalExitCode:normalCheck?.exitCode}))}));
  if(report.status && report.status!=='completed')process.exitCode=1;
}
