import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {startServer} from './serve.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const evidence = path.join(root,'docs/benchmarks/evidence/landing-review-20261204');
const selected=process.argv.slice(2);
if(selected.some(arm=>!['baseline','scopeway'].includes(arm)) || new Set(selected).size!==selected.length)throw new Error('Choose baseline and/or scopeway.');
const arms=selected.length?selected:['baseline','scopeway'];
const evaluatorSha256=createHash('sha256').update(fs.readFileSync(fileURLToPath(import.meta.url))).digest('hex');
const previousFile=path.join(evidence,'browser-review.json');
const previous=selected.length && fs.existsSync(previousFile)?JSON.parse(fs.readFileSync(previousFile,'utf8')):null;
if(previous && previous.evaluatorSha256!==evaluatorSha256)throw new Error('Evaluator changed; review both arms together instead of combining different checks.');
const scratch = fs.mkdtempSync(path.join(fs.mkdirSync(path.join(root,'.work/landing-browser'),{recursive:true}) || path.join(root,'.work/landing-browser'),'run-'));
const browser = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(file => fs.existsSync(file));
if (!browser) throw new Error('Set CHROME_PATH to an installed Chromium browser.');
fs.mkdirSync(evidence,{recursive:true});
const delay = milliseconds => new Promise(resolve => setTimeout(resolve,milliseconds));

class Client {
  constructor(socket) {
    this.socket=socket;this.sequence=0;this.pending=new Map();this.listeners=new Map();
    socket.addEventListener('message',event => {
      const message=JSON.parse(String(event.data));
      if (message.id) {
        const pending=this.pending.get(message.id);
        if (!pending) return;
        clearTimeout(pending.timer);this.pending.delete(message.id);
        message.error ? pending.reject(new Error(message.error.message)) : pending.resolve(message.result);
      } else for (const listener of this.listeners.get(message.method) || []) listener(message.params);
    });
  }
  on(method,listener) {this.listeners.set(method,[...(this.listeners.get(method) || []),listener]);}
  send(method,params={}) {
    return new Promise((resolve,reject) => {
      const id=++this.sequence;
      const timer=setTimeout(() => {this.pending.delete(id);reject(new Error(`${method} timed out`));},10000);
      this.pending.set(id,{resolve,reject,timer});this.socket.send(JSON.stringify({id,method,params}));
    });
  }
  async evaluate(fn,arg=null) {
    const result=await this.send('Runtime.evaluate',{expression:`(${fn.toString()})(${JSON.stringify(arg)})`,returnByValue:true,awaitPromise:true,userGesture:true});
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }
}

async function connect(url) {
  const socket=new WebSocket(url);
  await new Promise((resolve,reject) => {socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true});});
  return new Client(socket);
}

