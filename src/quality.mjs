import fs from 'node:fs';
import path from 'node:path';
import {assert,digest,safePath} from './lib.mjs';
import {loadConfig} from './config.mjs';
import {readSource,sourcePolicy} from './discovery.mjs';

const own = (object,key) => Object.hasOwn(object,key);
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value) && [Object.prototype,null].includes(Object.getPrototypeOf(value));
const scalar = value => value === null || typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number' && Number.isFinite(value);
const kinds = ['integer','number','enum','string','boolean'];
const keyPattern = /^[a-z][a-z0-9-]{0,47}$/;
const hashPattern = /^[a-f0-9]{64}$/;
const limits = {specBytes:131072,evidenceBytes:1048576,inputs:50,behaviors:100,files:100,fileBytes:1048576,totalFileBytes:8388608,cases:1000};
const limitations = [
  'Cases follow the explicit contract, not an inferred implementation or a claim of exhaustive domain coverage.',
  'An evidence mapping is a cooperative declaration. Receipts and selectors do not prove that a particular assertion executed or that it correctly checks the declared behavior.',
  'A complete evidence-gap check is not code coverage, a quality certification, an authenticated receipt, or permission to omit independent review.',
  'Small changes to plain documentation do not require a contract spec or another task store.'
];

function fields(value,allowed,label) {
  assert(plain(value),`${label} must be a plain object`);
  assert(Object.keys(value).every(key=>allowed.includes(key)),`${label} has unsupported fields`);
}

function text(value,label,maximum=1000) {
  assert(typeof value === 'string' && value.trim() && value.length <= maximum && !/[\x00-\x1f\x7f]/.test(value),`Invalid ${label}`);
  return value;
}

function identifier(value,label) {
  assert(typeof value === 'string' && keyPattern.test(value),`Invalid ${label}`);
  return value;
}

function boundedJson(value,maximum,label) {
  let bytes;
  try { bytes=Buffer.byteLength(JSON.stringify(value)); } catch { throw new Error(`${label} must be bounded JSON`); }
  assert(bytes <= maximum,`${label} exceeds its byte budget`);
}

function canonical(value) {
  if(Array.isArray(value))return value.map(canonical);
  if(plain(value))return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
  return value;
}

function reference(root,relative,policy,label,{metadata=false}={}) {
  text(relative,label);
  assert(!relative.includes('\\') && path.posix.normalize(relative) === relative && !relative.startsWith('./'),`${label} must use an exact canonical relative path`);
  const file=safePath(root,relative,{allowMissing:false});
  assert(metadata || !policy.reason(relative),`${label} is protected, generated, historical or unsupported`);
  const bytes=readSource(root,relative,limits.fileBytes);
  return {path:relative,bytes,sha256:digest(bytes),file};
}

function accepted(input,value) {
  if(value === null)return input.nullable === true;
  if(input.kind === 'enum')return input.values.some(candidate=>Object.is(candidate,value));
  if(input.kind === 'integer' && !Number.isInteger(value))return false;
  if(input.kind === 'number' && !(typeof value === 'number' && Number.isFinite(value)))return false;
  if(['string','boolean'].includes(input.kind) && typeof value !== input.kind)return false;
  if(own(input,'minimum') && value < input.minimum || own(input,'maximum') && value > input.maximum)return false;
  return true;
}

