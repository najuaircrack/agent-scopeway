import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execute} from '../src/commands.mjs';
import {runQualitySuite} from './quality/runner.mjs';
import {assert,digest,ensure,id,packageRoot,readJson,safePath,snapshot,writeAtomic} from '../src/lib.mjs';

const arms = ['baseline','treatment'];
const fixtureFiles = ['README.md','package.json','src/jobs.mjs','test/jobs.test.mjs'];
const timeoutMs = 5000;
const referenceSource = `export function listJobs(jobs, options = {}) {
  const {query = '', status = 'all', page = 1, pageSize = 10, sort = 'newest'} = options;
  if (!(Number.isInteger(page) && page >= 1)) throw new RangeError('Invalid page');
  if (!(Number.isInteger(pageSize) && pageSize >= 1 && pageSize <= 50)) throw new RangeError('Invalid page size');
  if (!['all', 'pending', 'running', 'done'].includes(status)) throw new RangeError('Invalid status');
  if (!['newest', 'oldest'].includes(sort)) throw new RangeError('Invalid sort');
  const term = query.trim().toLowerCase();
  const keep = row => (status === 'all' || row.status === status) &&
    (!term || [row.id, row.title].some(value => value.toLowerCase().includes(term)));
  const selected = jobs.filter(keep);
  const compare = (left, right) => {
    const delta = Date.parse(right.createdAt) - Date.parse(left.createdAt);
    if (delta) return sort === 'newest' ? delta : -delta;
    const collation = left.id.localeCompare(right.id);
    return collation || (left.id === right.id ? 0 : left.id < right.id ? -1 : 1);
  };
  selected.sort(compare);
  const total = selected.length;
  const offset = (page - 1) * pageSize;
  return {items: selected.slice(offset, offset + pageSize), total, page, pageSize, totalPages: Math.ceil(total / pageSize)};
}
`;

const probePrelude = `import assert from 'node:assert/strict';
import {listJobs} from './src/jobs.mjs';
const row = (id, title, status, createdAt = '2026-01-01T00:00:00Z') => ({id, title, status, createdAt});
const jobs = [
  row('new', 'Build', 'done', '2026-01-05T00:00:00Z'),
  row('target', 'Backup', 'running', '2026-01-04T00:00:00Z'),
  row('other', 'Backup', 'done', '2026-01-03T00:00:00Z'),
  row('old', 'Backup', 'running', '2026-01-02T00:00:00Z')
];
try {
`;

function probeSource(assertions) {
  return probePrelude + assertions + `
  console.log(JSON.stringify({passed:true}));
} catch (error) {
  console.log(JSON.stringify({passed:false,kind:error.code === 'ERR_ASSERTION' ? 'contract-assertion' : 'unexpected-error',name:error.name,message:error.message}));
  process.exitCode = error.code === 'ERR_ASSERTION' ? 1 : 2;
}
`;
}

function replaceOnce(source, before, after) {
  assert(source.split(before).length === 2, 'A curated mutation must replace exactly one known reference expression');
  return source.replace(before, after);
}

