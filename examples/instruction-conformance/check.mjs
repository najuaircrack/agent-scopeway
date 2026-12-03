import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {capacityState} from './app.mjs';
import {root,start} from './serve.mjs';

const data=JSON.parse(fs.readFileSync(path.join(root,'data.json'),'utf8'));
const profile=JSON.parse(fs.readFileSync(path.join(root,'design-system.json'),'utf8'));
const output=process.env.SCOPEWAY_WORK_DIR || path.join(root,'.work/browser-review');
fs.mkdirSync(output,{recursive:true});
const scratch=fs.mkdtempSync(path.join(output,'profile-'));
const browser=process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/google-chrome','/usr/bin/chromium','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(file=>fs.existsSync(file));
assert(browser,'Set CHROME_PATH to an installed Chromium browser; unavailable rendering must not pass.');
const report={schemaVersion:1,kind:'instruction-conformance-browser',observedAt:new Date().toISOString(),checks:[],negativeControls:[],screenshots:[],limitations:['Local fixture and headless Chromium observations, not production or full accessibility certification.','Fallback is exercised by removing only corner-shape enhancement rules from the temporary browser CSSOM.','Faults are introduced only in temporary browser state, never in the source working tree.']};
const record=(id,passed,expected,observed)=>report.checks.push({id,passed:Boolean(passed),expected,observed});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));

assert.equal(capacityState({capacity:37,occupied:23}).fraction,23/37);
assert.equal(capacityState({capacity:12,occupied:0}).fraction,0);
assert.equal(capacityState({capacity:18,occupied:null}).fraction,null);
assert.equal(capacityState({capacity:0,occupied:0}).fraction,null);
for(const value of [{capacity:0,occupied:1},{capacity:37,occupied:38},{capacity:37,occupied:-1},{capacity:37,occupied:'23'},{capacity:-1,occupied:0},{capacity:37.5,occupied:23}])assert.throws(()=>capacityState(value));
record('Data.public-boundary',true,'Fractions, known zero, missing occupancy, unavailable capacity and invalid inputs retain their declared meanings.','All ten named source-boundary cases passed.');