function specification(root,spec,config) {
  fields(spec,['schemaVersion','entrypoint','sources','tests','inputs','behaviors'],'Quality spec');
  boundedJson(spec,limits.specBytes,'Quality spec');
  assert(spec.schemaVersion === 1,'Unsupported quality spec version');
  const policy=sourcePolicy(root,config), records=new Map();
  let totalBytes=0;
  for(const category of ['sources','tests']) {
    assert(Array.isArray(spec[category]) && spec[category].length > 0 && spec[category].length <= limits.files,`Quality ${category} must select 1..${limits.files} exact files`);
    for(const relative of spec[category]) {
      const key=process.platform === 'win32' && typeof relative === 'string' ? relative.toLowerCase() : relative;
      assert(!records.has(key),'Quality source/test files must be distinct');
      const file=reference(root,relative,policy,`Quality ${category} file`);
      totalBytes+=file.bytes.length;
      assert(totalBytes <= limits.totalFileBytes,'Quality files exceed their total byte budget');
      records.set(key,file);
    }
  }
  assert(typeof spec.entrypoint === 'string' && spec.sources.includes(spec.entrypoint),'Quality entrypoint must be an exact declared source file');
  assert(Array.isArray(spec.inputs) && spec.inputs.length <= limits.inputs,`Quality inputs must contain at most ${limits.inputs} entries`);
  const inputs=[],seen=new Set();
  for(const value of spec.inputs) {
    fields(value,['id','kind','required','nullable','minimum','maximum','values','default'],'Quality input');
    identifier(value.id,'input ID');
    assert(!seen.has(value.id),'Duplicate quality input ID'); seen.add(value.id);
    assert(kinds.includes(value.kind) && typeof value.required === 'boolean','Each quality input needs a kind and explicit required boolean');
    assert(!own(value,'nullable') || typeof value.nullable === 'boolean','nullable must be a boolean');
    const input={...value};
    const numeric=['integer','number'].includes(input.kind);
    for(const bound of ['minimum','maximum'])if(own(input,bound)) {
      assert(numeric && typeof input[bound] === 'number' && Number.isFinite(input[bound]),'Bounds apply only to finite numeric contracts');
      assert(input.kind !== 'integer' || Number.isInteger(input[bound]),'Integer contract bounds must be integers');
    }
    assert(!(own(input,'minimum') && own(input,'maximum')) || input.minimum <= input.maximum,'Minimum exceeds maximum');
    if(input.kind === 'enum') {
      assert(Array.isArray(input.values) && input.values.length > 0 && input.values.length <= 100 && input.values.every(item=>scalar(item) && item !== null),'Enum values must be 1..100 non-null finite JSON scalars; use nullable for null');
      assert(new Set(input.values.map(item=>JSON.stringify(item))).size === input.values.length,'Enum values must be distinct');
    } else assert(!own(input,'values'),'Only enum inputs declare values');
    if(own(input,'default')) {
      assert(!input.required,'A required input cannot also declare a default');
      assert(scalar(input.default) && accepted(input,input.default),'Declared default violates its kind, bounds, enum or nullability');
    }
    inputs.push(input);
  }
  const behaviors=spec.behaviors ?? [];
  assert(Array.isArray(behaviors) && behaviors.length <= limits.behaviors,'Too many declared behaviors');
  const behaviorIds=new Set();
  for(const behavior of behaviors) {
    fields(behavior,['id','outcome'],'Quality behavior'); identifier(behavior.id,'behavior ID'); text(behavior.outcome,'behavior outcome',2000);
    assert(!behaviorIds.has(behavior.id),'Duplicate behavior ID'); behaviorIds.add(behavior.id);
  }
  assert(inputs.length || behaviors.length,'Declare at least one input or behavior');
  return {spec:{schemaVersion:1,entrypoint:spec.entrypoint,sources:[...spec.sources].sort(),tests:[...spec.tests].sort(),inputs:inputs.sort((a,b)=>a.id.localeCompare(b.id)),behaviors:[...behaviors].sort((a,b)=>a.id.localeCompare(b.id))},records,policy};
}