function variants(originalSource) {
  const result = [{
    id:'original-defect',label:'Original filtering after pagination defect',
    requirement:'Apply query and status together before pagination, with filtered totals.',
    source:originalSource,
    probe:"assert.deepEqual(listJobs(jobs,{query:'backup',status:'running',pageSize:1}).items.map(item=>item.id),['target']);"
  }];
  const add = (id,label,requirement,before,after,probe) => result.push({id,label,requirement,source:replaceOnce(referenceSource,before,after),probe});
  add('unfiltered-total','Counts all input records','Total counts matching records before pagination.',
    'const total = selected.length;','const total = jobs.length;',
    "assert.equal(listJobs(jobs,{query:'backup',status:'running',pageSize:1}).total,2);");
  add('page-only-total','Counts only the returned page','Total counts every matching record across pages.',
    'const total = selected.length;','const total = selected.slice((page - 1) * pageSize, page * pageSize).length;',
    "assert.equal(listJobs(jobs,{query:'backup',status:'running',pageSize:1}).total,2);");
  add('cross-field-query','Matches across ID and title boundary','A literal query matches within title or ID.',
    '[row.id, row.title].some(value => value.toLowerCase().includes(term))',"(row.id + ' ' + row.title).toLowerCase().includes(term)",
    "assert.deepEqual(listJobs([row('alpha','beta','done')],{query:'ha be'}).items,[]);");
  add('case-sensitive-query','Does not normalize query case','Matching is case insensitive.',
    'const term = query.trim().toLowerCase();','const term = query.trim();',
    "assert.equal(listJobs(jobs,{query:'BaCkUp'}).total,3);");
  add('untrimmed-query','Does not trim the query','Trim the query before matching.',
    'const term = query.trim().toLowerCase();','const term = query.toLowerCase();',
    "assert.equal(listJobs(jobs,{query:'  backup  '}).total,3);");
  add('regex-query','Treats literal query as a regular expression','The query is a literal substring.',
    'value.toLowerCase().includes(term)','new RegExp(term).test(value.toLowerCase())',
    "assert.deepEqual(listJobs([row('x','qX','done'),row('y','q.','done')],{query:'q.'}).items.map(item=>item.id),['y']);");
  add('status-only-ignored','Ignores status unless query is present','Status filtering applies independently and with query.',
    "(status === 'all' || row.status === status)","(status === 'all' || !term || row.status === status)",
    "assert.deepEqual(listJobs(jobs,{status:'running'}).items.map(item=>item.id),['target','old']);");
  add('query-only-ignored','Ignores query without a status filter','Query filtering also applies with default all statuses.',
    '(!term || [row.id, row.title]',"(status === 'all' || !term || [row.id, row.title]",
    "assert.deepEqual(listJobs(jobs,{query:'backup'}).items.map(item=>item.id),['target','other','old']);");
  add('oldest-ignored','Always sorts newest first','Oldest orders timestamps ascending.',
    "if (delta) return sort === 'newest' ? delta : -delta;",'if (delta) return delta;',
    "assert.deepEqual(listJobs(jobs,{sort:'oldest'}).items.map(item=>item.id),['old','other','target','new']);");
  add('timestamp-string-order','Sorts timestamp strings rather than instants','Timestamp sorting handles valid ISO offsets.',
    'const delta = Date.parse(right.createdAt) - Date.parse(left.createdAt);','const delta = right.createdAt.localeCompare(left.createdAt);',
    "assert.deepEqual(listJobs([row('a','A','done','2026-01-01T00:00:00Z'),row('b','B','done','2026-01-01T05:30:00+05:30')]).items.map(item=>item.id),['a','b']);");
  add('descending-id-ties','Reverses ID ordering on timestamp ties','Equal timestamps use ID ascending.',
    'const collation = left.id.localeCompare(right.id);','const collation = right.id.localeCompare(left.id);',
    "assert.deepEqual(listJobs([row('b','B','done'),row('a','A','done')]).items.map(item=>item.id),['a','b']);");
  add('unicode-tie-unstable','Leaves distinct equally collating IDs in input order','Unique IDs break timestamp ties deterministically.',
    'return collation || (left.id === right.id ? 0 : left.id < right.id ? -1 : 1);','return collation;',
    "const a=row('\\u00e9','A','done'),b=row('e\\u0301','B','done');assert.deepEqual(listJobs([a,b]).items.map(item=>item.id),listJobs([b,a]).items.map(item=>item.id));".replaceAll('\\\\u','\\u'));
  add('mutates-input-array','Sorts the caller input array as a side effect','Do not mutate the input array.',
    'selected.sort(compare);','jobs.sort(compare);\n  selected.sort(compare);',
    'const input=[jobs[3],jobs[0],jobs[1]],before=structuredClone(input);listJobs(input);assert.deepEqual(input,before);');
  add('empty-page-count-one','Reports one page for empty results','Empty results have zero total pages.',
    'totalPages: Math.ceil(total / pageSize)','totalPages: Math.max(1, Math.ceil(total / pageSize))',
    'assert.equal(listJobs([]).totalPages,0);');
  add('distant-page-clamped','Clamps a distant page to existing items','A page past the end returns no items and correct totals.',
    'const offset = (page - 1) * pageSize;','const offset = Math.min((page - 1) * pageSize, Math.max(0, total - pageSize));',
    "assert.deepEqual(listJobs(jobs,{status:'running',page:99,pageSize:1}),{items:[],total:2,page:99,pageSize:1,totalPages:2});");
  add('maximum-page-size-rejected','Rejects valid page size fifty','Page size fifty is allowed.',
    'pageSize <= 50','pageSize < 50',
    'assert.doesNotThrow(()=>listJobs([],{pageSize:50}));');
  add('null-status-accepted','Accepts null status','Unknown status throws RangeError, including null.',
    "['all', 'pending', 'running', 'done'].includes(status)","['all', 'pending', 'running', 'done', null].includes(status)",
    'assert.throws(()=>listJobs([],{status:null}),RangeError);');
  add('null-sort-accepted','Accepts null sort','Unknown sort throws RangeError, including null.',
    "['newest', 'oldest'].includes(sort)","['newest', 'oldest', null].includes(sort)",
    'assert.throws(()=>listJobs([],{sort:null}),RangeError);');
  add('nan-page-accepted','Accepts NaN page','Page must be an integer at least one.',
    'Number.isInteger(page) && page >= 1','Number.isNaN(page) || Number.isInteger(page) && page >= 1',
    'assert.throws(()=>listJobs([],{page:NaN}),RangeError);');
  add('nan-page-size-accepted','Accepts NaN page size','Page size must be an integer from one to fifty.',
    'Number.isInteger(pageSize) && pageSize >= 1 && pageSize <= 50','Number.isNaN(pageSize) || Number.isInteger(pageSize) && pageSize >= 1 && pageSize <= 50',
    'assert.throws(()=>listJobs([],{pageSize:NaN}),RangeError);');
  add('string-page-accepted','Coerces a string page','Page must itself be an integer.',
    'Number.isInteger(page)','Number.isInteger(Number(page))',
    "assert.throws(()=>listJobs([],{page:'1'}),RangeError);");
  add('string-page-size-accepted','Coerces a string page size','Page size must itself be an integer.',
    'Number.isInteger(pageSize)','Number.isInteger(Number(pageSize))',
    "assert.throws(()=>listJobs([],{pageSize:'10'}),RangeError);");
  add('negative-page-accepted','Allows negative integer pages','Page must be at least one.',
    'page >= 1','page !== 0',
    'assert.throws(()=>listJobs([],{page:-1}),RangeError);');
  add('negative-page-size-accepted','Allows negative integer page sizes','Page size must be at least one.',
    'pageSize >= 1','pageSize !== 0',
    'assert.throws(()=>listJobs([],{pageSize:-1}),RangeError);');
  return result;
}

