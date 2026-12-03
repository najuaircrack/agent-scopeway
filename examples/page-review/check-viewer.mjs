import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';

const root=process.cwd(),directory=fs.mkdtempSync(path.join(root,'.work/viewer-browser-'));
const evidence=path.join(root,'docs/benchmarks/evidence/landing-review-20261204');
const child=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-gpu','--no-first-run','--disable-background-networking','--remote-debugging-port=0',`--user-data-dir=${directory}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let socket;
try {
  for(let count=0;count<100&&!fs.existsSync(path.join(directory,'DevToolsActivePort'));count++)await pause(100);
  const port=fs.readFileSync(path.join(directory,'DevToolsActivePort'),'utf8').split('\n')[0];
  const targets=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket=new WebSocket(targets.find(target=>target.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
  let sequence=0;const pending=new Map();
  socket.addEventListener('message',event=>{const message=JSON.parse(String(event.data)),entry=pending.get(message.id);if(!entry)return;clearTimeout(entry.timer);pending.delete(message.id);message.error?entry.reject(new Error(message.error.message)):entry.resolve(message.result);});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++sequence;const timer=setTimeout(()=>{pending.delete(id);reject(new Error(method+' timed out'));},10000);pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));});
  const evaluate=async(fn,arg=null)=>{const result=await send('Runtime.evaluate',{expression:`(${fn.toString()})(${JSON.stringify(arg)})`,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw new Error(result.exceptionDetails.text);return result.result.value;};
  const press=async(selector)=>{await evaluate(selector=>document.querySelector(selector).focus(),selector);await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13,text:'\r',unmodifiedText:'\r'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});await pause(100);};
  const state=()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,visible:[...document.querySelectorAll('[data-arm]')].filter(article=>!article.hidden).map(article=>article.dataset.arm),frames:[...document.querySelectorAll('iframe')].map(frame=>({width:frame.contentWindow.innerWidth,height:frame.contentWindow.innerHeight,heading:frame.contentDocument.querySelector('h1')?.innerText})),selected:[...document.querySelectorAll('button[aria-pressed="true"]')].map(button=>button.innerText)});
  const checks=[];const check=(name,passed,detail)=>checks.push({name,passed:Boolean(passed),detail});
  await send('Page.enable');await send('Page.bringToFront');await send('Emulation.setFocusEmulationEnabled',{enabled:true});
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:'http://127.0.0.1:4189/'});
  for(let count=0;count<80;count++){if(await evaluate(()=>document.readyState==='complete'&&document.querySelectorAll('iframe').length===2&&[...document.querySelectorAll('iframe')].every(frame=>frame.contentDocument?.querySelector('h1'))))break;await pause(100);}
  await pause(150);
  let current=await evaluate(state);check('Default comparison loads both original desktop pages',current.visible.length===2&&current.frames.every(frame=>frame.width===1440&&frame.height===900&&frame.heading),current);
  await press('[data-width="390"]');current=await evaluate(state);check('Phone selector applies equal 390x844 frames',current.frames.every(frame=>frame.width===390&&frame.height===844),current);
  await press('[data-mode="scopeway"]');current=await evaluate(state);check('Single-design selector shows only Scopeway',current.visible.length===1&&current.visible[0]==='scopeway',current);
  await press('[data-mode="both"]');await press('[data-width="1280"]');current=await evaluate(state);check('Both mode restores equal short-laptop frames',current.visible.length===2&&current.frames.every(frame=>frame.width===1280&&frame.height===720),current);
  await press('[data-width="1440"]');await evaluate(()=>scrollTo(0,0));
  let shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(evidence,'viewer-1440.png'),Buffer.from(shot.data,'base64'));
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await press('[data-width="390"]');await evaluate(()=>scrollTo(0,0));current=await evaluate(state);check('Comparison controls and frames fit a phone document',current.scrollWidth<=390&&current.visible.length===2,current);
  shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(evidence,'viewer-390.png'),Buffer.from(shot.data,'base64'));
  const links=await evaluate(()=>[...document.querySelectorAll('.pane-title a')].map(link=>link.href));
  const destinations=await Promise.all(links.map(async url=>({status:(await fetch(url)).status,path:new URL(url).pathname})));
  check('Original-page links return actual pages',destinations.length===2&&destinations.every(destination=>destination.status===200),destinations);
  const report={schemaVersion:1,observedAt:new Date().toISOString(),kind:'comparison-viewer-review',passed:checks.every(check=>check.passed),checks};fs.writeFileSync(path.join(evidence,'viewer-review.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
  await send('Browser.close').catch(()=>{});socket.close();if(!report.passed)process.exitCode=1;
} finally {
  if(socket)socket.close();
  if(child.exitCode===null)await new Promise(resolve=>{const timer=setTimeout(resolve,3000);child.once('exit',()=>{clearTimeout(timer);resolve();});});
  if(child.exitCode!==null&&path.dirname(directory)===path.join(root,'.work'))fs.rmSync(directory,{recursive:true,force:true});
}