export function qualityPlan(root,spec) {
  const config=loadConfig(root);
  const validated=specification(root,spec,config), contract=validated.spec;
  const cases=[],exclusions=[];
  const add=(input,kind,expected,condition,value) => {
    const entry={id:`input.${input.id}.${kind}`,inputId:input.id,kind,expected,condition,origin:'declared-input-contract'};
    if(value !== undefined)entry.value=value;
    cases.push(entry);
  };
  for(const input of contract.inputs) {
    add(input,'valid','accept',`A value satisfying the declared ${input.kind} domain, bounds and nullability.`);
    add(input,'missing',input.required?'reject':'accept',input.required?'Omit the required input.':'Omit this explicitly optional input; do not invent an undeclared default.');
    if(own(input,'default'))add(input,'default','documented-outcome','Omission applies exactly the declared default.',input.default);
    else exclusions.push({inputId:input.id,kind:'default',reason:'No default is declared; no fallback value or outcome is inferred.'});
    add(input,'null',input.nullable?'accept':'reject','Pass explicit null, independently of missing input.',null);
    const domainTypes=input.kind === 'enum' ? new Set(input.values.map(value=>typeof value)) : new Set([input.kind === 'integer'?'number':input.kind]);
    for(const type of ['number','string','boolean','array','object'])if(!domainTypes.has(type))add(input,`type-${type}`,'reject',`Supply ${type} instead of a member of the declared domain; do not coerce it.`);
    if(['integer','number'].includes(input.kind)) {
      for(const [kind,name] of [['nonfinite-nan','NaN'],['nonfinite-positive-infinity','positive Infinity'],['nonfinite-negative-infinity','negative Infinity']])add(input,kind,'reject',`Supply ${name}; numeric JSON contracts are finite.`,{special:name});
      if(input.kind === 'integer')add(input,'fractional','reject','A finite non-integer number, separately from integer bounds.');
      else if(!own(input,'minimum') || !own(input,'maximum') || input.minimum < input.maximum)add(input,'fractional','accept','A finite fractional number within the explicitly declared bounds.');
      else exclusions.push({inputId:input.id,kind:'fractional',reason:'The single-value numeric interval has no distinct fractional boundary case.'});
      for(const [bound,direction] of [['minimum','below'],['maximum','above']]) {
        if(own(input,bound)) {
          add(input,bound,'accept',`The inclusive declared ${bound}.`,input[bound]);
          add(input,`${direction}-${bound}`,'reject',`A finite ${input.kind} ${direction} the declared ${bound}; choose a representable value.`);
        } else exclusions.push({inputId:input.id,kind:bound,reason:`No ${bound} is declared; no limit or neighboring value is inferred.`});
      }
    } else exclusions.push({inputId:input.id,kind:'numeric-boundaries',reason:'Numeric bounds, fractions and nonfinite values are not this input kind; wrong-type cases cover incompatible numeric input.'});
    if(input.kind === 'enum') {
      for(const value of input.values)add(input,`enum-value-${digest(JSON.stringify(value)).slice(0,12)}`,'accept','Each explicitly permitted enum member.',value);
      if(input.values.every(value=>typeof value === 'boolean') && input.values.length === 2)exclusions.push({inputId:input.id,kind:'enum-invalid',reason:'Both boolean members are allowed; wrong-type and null cases cover every non-member.'});
      else add(input,'enum-invalid','reject','A same-kind scalar outside the explicitly declared enum members.');
    }
  }
  for(const behavior of contract.behaviors)cases.push({id:`behavior.${behavior.id}`,kind:'behavior',expected:'documented-outcome',condition:behavior.outcome,origin:'declared-behavior'});
  if(!contract.behaviors.length)exclusions.push({kind:'composition',reason:'No combined behavior was declared; interactions are not invented from separate input types.'});
  assert(cases.length <= limits.cases,'Quality case budget exceeded; split this contract at an actual entrypoint boundary');
  const inputIdentity=Object.fromEntries([...validated.records.values()].map(file=>[file.path,file.sha256]).sort(([a],[b])=>a.localeCompare(b)));
  const planSha256=digest(JSON.stringify(canonical(contract)));
  return {schemaVersion:1,kind:'quality-plan',planSha256,entrypoint:contract.entrypoint,sources:contract.sources,tests:contract.tests,inputIdentity,cases,exclusions,limits,limitations};
}

function receiptEvidence(root,relative,plan,config,policy,current) {
  text(relative,'receipt reference');
  const match=/^\.work\/scopeway\/runs\/(run-[0-9]{10,16}-[a-f0-9]{8})\/receipt\.json$/.exec(relative);
  assert(match,'Evidence must cite an exact registered-run receipt');
  const receipt=JSON.parse(reference(root,relative,policy,'Receipt',{metadata:true}).bytes.toString('utf8'));
  assert(plain(receipt) && receipt.schemaVersion === 1 && receipt.id === match[1],'Malformed or mismatched run receipt');
  const command=config.commands[receipt.commandId];
  assert(command && plain(receipt.command),'Receipt command is not currently registered');
  const expected={executable:command.executable,args:command.args,cwd:command.cwd};
  assert(JSON.stringify(canonical(receipt.command)) === JSON.stringify(canonical(expected)) && receipt.executable === command.executable && JSON.stringify(receipt.args) === JSON.stringify(command.args),'Receipt command or cwd differs from the current registry');
  const directory=safePath(root,command.cwd,{allowRoot:true,allowMissing:false});
  assert(fs.statSync(directory).isDirectory() && (command.cwd === '.' || !policy.reason(command.cwd,true)),'Registered cwd is not an allowed project directory');
  assert(receipt.exitCode === 0 && receipt.signal === null && receipt.timedOut === false && !receipt.error,'Receipt did not complete successfully');
  assert(receipt.processTreeTermination === null || plain(receipt.processTreeTermination) && receipt.processTreeTermination.confirmed === true,'Receipt process cleanup is unconfirmed');
  assert(typeof receipt.observedAt === 'string' && Number.isFinite(Date.parse(receipt.observedAt)) && Date.parse(receipt.observedAt) <= Date.now()+300000,'Receipt has an invalid observation time');
  assert(plain(receipt.inputIdentity) && receipt.inputIdentity.changed === false && plain(receipt.inputIdentity.before) && plain(receipt.inputIdentity.after),'Receipt has no stable before/after input identity');
  assert(Array.isArray(command.inputs) && command.inputs.length <= 1000 && new Set(command.inputs).size === command.inputs.length,'Registered command needs a bounded explicit input set');
  const required=[...plan.sources,...plan.tests,'.scopeway/config.json'];
  assert(required.every(file=>command.inputs.includes(file)),'Registered command inputs omit relevant source, tests or config');
  assert(Object.keys(receipt.inputIdentity.before).length === command.inputs.length && Object.keys(receipt.inputIdentity.after).length === command.inputs.length,'Receipt input set differs from the registered command');
  for(const file of command.inputs) {
    const observed=receipt.inputIdentity.before[file];
    assert(typeof observed === 'string' && hashPattern.test(observed) && observed === receipt.inputIdentity.after[file],'Receipt inputs changed or contain invalid hashes');
    let sha=current.get(file);
    if(!sha) {
      sha=reference(root,file,policy,'Registered evidence input',{metadata:file === '.scopeway/config.json'}).sha256;
      current.set(file,sha);
    }
    assert(observed === sha,'Receipt is stale for a current source, test, config or registered input');
  }
  return {id:receipt.id,commandId:receipt.commandId,observedAt:receipt.observedAt};
}