function copyFixture(root, target) {
  ensure(target);
  for(const file of fixtureFiles) {
    const destination = safePath(target,file);
    ensure(path.dirname(destination));
    fs.copyFileSync(safePath(root,file,{allowMissing:false}),destination);
  }
}

function normalizedIdentity(root) {
  return Object.fromEntries(fixtureFiles.map(relative=>[relative,digest(fs.readFileSync(safePath(root,relative),'utf8').replaceAll(String.fromCharCode(13,10),String.fromCharCode(10)))]));
}

function probeResult(result) {
  try { return JSON.parse(result.output.trim().split('\n').at(-1)); }
  catch { throw new Error('A contract probe did not return its structured assertion result'); }
}

export async function reviewQuality(comparisonId, {root=packageRoot()}={}) {
  id(comparisonId);
  const evidenceRelative = `docs/benchmarks/evidence/${comparisonId}`;
  const evidence = safePath(root,evidenceRelative,{allowMissing:false});
  const originalResults = readJson(root,`${evidenceRelative}/results.json`,16*1024*1024);
  assert(originalResults.id === comparisonId && originalResults.status === 'completed','Choose a completed published comparison');
  const fixture = safePath(root,'bench/fixtures/bug-fix',{allowMissing:false});
  assert(JSON.stringify(snapshot(fixture,fixtureFiles)) === JSON.stringify(originalResults.fixtureHashes['bug-fix']), 'Current fixture differs from the frozen comparison');
  const base = safePath(root,'.work/quality-review'); ensure(base);
  const scratch = fs.mkdtempSync(path.join(base,'review-'));
  assert(path.dirname(fs.realpathSync(scratch)) === fs.realpathSync(base),'Quality review scratch escaped its owner');
  const scratchRelative = path.relative(root,scratch).split(path.sep).join('/');
  let sequence = 0;
  const run = async (label,executable,args,cwd) => {
    const result = await execute(executable,args,{cwd,timeoutMs,maxOutputBytes:32768});
    writeAtomic(root,`${scratchRelative}/receipts/${String(++sequence).padStart(3,'0')}-${label}.json`,result);
    assert(!result.timedOut && !result.signal && (!result.processTreeTermination?.required || result.processTreeTermination.confirmed), 'A bounded audit command did not stop normally; preserve scratch and inspect its owner');
    return result;
  };
  const suite = async (label,directory) => {
    const result = await runQualitySuite({language:'javascript',testDirectory:'test',testExtension:'.mjs'},directory);
    writeAtomic(root,`${scratchRelative}/receipts/${String(++sequence).padStart(3,'0')}-${label}.json`,result);
    return result;
  };
  const inputs = {}, suites = {}, originals = {};
  for(const arm of arms) {
    const patchFile = safePath(evidence,`${arm}.patch`,{allowMissing:false});
    const patch = fs.readFileSync(patchFile,'utf8');
    const record = originalResults.runs.find(value=>value.arm === arm && value.scenario === 'bug-fix' && value.repetition === 1);
    assert(record && digest(patch) === record.patchSha256, 'Published patch differs from the recorded comparison');
    const sections = [...patch.matchAll(/^diff --git a\/(\S+) b\/(\S+)$/gm)];
    assert(sections.length === 2 && sections.every(([,before,after])=>before === after && ['src/jobs.mjs','test/jobs.test.mjs'].includes(before)), 'Quality audit accepts only the observed source and test patch');
    assert(!/(?:old|new|new file|deleted file) mode 120000/.test(patch),'Linked patch files are not executed');
    const produced = safePath(scratch,`produced/${arm}`); copyFixture(fixture,produced);
    const normalizedPatch = safePath(scratch,`${arm}.patch`); fs.writeFileSync(normalizedPatch,patch+'\n');
    assert((await run(`${arm}-git-init`,'git',['init','-q'],produced)).exitCode === 0,'Could not isolate the reconstructed project');
    assert((await run(`${arm}-apply-patch`,'git',['-c','core.autocrlf=false','-c','core.eol=lf','apply','--whitespace=nowarn','--include=src/jobs.mjs','--include=test/jobs.test.mjs',normalizedPatch],produced)).exitCode === 0,'Could not reconstruct the published agent result');
    for(const relative of ['src/jobs.mjs','test/jobs.test.mjs']) {
      const file = safePath(produced,relative);
      fs.writeFileSync(file,fs.readFileSync(file,'utf8').replaceAll(String.fromCharCode(13,10),String.fromCharCode(10)));
    }
    const observed = safePath(root,`.work/scopeway/benchmarks/${comparisonId}/bug-fix-1/${arm}`);
    if(fs.existsSync(observed)) {
      originals[arm] = {root:observed,identity:snapshot(observed,fixtureFiles)};
      assert(JSON.stringify(normalizedIdentity(observed)) === JSON.stringify(normalizedIdentity(produced)),'Reconstructed code/tests differ from the retained original run');
      for(const relative of fixtureFiles)fs.copyFileSync(safePath(observed,relative),safePath(produced,relative));
    }
    suites[arm] = fs.readFileSync(safePath(produced,'test/jobs.test.mjs'));
    inputs[arm] = {patchSha256:digest(patch),sourceSha256:digest(fs.readFileSync(safePath(produced,'src/jobs.mjs'))),testSha256:digest(suites[arm]),testContentSha256:digest(suites[arm].toString('utf8').replaceAll(String.fromCharCode(13,10),String.fromCharCode(10))),retainedOriginalBytesUsed:Boolean(originals[arm])};
  }
  const controls = {};
  for(const arm of arms) {
    const produced = safePath(scratch,`produced/${arm}`);
    const ownRun = await suite(`${arm}-produced`,produced);
    assert(ownRun.suiteOutcome === 'passed','An unchanged agent suite did not execute passing tests on its produced code');
    const reference = safePath(scratch,`reference/${arm}`); copyFixture(fixture,reference);
    fs.writeFileSync(safePath(reference,'src/jobs.mjs'),referenceSource);
    fs.writeFileSync(safePath(reference,'test/jobs.test.mjs'),suites[arm]);
    const referenceRun = await suite(`${arm}-reference`,reference);
    assert(referenceRun.suiteOutcome === 'passed','An unchanged agent suite did not execute passing tests on the reference');
    controls[arm] = {producedCodePassed:true,independentReferencePassed:true,unchangedTestSha256:digest(suites[arm])};
  }
  const cases = [];
  const definitions = variants(fs.readFileSync(safePath(fixture,'src/jobs.mjs'),'utf8'));
  for(const definition of definitions) {
    const validation = safePath(scratch,`probes/${definition.id}`); copyFixture(fixture,validation);
    fs.writeFileSync(safePath(validation,'src/jobs.mjs'),referenceSource);
    fs.writeFileSync(safePath(validation,'probe.mjs'),probeSource(definition.probe));
    const referenceProbe = await run(`${definition.id}-reference-probe`,'node',['probe.mjs'],validation);
    assert(referenceProbe.exitCode === 0 && probeResult(referenceProbe).passed, 'A proposed defect probe rejected the correct reference');
    fs.writeFileSync(safePath(validation,'src/jobs.mjs'),definition.source);
    const syntax = await run(`${definition.id}-syntax`,'node',['--check','src/jobs.mjs'],validation);
    assert(syntax.exitCode === 0,'A curated variant is syntactically invalid');
    const mutantProbe = await run(`${definition.id}-contract-probe`,'node',['probe.mjs'],validation);
    const violation = probeResult(mutantProbe);
    assert(mutantProbe.exitCode === 1 && violation.kind === 'contract-assertion','A curated variant did not independently violate its documented requirement');
    const result = {id:definition.id,label:definition.label,requirement:definition.requirement,syntaxValid:true,referenceProbePassed:true,independentContractViolation:true,variantSha256:digest(definition.source)};
    for(const arm of arms) {
      const target = safePath(scratch,`variants/${definition.id}/${arm}`); copyFixture(fixture,target);
      fs.writeFileSync(safePath(target,'src/jobs.mjs'),definition.source);
      fs.writeFileSync(safePath(target,'test/jobs.test.mjs'),suites[arm]);
      const checked = await suite(`${definition.id}-${arm}`,target);
      const detected={passed:false,'assertion-failed':true}[checked.suiteOutcome]??null;
      result[arm] = {detected,
        exitCode:checked.exitCode,suiteOutcome:checked.suiteOutcome,testSha256:digest(fs.readFileSync(safePath(target,'test/jobs.test.mjs')))};
      assert(result[arm].testSha256 === inputs[arm].testSha256,'An agent suite changed during the audit');
    }
    cases.push(result);
    process.stdout.write(`${definition.id}: baseline ${result.baseline.suiteOutcome}, treatment ${result.treatment.suiteOutcome}\n`);
  }
  const originalCase = cases.find(value=>value.id === 'original-defect');
  for(const arm of arms) {
    assert(originalCase[arm].detected,'An agent suite failed to reject the original defect');
    controls[arm].originalDefectRejected = true;
    if(originals[arm]) assert(JSON.stringify(snapshot(originals[arm].root,fixtureFiles)) === JSON.stringify(originals[arm].identity),'Original comparison files changed during review');
  }
  const total = arm => cases.some(value=>value[arm].detected===null) ? null : cases.filter(value=>value[arm].detected).length;
  const joint = (baseline,treatment) => cases.filter(value=>value.baseline.detected===baseline&&value.treatment.detected===treatment).map(value=>value.id);
  const summary = {selectedDefectVariants:cases.length,baselineDetected:total('baseline'),treatmentDetected:total('treatment'),
    bothDetected:joint(true,true),baselineOnly:joint(true,false),treatmentOnly:joint(false,true),neitherDetected:joint(false,false),
    unscored:cases.filter(value=>arms.some(arm=>value[arm].detected===null)).map(value=>value.id)};
  const report = {schemaVersion:1,kind:'supplemental-test-strength-review',comparisonId,reviewedAt:new Date().toISOString(),postHoc:true,blinded:false,preRegistered:false,scriptSha256:digest(fs.readFileSync(fileURLToPath(import.meta.url))),referenceSha256:digest(referenceSource),contractSha256:digest(fs.readFileSync(safePath(fixture,'README.md'))),environment:{node:process.version,platform:process.platform,serial:true,perProcessTimeoutMs:timeoutMs},reproduce:`node bench/quality-review.mjs ${comparisonId}`,inputs,controls,originalWorkspacesVerifiedUnchanged:arms.every(arm=>Boolean(originals[arm])),summary,cases,limits:['Both original patches were inspected before selecting these cases; this audit is post-hoc, not blinded or pre-registered.','These are hand-selected documented defect variants, not an exhaustive or representative population of defects; counts are descriptive only.','Each suite runs unchanged on the same correct reference and same independently validated buggy variants. Passing produced code and reference and rejecting the original defect are required controls.','This measures selected regression-test sensitivity. It does not establish a general implementation-quality ranking, agent superiority, or an efficiency gain.','No score uses source length, comment count, number of tests, stylistic preference or duplicated assertions.','The Unicode case checks input-order independence for distinct collation-equivalent IDs. It does not prescribe a universal locale or Unicode sorting policy.']};
  writeAtomic(root,`${scratchRelative}/summary.json`,report);
  return {...report,receipt:`${scratchRelative}/summary.json`};
}

if(process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const report = await reviewQuality(process.argv[2] ?? 'prepared-pilot-20261203');
    process.stdout.write(JSON.stringify({comparisonId:report.comparisonId,summary:report.summary,receipt:report.receipt})+'\n');
  } catch(error) { process.stderr.write(error.message+'\n'); process.exitCode = 1; }
}
