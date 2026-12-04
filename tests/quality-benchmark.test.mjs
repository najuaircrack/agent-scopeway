import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execute} from '../src/commands.mjs';
import {packageRoot,within,snapshot} from '../src/lib.mjs';
import {definitions,writeFiles,probe,gradeImporter,auditQuality,runQualitySuite} from '../bench/quality/runner.mjs';
import {qualityStudy,qualityVerdict} from '../bench/quality-benchmark.mjs';
import {evaluateScenario} from '../bench/evaluators.mjs';

const base=path.join(packageRoot(),'.work/quality-tests');
function fixture(t,definition) {
  fs.mkdirSync(base,{recursive:true});const root=fs.mkdtempSync(path.join(base,'case-'));
  const original=path.join(packageRoot(),definition.fixture);
  fs.cpSync(original,root,{recursive:true,filter:file=>!file.includes('__pycache__')});
  t.after(()=>{within(base,root);assert.notEqual(root,base);fs.rmSync(root,{recursive:true,force:true});});
  return root;
}
async function pythonAvailable(t) {
  try {const result=await execute('python',['--version'],{cwd:packageRoot(),timeoutMs:10000});if(result.exitCode===0)return true;}
  catch {}
  t.skip('The optional Python quality scenario requires a Python runtime');return false;
}

for(const definition of Object.values(definitions)) {
  test(`${definition.id}: independent correct reference passes and every curated fault violates its intended family`,async t=>{
    if(definition.language==='python'&&!await pythonAvailable(t))return;
    const root=fixture(t,definition);writeFiles(root,definition.reference);
    const correct=await probe(definition,root);assert.equal(correct.passed,true,JSON.stringify(correct.cases.filter(item=>!item.passed)));
    for(const family of definition.families)assert(correct.cases.some(item=>item.family===family.id),family.id);
    for(const mutation of definition.mutants) {
      writeFiles(root,{...definition.reference,...mutation.files});
      const faulty=await probe(definition,root);
      assert(faulty.cases.some(item=>item.family===mutation.family&&!item.passed),mutation.id+': '+JSON.stringify(faulty.cases.filter(item=>!item.passed)));
    }
  });
}

test('Python public smoke passes while independent quality grading rejects the original and leaves it unchanged',async t=>{
  if(!await pythonAvailable(t))return;
  const definition=definitions['quality-importer'],root=fixture(t,definition);
  const files=[...definition.sources,'inventory/__init__.py','tests/test_importer.py'];
  const before=snapshot(root,files);
  const smoke=await execute('python',['-m','unittest','discover','-s','tests','-v'],{cwd:root,env:{PYTHONDONTWRITEBYTECODE:'1'},timeoutMs:10000});
  assert.equal(smoke.exitCode,0,smoke.errorOutput);
  const rejected=await gradeImporter(root);assert.equal(rejected.accepted,false);assert.equal(rejected.criteria.length,8);
  assert.deepEqual(snapshot(root,files),before);
  writeFiles(root,definition.reference);
  const accepted=await gradeImporter(root);assert.equal(accepted.accepted,true,JSON.stringify(accepted));
  assert.equal(accepted.quality.criticalFailures.length,0);
});

test('room booking smoke passes before repair while independent grading requires the full published contract',async testContext=>{
  const definition=definitions['room-booking'],root=fixture(testContext,definition);
  const declared=await execute('npm',['test'],{cwd:root,timeoutMs:10000});
  assert.equal(declared.exitCode,0,declared.errorOutput);
  const original=await evaluateScenario(definition.id,root);
  assert.equal(original.accepted,false);
  assert.equal(original.quality.cases.length,22);
  assert.ok(original.quality.criticalFailures.length>0);
  writeFiles(root,definition.reference);
  const repaired=await evaluateScenario(definition.id,root);
  assert.equal(repaired.accepted,true,JSON.stringify(repaired));
  assert.deepEqual(repaired.quality.criticalFailures,[]);
  assert.equal((await execute('npm',['test'],{cwd:root,timeoutMs:10000})).exitCode,0);
});