export function checkQuality(root,spec,evidence) {
  const plan=qualityPlan(root,spec),config=loadConfig(root),policy=sourcePolicy(root,config);
  evidence ??= {schemaVersion:1,planSha256:plan.planSha256,cases:[]};
  fields(evidence,['schemaVersion','planSha256','cases'],'Quality evidence');
  boundedJson(evidence,limits.evidenceBytes,'Quality evidence');
  assert(evidence.schemaVersion === 1 && typeof evidence.planSha256 === 'string' && hashPattern.test(evidence.planSha256),'Invalid quality evidence version or plan identity');
  assert(Array.isArray(evidence.cases) && evidence.cases.length <= limits.cases,'Quality evidence cases exceed their budget');
  const mappings=new Map(),selectors=new Set(),known=new Set(plan.cases.map(value=>value.id));
  for(const entry of evidence.cases) {
    fields(entry,['id','status','receipt','test','outcome'],'Quality case evidence');
    assert(known.has(entry.id) && !mappings.has(entry.id),'Unknown or duplicate quality case evidence');
    assert(['passed','failed','not-run'].includes(entry.status),'Invalid quality evidence status');
    if(entry.test !== undefined) {
      fields(entry.test,['file','selector'],'Exact test reference');
      text(entry.test.file,'test file'); text(entry.test.selector,'test selector',300);
      const key=entry.test.file+'#'+entry.test.selector;
      assert(!selectors.has(key),'Duplicate exact test selector in quality evidence'); selectors.add(key);
    }
    if(entry.outcome !== undefined)text(entry.outcome,'observed case outcome',2000);
    mappings.set(entry.id,entry);
  }
  const receipts=new Map(),current=new Map(Object.entries(plan.inputIdentity));
  const cases=plan.cases.map(planned=>{
    const mapping=mappings.get(planned.id),reasons=[];
    let receipt=null;
    if(evidence.planSha256 !== plan.planSha256)reasons.push('Evidence belongs to a different declared contract.');
    if(!mapping)reasons.push('No explicitly cited test and run evidence.');
    else {
      if(mapping.status !== 'passed')reasons.push(`Declared case status is ${mapping.status}.`);
      if(!mapping.outcome)reasons.push('No observed outcome was supplied.');
      if(!mapping.test || !plan.tests.includes(mapping.test.file))reasons.push('No exact reference to a declared test file.');
      else {
        const source=reference(root,mapping.test.file,policy,'Cited test').bytes.toString('utf8');
        if(source.split(mapping.test.selector).length !== 2)reasons.push('Test selector is absent or ambiguous in the current file.');
      }
      if(!mapping.receipt)reasons.push('No registered execution receipt was cited.');
      else {
        if(!receipts.has(mapping.receipt)) {
          try { receipts.set(mapping.receipt,{value:receiptEvidence(root,mapping.receipt,plan,config,policy,current)}); }
          catch(error) { receipts.set(mapping.receipt,{error:error.message}); }
        }
        const checked=receipts.get(mapping.receipt);
        if(checked.error)reasons.push(checked.error); else receipt=checked.value;
      }
    }
    return {id:planned.id,status:reasons.length?'gap':'evidenced',reasons,...(mapping?.test?{test:mapping.test}:{}),...(receipt?{receipt}:{})};
  });
  const gaps=cases.filter(value=>value.status === 'gap');
  return {schemaVersion:1,kind:'quality-evidence-check',planSha256:plan.planSha256,passed:gaps.length === 0,summary:{planned:cases.length,evidenced:cases.length-gaps.length,gaps:gaps.length},cases,gaps,limitations};
}
