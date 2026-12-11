import { ensure, exists, json, readText, safePath, writeAtomic } from './lib.mjs';
import { CONFIG_PATH, createConfig } from './config.mjs';
import { adapterPointer, agentsMdBlock, upsertMarkedBlock } from './templates.mjs';

export function initRepository(root, { dryRun = false, force = false, claude = false, cursor = false, copilot = false } = {}) {
  const changes = [];

  const configTarget = safePath(root, CONFIG_PATH);
  if (!exists(configTarget) || force) {
    const config = createConfig(root);
    changes.push({ path: CONFIG_PATH, action: exists(configTarget) ? 'update' : 'create' });
    if (!dryRun) writeAtomic(root, CONFIG_PATH, json(config));
  }

  const blueprintsDir = safePath(root, '.scopeway/blueprints');
  if (!exists(blueprintsDir)) {
    changes.push({ path: '.scopeway/blueprints/', action: 'mkdir' });
    if (!dryRun) ensure(blueprintsDir);
  }

  const agentsTarget = safePath(root, 'AGENTS.md');
  const existingAgents = exists(agentsTarget) ? readText(root, 'AGENTS.md') : '';
  const nextAgents = upsertMarkedBlock(existingAgents, agentsMdBlock());
  if (nextAgents !== existingAgents) {
    changes.push({ path: 'AGENTS.md', action: exists(agentsTarget) ? 'update' : 'create' });
    if (!dryRun) writeAtomic(root, 'AGENTS.md', nextAgents);
  }

  const adapters = [
    { enabled: claude, path: 'CLAUDE.md', rel: 'AGENTS.md' },
    { enabled: copilot, path: '.github/copilot-instructions.md', rel: '../AGENTS.md' },
    {
      enabled: cursor,
      path: '.cursor/rules/scopeway.mdc',
      rel: '../../AGENTS.md',
      frontmatter: '---\ndescription: Agent Scopeway workflow rules\nalwaysApply: true\n---\n\n'
    }
  ];

  for (const adapter of adapters) {
    if (!adapter.enabled) continue;
    const target = safePath(root, adapter.path);
    const existing = exists(target) ? readText(root, adapter.path) : adapter.frontmatter ?? '';
    const next = upsertMarkedBlock(existing, adapterPointer(adapter.rel));
    if (next !== existing) {
      changes.push({ path: adapter.path, action: exists(target) ? 'update' : 'create' });
      if (!dryRun) writeAtomic(root, adapter.path, next);
    }
  }

  const ignoreTarget = safePath(root, '.gitignore');
  const existingIgnore = exists(ignoreTarget) ? readText(root, '.gitignore') : '';
  const existingLines = new Set(existingIgnore.split(/\r?\n/).map(line => line.trim()));
  const requiredIgnores = ['.work/'];
  if (exists(safePath(root, 'package.json'))) requiredIgnores.push('node_modules/');
  const missingIgnores = requiredIgnores.filter(entry => !existingLines.has(entry) && !existingLines.has(entry.replace(/\/$/, '')));
  if (missingIgnores.length > 0) {
    const prefix = existingIgnore.length === 0 || existingIgnore.endsWith('\n') ? '' : '\n';
    const nextIgnore = existingIgnore + prefix + missingIgnores.join('\n') + '\n';
    changes.push({ path: '.gitignore', action: exists(ignoreTarget) ? 'update' : 'create' });
    if (!dryRun) writeAtomic(root, '.gitignore', nextIgnore);
  }

  return {
    schemaVersion: 2,
    kind: 'scopeway-init',
    dryRun,
    changes,
    nextSteps: [
      'Save your first golden example with `scopeway blueprint add ...`',
      'Run `scopeway check` to run project tests and code hygiene checks',
      'Run `scopeway ux init` if this repository has a UI'
    ]
  };
}
