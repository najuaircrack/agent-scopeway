import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const destination=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(destination,'../..');
const runId=process.argv[2] || 'landing-61-ultra-20261204';
if(!/^[a-z0-9-]+$/.test(runId))throw new Error('Invalid comparison ID');
const source=path.join(root,'.work/scopeway/benchmarks',runId);
const manifest=JSON.parse(fs.readFileSync(path.join(source,'manifest.json'),'utf8'));
if(!['completed','completed-with-failed-runs'].includes(manifest.status) || manifest.runs.length!==2)throw new Error('Both arms must be attempted before building their review.');

function identity(directory,prefix='') {
  const result={};
  for(const entry of fs.readdirSync(path.join(directory,prefix),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))) {
    const relative=path.posix.join(prefix,entry.name),file=path.join(directory,relative);
    if(entry.isSymbolicLink())throw new Error('Linked output is not a portable page asset.');
    if(entry.isDirectory())Object.assign(result,identity(directory,relative));
    else result[relative]=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  }
  return result;
}

const outputs={};
for(const [arm,name] of [['baseline','baseline'],['treatment','scopeway']]) {
  const generated=path.join(source,arm,'site'),retained=path.join(destination,name);
  if(!fs.existsSync(retained))fs.cpSync(generated,retained,{recursive:true,errorOnExist:true,force:false});
  const original=identity(generated),copied=identity(retained);
  if(JSON.stringify(original)!==JSON.stringify(copied))throw new Error(`Retained ${name} differs from its first output; preserve repairs in a separate location.`);
  outputs[name]=copied;
}
const previous=fs.existsSync(path.join(destination,'results.json'))?JSON.parse(fs.readFileSync(path.join(destination,'results.json'),'utf8')):null;
const reviewFile=path.join(root,'docs/benchmarks/evidence/landing-review-20261204/browser-review.json');
const review=fs.existsSync(reviewFile)?JSON.parse(fs.readFileSync(reviewFile,'utf8')):null;
const report={schemaVersion:1,runId,date:'2026-12-04',toolkitCommit:previous?.toolkitCommit || execFileSync('git',['rev-parse','2f8d5f5'],{cwd:root,encoding:'utf8'}).trim(),model:manifest.model,effort:manifest.effort,timeoutMs:manifest.timeoutMs,promptSha256:manifest.promptSha256,fixtureIdentity:manifest.fixtureIdentity,preparedAt:manifest.preparedAt,preparations:manifest.preparations,outputs,arms:manifest.runs.map(run => ({arm:run.arm==='treatment'?'scopeway':run.arm,execution:run.execution.status,elapsedMs:run.elapsedMs,usage:run.usage,normalExitCode:run.normalCheck?.exitCode,staticPreconditions:run.staticPreconditions,rendered:review?.arms.find(arm => arm.arm===(run.arm==='treatment'?'scopeway':run.arm)) || null})),limits:[...manifest.limits,'All displayed outputs are byte-identical copies of the first generated site directories. No review repairs are included.','Timed sessions exclude preparation, installation and independent browser review.','Serial baseline-first order, service latency and global client settings can affect the measured difference.']};
report.resumedAt=manifest.resumedAt || null;
report.runnerRecoveryCommit=execFileSync('git',['rev-parse','889e2f3'],{cwd:root,encoding:'utf8'}).trim();
for(const arm of report.arms) {
  const run=manifest.runs.find(run=>(run.arm==='treatment'?'scopeway':run.arm)===arm.arm);
  arm.startedAt=run.startedAt;
  arm.timedOut=run.execution.timedOut===true;
  arm.processTreeTermination=run.processTreeTermination || null;
  const output=run.normalCheck?.output || '';
  arm.normalTests=Object.fromEntries(['tests','pass','fail','skipped'].map(key=>[key,Number(output.match(new RegExp(`\\b${key}\\s+(\\d+)`))?.[1] ?? NaN)]));
}
fs.writeFileSync(path.join(destination,'results.json'),JSON.stringify(report,null,2)+'\n');