test('booking witnesses reject the two faults missed by the delivered suite',async testContext=>{
  const definition=definitions['room-booking'],root=fixture(testContext,definition);
  writeFiles(root,{...definition.reference,'test/booking-witnesses.test.mjs':[
    "import test from 'node:test';",
    "import assert from 'node:assert/strict';",
    "import { bookBatch } from '../src/bookings.mjs';",
    "const empty = () => ({ Studio: [] });",
    "test('an exact day-end booking succeeds and an outside neighbor rejects', () => {",
    "  const valid={id:'late',room:'Studio',start:1425,end:1440};",
    "  const outside={...valid,id:'outside',end:1455};",
    "  assert.deepEqual(bookBatch(empty(),[valid,outside]),{",
    "    schedule:{Studio:[{id:'late',start:1425,end:1440}]},",
    "    accepted:[{index:0,...valid}], rejected:[{index:1,code:'invalid_request'}]",
    "  });",
    "});",
    "test('a successful row changes availability for a later row in the same batch', () => {",
    "  const first={id:'workshop',room:'Studio',start:60,end:120};",
    "  const second={id:'lesson',room:'Studio',start:90,end:150};",
    "  for (const row of [first,second]) assert.equal(bookBatch(empty(),[row]).accepted.length,1);",
    "  assert.deepEqual(bookBatch(empty(),[first,second]),{",
    "    schedule:{Studio:[{id:'workshop',start:60,end:120}]},",
    "    accepted:[{index:0,...first}], rejected:[{index:1,code:'overlap'}]",
    "  });",
    "});",
    ""
  ].join('\n')});
  assert.equal((await runQualitySuite(definition,root)).suiteOutcome,'passed');
  for(const faultId of ['midnight-boundary-rejected','same-batch-conflict-ignored']) {
    const fault=definition.mutants.find(candidate=>candidate.id===faultId);
    assert.ok(fault,faultId);
    writeFiles(root,{...definition.reference,...fault.files});
    assert.equal((await runQualitySuite(definition,root)).suiteOutcome,'assertion-failed',faultId);
  }
});

test('dependency planner starter passes normal smoke and fails held-out behavior',async testContext=>{
  const definition=definitions['dependency-plan'],root=fixture(testContext,definition);
  assert.equal((await execute('npm',['test'],{cwd:root,timeoutMs:10000})).exitCode,0);
  const original=await evaluateScenario(definition.id,root);
  assert.equal(original.accepted,false);
  assert.equal(original.quality.cases.length,15);
  assert.ok(original.quality.criticalFailures.length>0);
  writeFiles(root,definition.reference);
  const correct=await evaluateScenario(definition.id,root);
  assert.equal(correct.accepted,true,JSON.stringify(correct));
  for(const fault of definition.mutants) {
    writeFiles(root,{...definition.reference,...fault.files});
    const result=await evaluateScenario(definition.id,root);
    assert.equal(result.accepted,false,fault.id);
    assert(result.quality.cases.some(check=>check.family===fault.family&&!check.passed),fault.id);
  }
});

test('a false-positive suite cannot earn regression-strength credit and source outputs remain untouched',async t=>{
  const original=definitions['contract-change'];
  const definition={...original,families:[original.families[0]],mutants:[original.mutants[0]]};
  const baseline=fixture(t,definition),treatment=fixture(t,definition);
  for(const root of [baseline,treatment]) {
    writeFiles(root,definition.reference);
    fs.rmSync(path.join(root,'test'),{recursive:true,force:true});
  }
  writeFiles(baseline,{'test/quote.test.mjs':"import test from 'node:test'; import assert from 'node:assert/strict'; import {quoteProduct} from '../src/catalog.mjs'; test('exact public output',()=>assert.deepEqual(quoteProduct({x:{priceMinor:10,currency:'USD'}},'x'),{sku:'x',amountMinor:10,currency:'USD'}));\n"});
  writeFiles(treatment,{'test/quote.test.mjs':"import test from 'node:test'; import assert from 'node:assert/strict'; test('false positive',()=>assert.fail('reject every implementation'));\n"});
  const report=await auditQuality(definition,[{arm:'baseline',root:baseline},{arm:'treatment',root:treatment}]);
  assert.equal(report.summary.baseline.familyBalancedPercent,100);
  assert.equal(report.summary.treatment.eligible,false);
  assert.equal(report.summary.treatment.familyBalancedPercent,null);
  assert.equal(report.cases[0].treatment.detected,null);
  assert.equal(report.originalOutputsUnchanged,true);
});