const {server,origin,reused}=await start(undefined,{reuse:true});
const child=spawn(browser,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--remote-debugging-port=0',`--user-data-dir=${scratch}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
let socket,launchError;child.on('error',error=>{launchError=error;});
try {
  for(let attempt=0;attempt<100&&!fs.existsSync(path.join(scratch,'DevToolsActivePort'));attempt++){if(launchError)throw launchError;await delay(100);}
  const port=fs.readFileSync(path.join(scratch,'DevToolsActivePort'),'utf8').split('\n')[0];
  const targets=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();socket=new WebSocket(targets.find(target=>target.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
  let sequence=0;const pending=new Map(),errors=[],external=[];
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++sequence,timer=setTimeout(()=>{pending.delete(id);reject(new Error(method+' timed out'));},10000);pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));});
  socket.addEventListener('message',event=>{
    const message=JSON.parse(String(event.data)),entry=pending.get(message.id);
    if(entry){clearTimeout(entry.timer);pending.delete(message.id);message.error?entry.reject(new Error(message.error.message)):entry.resolve(message.result);}
    if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails.exception?.description||message.params.exceptionDetails.text);
    if(message.method==='Fetch.requestPaused'){const request=message.params,allowed=request.request.url.startsWith(origin+'/')||request.request.url.startsWith('data:');if(!allowed)external.push(request.request.url);send(allowed?'Fetch.continueRequest':'Fetch.failRequest',{requestId:request.requestId,...(allowed?{}:{errorReason:'BlockedByClient'})}).catch(error=>errors.push(error.message));}
  });
  const evaluate=async(fn,arg=null)=>{const value=await send('Runtime.evaluate',{expression:`(${fn.toString()})(${JSON.stringify(arg)})`,returnByValue:true,awaitPromise:true,userGesture:true});if(value.exceptionDetails)throw new Error(value.exceptionDetails.exception?.description||value.exceptionDetails.text);return value.result.value;};
  const open=async()=>{const navigation=await send('Page.navigate',{url:origin+'/site/index.html'});if(navigation.errorText)throw new Error('Normal preview entry point failed: '+navigation.errorText);for(let attempt=0;attempt<80;attempt++){if(await evaluate(()=>document.readyState==='complete'&&document.querySelector('#room')?.options.length===4).catch(()=>false)){await delay(80);return;}await delay(50);}throw new Error('Fixture did not finish rendering');};
  const choose=async id=>{await evaluate(id=>{const select=document.querySelector('#room');select.value=id;select.dispatchEvent(new Event('change',{bubbles:true}));},id);};
  const enter=async()=>{await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13,text:'\r',unmodifiedText:'\r'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});await delay(50);};
  const inspect=({room,profile,unit,enhanced=true})=>{
    const text=selector=>document.querySelector(selector)?.textContent.trim();
    const radius=selector=>parseFloat(getComputedStyle(document.querySelector(selector)).borderTopLeftRadius);
    const shape=selector=>getComputedStyle(document.querySelector(selector)).getPropertyValue('corner-shape');
    const expectedFraction=room.capacity>0&&room.occupied!==null?room.occupied/room.capacity:null;
    const expected={capacity:String(room.capacity),occupied:room.occupied===null?'Unknown':String(room.occupied),available:room.capacity===0?'0':room.occupied===null?'Unknown':String(room.capacity-room.occupied),fraction:room.capacity===0?'Not available':room.occupied===null?'Unknown':`${Math.round(expectedFraction*100)}%`};
    const observed={capacity:text('#capacity'),occupied:text('#occupied'),available:text('#available'),fraction:text('#fraction'),title:text('#room-title'),unit:text('.unit-label'),ringVisible:getComputedStyle(document.querySelector('#used-ring')).display!=='none',dash:document.querySelector('#used-ring').getAttribute('stroke-dasharray'),accessible:document.querySelector('#capacity-graphic').getAttribute('aria-label'),radii:{action:radius('#details-toggle'),surface:radius('.room-card'),compact:radius('#room'),outer:radius('.nested-surface'),inner:radius('.nested-inside')},shapes:['#details-toggle','.room-card','#room','.nested-inside'].map(shape),supportsContinuous:CSS.supports('corner-shape','squircle'),scrollWidth:document.documentElement.scrollWidth,width:innerWidth,primaryVisible:document.querySelector('#room').getBoundingClientRect().bottom<=innerHeight};
    observed.heading=text('h1');
    const counts=observed.heading==='Find a room with seats.'&&Object.entries(expected).every(([key,value])=>observed[key]===value)&&observed.title===room.name&&observed.unit.toLowerCase().includes(unit);
    const proportion=expectedFraction===null?!observed.ringVisible:observed.ringVisible&&Math.abs(parseFloat(observed.dash)-expectedFraction*100)<0.001&&observed.accessible.includes(`${room.occupied} of ${room.capacity}`);
    observed.defaultShape=getComputedStyle(document.documentElement).getPropertyValue('corner-shape');
    const geometry=observed.radii.action===profile.radii.action&&observed.radii.surface===profile.radii.surface&&observed.radii.compact===profile.radii.compact&&observed.radii.outer===profile.inset.outer&&observed.radii.inner===profile.inset.inner&&(!enhanced||!observed.supportsContinuous||observed.shapes.every(value=>/squircle|superellipse\(2\)/.test(value)));
    return {passed:counts&&proportion&&geometry&&observed.scrollWidth<=observed.width+1&&observed.primaryVisible,counts,proportion,geometry,expected,observed};
  };
  await send('Page.enable');await send('Runtime.enable');await send('Page.bringToFront');await send('Emulation.setFocusEmulationEnabled',{enabled:true});await send('Fetch.enable',{patterns:[{urlPattern:'*'}]});report.browser=(await send('Browser.getVersion')).product;
  for(const theme of ['light','dark'])for(const viewport of [{width:1440,height:900},{width:1280,height:720},{width:390,height:844}]){
    await send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1,mobile:viewport.width<500});await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:theme},{name:'prefers-reduced-motion',value:'reduce'}]});await open();
    const result=await evaluate(inspect,{room:data.rooms[0],profile,unit:data.unit});record(`Geometry.Journey.${theme}.${viewport.width}`,result.passed,{...profile.radii,inner:profile.inset.inner,viewport},result);
    const screenshot=`${theme}-${viewport.width}.png`,image=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(output,screenshot),Buffer.from(image.data,'base64'));report.screenshots.push(screenshot);
  }
  record('Journey.normal-entrypoint',true,'The documented default preview origin opens in the real browser.',{origin,reusedRecognizedPreview:reused});
  for(const room of data.rooms){await choose(room.id);const result=await evaluate(inspect,{room,profile,unit:data.unit});record('Data.'+room.id,result.passed,result.expected,result.observed);}
  await open();await evaluate(()=>document.querySelector('#details-toggle').focus());await enter();let control=await evaluate(()=>({expanded:document.querySelector('#details-toggle').getAttribute('aria-expanded'),hidden:document.querySelector('#room-details').hidden,focus:document.activeElement.id,outline:getComputedStyle(document.activeElement).outlineWidth}));record('Journey.keyboard-open',control.expanded==='true'&&!control.hidden&&control.focus==='details-toggle'&&parseFloat(control.outline)>0,'Native keyboard action opens details, keeps focus and shows a focus ring.',control);await enter();control=await evaluate(()=>({expanded:document.querySelector('#details-toggle').getAttribute('aria-expanded'),hidden:document.querySelector('#room-details').hidden,focus:document.activeElement.id}));record('Journey.keyboard-return',control.expanded==='false'&&control.hidden&&control.focus==='details-toggle','Second activation closes details without losing context.',control);
  const faults=[['omitted-radius',()=>{document.querySelector('.room-card').style.borderRadius='0px';}],['wrong-nested-radius',()=>{document.querySelector('.nested-inside').style.borderRadius='12px';}],['wrong-percentage',()=>{document.querySelector('#used-ring').setAttribute('stroke-dasharray','23 77');}],['wrong-unit',()=>{document.querySelector('.unit-label').textContent='Measured in dollars';}],['unknown-as-zero',()=>{document.querySelector('#fraction').textContent='0%';document.querySelector('#occupied').textContent='0';document.querySelector('#used-ring').style.display='';}]];
  for(const [id,mutate] of faults){await open();const room=id==='unknown-as-zero'?data.rooms[2]:data.rooms[0];await choose(room.id);await evaluate(mutate);const result=await evaluate(inspect,{room,profile,unit:data.unit});report.negativeControls.push({id,detected:!result.passed,observed:result});}
  await open();await evaluate(()=>{for(const sheet of document.styleSheets)for(let index=sheet.cssRules.length-1;index>=0;index--){const rule=sheet.cssRules[index];if(rule.type===CSSRule.SUPPORTS_RULE&&rule.conditionText.includes('corner-shape'))sheet.deleteRule(index);}});const fallback=await evaluate(inspect,{room:data.rooms[0],profile,unit:data.unit,enhanced:false});record('Geometry.rounded-fallback',fallback.passed&&fallback.observed.shapes.every(value=>value===fallback.observed.defaultShape),'Removing enhancement rules preserves role radii and uses the browser’s native default corner shape.',fallback);
  record('Journey.runtime',errors.length===0&&external.length===0,'No uncaught exceptions or external page requests.',{errors,external});
  report.passed=report.checks.every(check=>check.passed)&&report.negativeControls.every(control=>control.detected);fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:report.passed,browser:report.browser,checks:report.checks.map(({id,passed})=>({id,passed})),negativeControls:report.negativeControls.map(({id,detected})=>({id,detected})),report:'report.json'},null,2));
  await send('Browser.close').catch(()=>{});socket.close();if(!report.passed)process.exitCode=1;
}finally{
  if(socket)socket.close();else child.kill();if(server)await new Promise(resolve=>server.close(resolve));
  if(child.exitCode===null)await new Promise(resolve=>{const timer=setTimeout(resolve,3000);child.once('exit',()=>{clearTimeout(timer);resolve();});});
  if(child.exitCode!==null&&path.dirname(scratch)===output)fs.rmSync(scratch,{recursive:true,force:true});
}