const byArm=Object.fromEntries(report.arms.map(arm => [arm.arm,arm]));
const number=value => value===null || value===undefined?'Unknown':new Intl.NumberFormat('en-US').format(value);
const rows=[['Session completion',...['baseline','scopeway'].map(arm => byArm[arm].timedOut?'Timed out':byArm[arm].execution==='completed'?'Completed':'Failed')],['Agent session',...['baseline','scopeway'].map(arm => `${(byArm[arm].elapsedMs/1000).toFixed(1)} s`)],['Reported input + output tokens',...['baseline','scopeway'].map(arm => number(byArm[arm].usage.billableTotalKnownTokens))],['Normal tests',...['baseline','scopeway'].map(arm => `${number(byArm[arm].normalTests.pass)}/${number(byArm[arm].normalTests.tests)}`)],['Independent browser checks',...['baseline','scopeway'].map(arm => {const checks=byArm[arm].rendered?.checks;return checks?`${checks.filter(check=>check.passed).length}/${checks.length}`:'Pending independent review';})]];
const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Scopeway: independent landing-page comparison</title>
<style>
:root{font-family:Arial,sans-serif;color:#202321;background:#f4f5f3;font-synthesis:none}*{box-sizing:border-box}body{margin:0}header,main{max-width:1640px;margin:auto;padding:24px}header{padding-bottom:4px}.eyebrow{font-size:14px;color:#52635b;margin:0 0 12px}h1{font-size:clamp(28px,4vw,48px);letter-spacing:-.045em;line-height:1.05;margin:0 0 16px}p{font-size:16px;line-height:1.5;max-width:88ch;color:#4c5550}.controls{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin:24px 0}fieldset{border:0;padding:0;margin:0;display:flex;gap:4px}legend{font-size:14px;color:#4c5550;margin-bottom:8px}button,a{font:inherit}button{padding:10px 14px;background:#fff;border:1px solid #c6cec8;border-radius:5px;cursor:pointer;color:#202321}button[aria-pressed=true]{background:#254d3c;border-color:#254d3c;color:#fff}button:focus-visible,a:focus-visible{outline:3px solid #d47928;outline-offset:3px}.panes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}.panes.single{grid-template-columns:minmax(0,1fr)}article{min-width:0}article[hidden]{display:none}.pane-title{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px}.pane-title h2{margin:0;font-size:20px}.pane-title a{font-size:14px;color:#254d3c;text-underline-offset:3px}.viewport{position:relative;overflow:hidden;background:white;outline:1px solid #c6cec8;max-width:100%;margin:0 auto}iframe{display:block;position:absolute;left:0;top:0;transform-origin:top left;border:0;background:white}.measurements{overflow-x:auto;margin:36px 0 20px}table{border-collapse:collapse;width:100%;max-width:900px;background:#fff;text-align:left}caption{text-align:left;font-weight:700;padding:0 0 12px}th,td{padding:13px 16px;border-bottom:1px solid #e0e5e0;font-size:15px}thead th{color:#254d3c}tbody th{font-weight:400}.note{font-size:14px;max-width:100ch}footer{padding-top:8px}footer a{color:#254d3c}@media(max-width:760px){header,main{padding:20px 16px}.panes{grid-template-columns:1fr}.pane-title{align-items:flex-start}button{padding:10px}.controls{gap:20px}th,td{padding:12px 10px}}
</style></head><body><header><p class="eyebrow">Independent first outputs · 4 December 2026</p><h1>Same brief. Two builds.</h1><p>Both pages were built by GPT-6.1 Sol at ultra effort in separate fresh sessions. The baseline used the shared brief. The second build also received the frozen Scopeway workflow. Choose the same viewport for both, or open either page at full size.</p><p><strong>Both sessions reached the ten-minute limit.</strong> Token usage is unknown; this pair cannot establish faster completion or token savings.</p></header>
<main><div class="controls"><fieldset id="mode"><legend>Show</legend><button data-mode="both" aria-pressed="true">Both designs</button><button data-mode="baseline" aria-pressed="false">Baseline</button><button data-mode="scopeway" aria-pressed="false">With Scopeway</button></fieldset><fieldset id="size"><legend>Page viewport</legend><button data-width="1440" data-height="900" aria-pressed="true">Desktop</button><button data-width="1280" data-height="720" aria-pressed="false">Short laptop</button><button data-width="390" data-height="844" aria-pressed="false">Phone</button></fieldset></div>
<div class="panes">${[['baseline','Baseline'],['scopeway','With Scopeway']].map(([arm,label])=>`<article data-arm="${arm}"><div class="pane-title"><h2>${label}</h2><a href="${arm}/index.html" target="_blank" rel="noopener">Open original page</a></div><div class="viewport"><iframe src="${arm}/index.html" title="${label} original landing page" allow="clipboard-write"></iframe></div></article>`).join('')}</div>
<div class="measurements"><table><caption>Measured in this pair</caption><thead><tr><th scope="col">Measurement</th><th scope="col">Baseline</th><th scope="col">With Scopeway</th></tr></thead><tbody>${rows.map(([label,...values])=>`<tr><th scope="row">${label}</th>${values.map(value=>`<td>${value}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="note">Session time excludes setup, installation and this independent review. Cached input is included once in input tokens. Both original outputs are retained byte for byte. A single pair cannot establish a general quality or efficiency advantage; visual preference is yours to judge.</p><footer><a href="results.json">Read the retained measurements and checks</a></footer></main>
<script>
let width=1440,height=900;
const panes=document.querySelector('.panes');
function fit(){for(const box of document.querySelectorAll('.viewport')){const frame=box.querySelector('iframe');const scale=Math.min(1,box.parentElement.clientWidth/width);box.style.width=(width*scale)+'px';box.style.height=(height*scale)+'px';frame.style.width=width+'px';frame.style.height=height+'px';frame.style.transform='scale('+scale+')';}}
document.querySelector('#mode').addEventListener('click',event=>{const button=event.target.closest('button');if(!button)return;for(const item of document.querySelectorAll('#mode button'))item.setAttribute('aria-pressed',String(item===button));const mode=button.dataset.mode;panes.classList.toggle('single',mode!=='both');for(const article of panes.children)article.hidden=mode!=='both'&&article.dataset.arm!==mode;fit();});
document.querySelector('#size').addEventListener('click',event=>{const button=event.target.closest('button');if(!button)return;for(const item of document.querySelectorAll('#size button'))item.setAttribute('aria-pressed',String(item===button));width=Number(button.dataset.width);height=Number(button.dataset.height);fit();});
new ResizeObserver(fit).observe(panes);fit();
</script></body></html>\n`;
fs.writeFileSync(path.join(destination,'index.html'),html);
const retained=path.join(root,'docs/benchmarks/evidence/landing-review-20261204');fs.mkdirSync(retained,{recursive:true});
fs.writeFileSync(path.join(retained,'comparison.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({id:runId,model:report.model,effort:report.effort,arms:report.arms.map(({arm,elapsedMs,usage}) => ({arm,elapsedMs,tokens:usage.billableTotalKnownTokens})),originalsVerified:true}));