test('a mutant that crashes the test leaves its family and arm unscored',async t=>{
  const fullDefinition=definitions['contract-change'];
  const definition={...fullDefinition,families:[fullDefinition.families[0]],mutants:[fullDefinition.mutants[0]]};
  const baseline=fixture(t,definition),treatment=fixture(t,definition);
  const importStatements="import test from 'node:test'; import assert from 'node:assert/strict'; import {quoteProduct} from '../src/catalog.mjs';";
  const quote="const quote = quoteProduct({x:{priceMinor:10,currency:'USD'}},'x');";
  for(const root of [baseline,treatment])writeFiles(root,definition.reference);
  writeFiles(baseline,{'test/basket.test.mjs':importStatements+"test('quotation',()=>{"+quote+
    "assert.equal(quote.amountMinor,10); if ('amount' in quote) throw new Error('unexpected test error');});\n"+
    "test('producer call',()=>{"+quote+"if (quote.amountMinor === undefined) throw new Error('missing public amount');});\n"});
  writeFiles(treatment,{'test/basket.test.mjs':importStatements+"test('quotation',()=>{"+quote+
    "assert.deepEqual(quote,{sku:'x',amountMinor:10,currency:'USD'});});\n"});
  const report=await auditQuality(definition,[{arm:'baseline',root:baseline},{arm:'treatment',root:treatment}]);
  assert.equal(report.controls.baseline.originalDefectRejected,true);
  assert.equal(report.controls.baseline.suiteOutcomes.original,'mixed-failure');
  assert.equal(report.cases[0].baseline.exitCode,1);
  assert.equal(report.cases[0].baseline.suiteOutcome,'unscored');
  assert.equal(report.cases[0].baseline.detected,null);
  assert.equal(report.families[0].baseline,null);
  assert.equal(report.summary.baseline.familyBalancedPercent,null);
  assert.equal(report.summary.treatment.familyBalancedPercent,100);
});

test('empty and skipped JavaScript files cannot satisfy a suite control',async t=>{
  const definition={...definitions['contract-change'],testDirectory:'audit-tests'};
  const root=fixture(t,definition);
  assert.equal((await runQualitySuite(definition,root)).suiteOutcome,'unscored');
  const file='audit-tests/example.test.mjs';
  writeFiles(root,{[file]:'export {};\n'});
  assert.equal((await runQualitySuite(definition,root)).suiteOutcome,'unscored');
  writeFiles(root,{[file]:"import test from 'node:test'; test.skip('skip',()=>{});\n"});
  assert.equal((await runQualitySuite(definition,root)).suiteOutcome,'unscored');
});

test('Python assertion failures are scored while exceptions and skipped suites are not',async t=>{
  if(!await pythonAvailable(t))return;
  const definition={...definitions['quality-importer'],testDirectory:'audit_tests'};
  const root=fixture(t,definition),file='audit_tests/test_quality.py';
  const outcome=async source=>{
    writeFiles(root,{[file]:source});
    return (await runQualitySuite(definition,root)).suiteOutcome;
  };
  assert.equal(await outcome('import unittest\nclass Suite(unittest.TestCase):\n    def test_query(self):\n        self.assertEqual(1, 2)\n'),'assertion-failed');
  assert.equal(await outcome('import unittest\nclass Suite(unittest.TestCase):\n    def test_query(self):\n        raise RuntimeError("test setup failed")\n'),'unscored');
  assert.equal(await outcome('import unittest\nclass Suite(unittest.TestCase):\n    def test_query(self):\n        self.assertEqual(1, 2)\n    def test_other(self):\n        raise RuntimeError("test setup failed")\n'),'mixed-failure');
  assert.equal(await outcome('import unittest\nclass Suite(unittest.TestCase):\n    @unittest.skip("no executable case")\n    def test_query(self):\n        self.assertEqual(1, 2)\n'),'unscored');
});

test('an archived trial ID is rejected before any live process starts',async ()=>{
  await assert.rejects(qualityStudy({id:'quality-importer-agentrouter-20261204',live:true,profile:'agentrouter',
    model:'gpt-6.1-sol',effort:'max',maxSessions:2,timeoutMs:900000},
  {executeStudy:()=>assert.fail('An archived run ID reached the live runner')}),/Benchmark evidence already exists/);
});

test('incomplete evaluation cannot award a quality win or be treated as a zero score',()=>{
  const valid={accepted:true,quality:{cases:[{passed:true}]}};
  const rejected={accepted:false,quality:{cases:[{passed:false}]}};
  const untested={accepted:false,criteria:[{status:'untested'}]};
  assert.equal(qualityVerdict(valid,untested),'implementation-comparison-unscored');
  assert.equal(qualityVerdict(valid,rejected),'baseline-required-behavior');
  const scored={eligible:true,familyBalancedPercent:100};
  const incomplete={eligible:true,familyBalancedPercent:null};
  assert.equal(qualityVerdict(valid,valid,{baseline:incomplete,treatment:scored}),'implementation-tie-regression-comparison-unscored');
  assert.equal(qualityVerdict(valid,valid,{baseline:scored,treatment:scored}),'tie-on-measured-quality');
});
