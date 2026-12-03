import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execute, runCommand, resourceStatus } from '../src/commands.mjs';
import { createConfig, saveConfig } from '../src/config.mjs';

test('execution preserves metacharacters as arguments and retains failure status', async () => {
  const literal = 'a space; $(echo leaked) `nothing` & more';
  const result = await execute('node', ['-e','console.log(process.argv[1]); process.exitCode=3',literal]);
  assert.equal(result.exitCode, 3); assert.equal(result.output.trim(), literal);
});

test('registered runs hold resources, collect input identity and release normal failures', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scopeway-command-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const config = createConfig(root);
  fs.writeFileSync(path.join(root, 'input.txt'), 'before');
  config.commands.check = { executable:'node',args:['-e',"require('node:fs').writeFileSync('input.txt','after');process.exitCode=1"],cwd:'.',heavy:true,inputs:['input.txt'],resources:['build:example'] };
  saveConfig(root, config);
  const result = await runCommand(root, 'check');
  assert.equal(result.exitCode, 1); assert.equal(result.inputIdentity.changed, true);
  assert.equal(resourceStatus(root).runs.length, 0);
  assert.equal(fs.existsSync(path.join(root, result.receipt)), true);
});

test('timeout stops an owned child tree before completing the receipt', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'scopeway-timeout-'));
  t.after(() => fs.rmSync(root,{recursive:true,force:true}));
  fs.writeFileSync(path.join(root,'descendant.cjs'), "const fs=require('node:fs');fs.writeFileSync('child.pid',String(process.pid));setInterval(()=>fs.appendFileSync('heartbeat','x'),25);");
  fs.writeFileSync(path.join(root,'parent.cjs'), "require('node:child_process').spawn(process.execPath,['descendant.cjs'],{stdio:'inherit',windowsHide:true});setInterval(()=>{},1000);");
  const result = await execute('node',['parent.cjs'],{cwd:root,timeoutMs:800});
  assert.equal(result.timedOut,true);
  if(process.platform === 'win32') assert.equal(result.processTreeTermination.confirmed,true,JSON.stringify(result.processTreeTermination));
  else assert.equal(typeof result.processTreeTermination.confirmed,'boolean');
  assert.equal(fs.existsSync(path.join(root,'child.pid')),true);
  const pid = Number(fs.readFileSync(path.join(root,'child.pid'),'utf8'));
  if(process.platform === 'win32') assert.throws(() => process.kill(pid,0),{code:'ESRCH'});
  const bytes = fs.readFileSync(path.join(root,'heartbeat')).length;
  await new Promise(resolve => setTimeout(resolve,100));
  assert.equal(fs.readFileSync(path.join(root,'heartbeat')).length,bytes);
});