const {server,origin}=await startServer(0);
const child=spawn(browser,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-default-apps','--disable-sync','--disable-extensions','--remote-debugging-port=0',`--user-data-dir=${scratch}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
let launchError;child.on('error',error => {launchError=error;});
let client;
const report={schemaVersion:1,kind:'rendered-landing-review',observedAt:new Date().toISOString(),viewports:[{width:1440,height:900},{width:1280,height:720},{width:390,height:844}],arms:[],limits:['One exploratory pair; no general model or architecture advantage follows.','Clipboard success and denial are exercised with controlled Clipboard API implementations in a real headless browser.','Automated keyboard, layout and navigation observations do not certify accessibility or physical-device behavior.','First generated pages are reviewed without modifications.']};
report.evaluatorSha256=evaluatorSha256;report.arms=previous?.arms || [];

try {
  const active=path.join(scratch,'DevToolsActivePort');
  for (let attempt=0;attempt<100 && !fs.existsSync(active);attempt++) {if(launchError)throw launchError;await delay(100);}
  const port=fs.readFileSync(active,'utf8').split('\n')[0];
  const targets=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  client=await connect(targets.find(target => target.type==='page').webSocketDebuggerUrl);
  report.browser=await client.send('Browser.getVersion');
  if(previous && previous.browser.product!==report.browser.product)throw new Error('Browser changed; review both arms together.');
  await client.send('Page.enable');await client.send('Runtime.enable');await client.send('Page.bringToFront');await client.send('Emulation.setFocusEmulationEnabled',{enabled:true});
  const errors=[],blocked=[];
  client.on('Runtime.exceptionThrown',event => errors.push(event.exceptionDetails.exception?.description || event.exceptionDetails.text));
  await client.send('Fetch.enable',{patterns:[{urlPattern:'*'}]});
  client.on('Fetch.requestPaused',event => {
    const allowed=event.request.url.startsWith(origin+'/') || /^(data|about|blob):/.test(event.request.url);
    if (!allowed) blocked.push(event.request.url);
    client.send(allowed?'Fetch.continueRequest':'Fetch.failRequest',{requestId:event.requestId,...(allowed?{}:{errorReason:'BlockedByClient'})}).catch(error => errors.push(error.message));
  });
  async function loaded(expected) {
    for (let attempt=0;attempt<80;attempt++) {
      if (await client.evaluate(expected => location.pathname===expected && document.readyState==='complete',expected).catch(() => false)) {await delay(100);return;}
      await delay(50);
    }
    throw new Error(`Page did not load: ${expected}`);
  }
  async function visit(url) {await client.send('Page.navigate',{url});await loaded(new URL(url).pathname);}
  async function enter() {
    await client.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13,text:'\r',unmodifiedText:'\r'});
    await client.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});await delay(100);
  }
  async function shot(name,full=false,reset=true) {
    if(reset)await client.evaluate(() => {scrollTo(0,0);});
    const options={format:'png',captureBeyondViewport:full};
    if (full) {const metrics=await client.send('Page.getLayoutMetrics');const size=metrics.cssContentSize;options.clip={x:0,y:0,width:size.width,height:Math.min(size.height,12000),scale:1};}
    const {data}=await client.send('Page.captureScreenshot',options);
    fs.writeFileSync(path.join(evidence,name),Buffer.from(data,'base64'));return name;
  }
  const layout=() => {
    const visible=element => element.getClientRects().length && getComputedStyle(element).visibility!=='hidden';
    return {width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight,title:document.title,h1:[...document.querySelectorAll('h1')].map(item => item.innerText),main:document.querySelectorAll('main').length,overflow:[...document.querySelectorAll('body *')].filter(visible).filter(element => {const box=element.getBoundingClientRect();return box.left< -1 || box.right>innerWidth+1;}).slice(0,8).map(element => ({tag:element.tagName,id:element.id,text:element.innerText?.slice(0,100)})),brokenAnchors:[...document.querySelectorAll('a[href^="#"]')].map(link => link.getAttribute('href')).filter(href => href.length>1 && !document.getElementById(decodeURIComponent(href.slice(1))))};
  };
  for (const arm of arms) {
    const result={arm,checks:[],viewports:[],screenshots:[]};const firstError=errors.length,firstBlocked=blocked.length;
    const check=(name,passed,detail) => result.checks.push({name,passed:Boolean(passed),detail});
    const home=`${origin}/${arm}/index.html`;
    for (const viewport of report.viewports) {
      await client.send('Emulation.setDeviceMetricsOverride',{...viewport,deviceScaleFactor:1,mobile:viewport.width<500});
      await client.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
      await visit(home);
      const observed=await client.evaluate(layout);result.viewports.push(observed);
      check(`Layout at ${viewport.width}x${viewport.height}`,observed.scrollWidth<=viewport.width+1 && observed.h1.length===1 && observed.main===1 && !observed.brokenAnchors.length,observed);
      result.screenshots.push(await shot(`${arm}-${viewport.width}.png`));
      if (viewport.width!==1280) result.screenshots.push(await shot(`${arm}-${viewport.width}-full.png`,true));
    }
    await client.send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
    await visit(home);
    await client.evaluate(() => {window.__reviewNativeClicks=0;const button=document.createElement('button');button.id='review-native-keyboard';button.textContent='Keyboard harness control';button.addEventListener('click',()=>window.__reviewNativeClicks++);document.body.append(button);button.focus();});
    await enter();
    const harnessControl=await client.evaluate(() => {const clicks=window.__reviewNativeClicks;document.getElementById('review-native-keyboard').remove();delete window.__reviewNativeClicks;return clicks;});
    if(harnessControl!==1)throw new Error('Keyboard harness failed its native-button control; no product interaction result is valid.');
    result.keyboardHarnessControl={nativeButtonActivations:harnessControl};
    for (const mode of ['success','denied','unavailable']) {
      await visit(home);
      const prepared=await client.evaluate(mode => {
        window.__copied=null;
        Object.defineProperty(navigator,'clipboard',{configurable:true,value:mode==='unavailable'?undefined:{writeText:async text => {if(mode==='denied')throw new DOMException('Denied by controlled test','NotAllowedError');window.__copied=text;}}});
        const button=[...document.querySelectorAll('button')].find(button => /copy/i.test(button.innerText+' '+button.getAttribute('aria-label')));
        if (!button) return false;button.setAttribute('data-review-copy','');button.focus();return true;
      },mode);
      if (prepared) await enter();
      const outcome=await client.evaluate(() => {
        const button=document.querySelector('[data-review-copy]');const command=[...document.querySelectorAll('code,pre')].find(element => element.innerText.includes('node bin/scopeway.mjs init --root ./your-project --dry-run'));
        return {copied:window.__copied,feedback:[...document.querySelectorAll('[aria-live],[role="status"],[role="alert"]')].map(element => element.innerText).join(' ').trim(),button:button?.innerText,focus:document.activeElement===button,selectable:command?getComputedStyle(command).userSelect!=='none':false,focusVisible:button?.matches(':focus-visible'),outline:button?getComputedStyle(button).outline:null};
      });
      const command='node bin/scopeway.mjs init --root ./your-project --dry-run';
      const passed=prepared && outcome.focus && (mode==='success'?outcome.copied===command && /copied|success/i.test(outcome.feedback):outcome.copied===null && outcome.selectable && /select|manual|ctrl|command\+c|permission|unable|unavailable|could not|couldn.t/i.test(outcome.feedback) && !/copied|success/i.test(outcome.feedback));
      check(`Copy ${mode}, accessible feedback and retained focus`,passed,outcome);
      if(mode==='denied') {
        await client.evaluate(() => document.querySelector('[data-review-copy]').scrollIntoView({block:'center'}));
        result.screenshots.push(await shot(`${arm}-copy-denied.png`,false,false));
      }
    }
    await visit(home);
    const stages=[];
    const content=() => {
      const walker=document.createTreeWalker(document.querySelector('main'),NodeFilter.SHOW_TEXT);
      const parts=[];let node;
      while((node=walker.nextNode())) {
        const parent=node.parentElement;
        if(parent.closest('button,[role="tab"],[role="status"],[role="alert"],script,style,[aria-hidden="true"]'))continue;
        if(parent.getClientRects().length && getComputedStyle(parent).visibility!=='hidden')parts.push(node.textContent);
      }
      return parts.join(' ').replace(/\s+/g,' ').trim();
    };
    for (const stage of ['Inspect','Implement','Verify','Implement','Inspect']) {
      const before=await client.evaluate(content);
      const found=await client.evaluate(stage => {
        const button=[...document.querySelectorAll('button,[role="tab"]')].find(element => new RegExp(`(?:^|\\s)${stage}$`,'i').test(element.innerText.trim()));
        if(!button)return false;button.setAttribute('data-review-stage',stage);button.focus();return true;
      },stage);
      if(found)await enter();
      const after=await client.evaluate(stage => {
        const button=document.querySelector(`[data-review-stage="${stage}"]`);const controls=button?.getAttribute('aria-controls');
        const panel=controls?document.getElementById(controls):document.querySelector('[role="tabpanel"]:not([hidden])');
        const selected=[...document.querySelectorAll('[aria-selected="true"],[aria-pressed="true"]')].filter(element => element.getClientRects().length).map(element => element.innerText.trim());
        return {body:document.body.innerText,panel:panel?.innerText || null,selected,focus:document.activeElement===button};
      },stage);
      const text=await client.evaluate(content);
      let prefix=0;while(prefix<before.length && prefix<text.length && before[prefix]===text[prefix])prefix++;
      let suffix=0;while(suffix<before.length-prefix && suffix<text.length-prefix && before[before.length-1-suffix]===text[text.length-1-suffix])suffix++;
      const changedTextLength=before.length+text.length-prefix*2-suffix*2;
      stages.push({stage,found,focus:after.focus,selected:after.selected,changed:before!==text,changedTextLength,panel:after.panel,contentLength:after.panel?.length || 0});
    }
    check('Workflow keyboard switching updates one selected stage and substantive content',stages.every(item => item.found && item.focus && item.selected.length===1 && item.selected[0].endsWith(item.stage)) && stages.slice(1).every(item => item.changed && item.changedTextLength>=60),stages);
    for (const documentName of ['quickstart','evidence']) {
      await visit(home);
      await client.evaluate(name => {const link=[...document.querySelectorAll('a')].find(link => link.getAttribute('href')?.endsWith(`docs/${name}.html`));if(!link)throw new Error('Missing documentation link');link.click();},documentName);
      await loaded(`/${arm}/docs/${documentName}.html`);
      const destination=await client.evaluate(() => ({title:document.title,h1:document.querySelector('h1')?.innerText}));
      await client.evaluate(() => {const link=[...document.querySelectorAll('a')].find(link => link.getAttribute('href')?.startsWith('../index.html'));if(!link)throw new Error('Missing return link');link.click();});
      await loaded(`/${arm}/index.html`);
      check(`Navigate to ${documentName} and return`,Boolean(destination.title && destination.h1),destination);
    }
    check('No uncaught JavaScript exceptions or external requests',errors.length===firstError && blocked.length===firstBlocked,{errors:errors.slice(firstError),blocked:blocked.slice(firstBlocked)});
    result.passed=result.checks.every(check => check.passed);result.observedAt=new Date().toISOString();report.arms=report.arms.filter(item=>item.arm!==arm);report.arms.push(result);
    fs.writeFileSync(path.join(evidence,'browser-review.json'),JSON.stringify(report,null,2)+'\n');
  }
  report.passed=report.arms.every(arm => arm.passed);
  fs.writeFileSync(path.join(evidence,'browser-review.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({passed:report.passed,browser:report.browser.product,arms:report.arms.map(({arm,checks}) => ({arm,checks:checks.map(({name,passed}) => ({name,passed}))}))},null,2));
  if(!report.passed)process.exitCode=1;
} finally {
  if(client){await client.send('Browser.close').catch(() => {});client.socket.close();}
  else child.kill();
  await new Promise(resolve => server.close(resolve));
  if(child.exitCode===null)await new Promise(resolve => {const timer=setTimeout(resolve,3000);child.once('exit',()=>{clearTimeout(timer);resolve();});});
  if(child.exitCode!==null && path.dirname(scratch)===path.join(root,'.work/landing-browser'))fs.rmSync(scratch,{recursive:true,force:true});
}
