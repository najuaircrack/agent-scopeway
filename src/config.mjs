import path from 'node:path';
import { assert, exists, readJson, writeAtomic, safePath } from './lib.mjs';

export const schemaVersion = 1;
export const designSkillIds = Object.freeze([
  'design-preferences', 'web-accessibility',
  'dashboard-layout', 'data-tables', 'data-visualization', 'editorial-layout', 'forms-and-input',
  'navigation-design', 'information-architecture', 'content-design', 'empty-state-design',
  'boardui', 'interaction-feedback', 'ux-psychology', 'interaction-states', 'motion-design',
  'icon-selection', 'icon-system', 'custom-svg-icons', 'accessible-icons',
  'shadcn', 'css-architecture', 'design-tokens', 'borders-and-surfaces', 'typography',
  'color-and-contrast', 'spacing-and-density', 'component-styling', 'dark-mode', 'visual-qa'
]);
export const defaults = {
  schemaVersion,
  project: { name: null, root: '.' },
  context: { maxBytes: 10000, maxFiles: 20, includeExtensions: ['js','jsx','mjs','cjs','ts','tsx','mts','cts','py','go','rs','java','cpp','c','h','hpp','php','rb','swift','kt','html','css','scss','vue','svelte','cs','md','toml','yaml','yml'] },
  source: { protectedPaths: ['secrets/', 'sessions/'], generatedPaths: ['dist/', 'build/', 'coverage/'], roots: [], firstPartyManifests: ['package.json', 'pyproject.toml', 'Cargo.toml', 'go.mod', 'composer.json', 'pom.xml', 'Makefile'] },
  resources: { maxHeavyJobs: 1, maxOutputBytes: 262144, maxTaskBytes: 8388608 },
  skills: { selected: ['repository-setup', 'task-planning', 'systematic-debugging', 'verification', 'resume-handoff', 'change-review', 'workflow-improvement', 'skill-maintenance', 'backend-contracts', 'native-boundaries', 'binary-analysis', 'parallel-coordination', 'feature-delivery', 'test-design', 'safe-refactoring', 'performance-profiling', 'dependency-maintenance', 'ci-troubleshooting', 'documentation-maintenance', 'data-workflows', 'database-migrations', 'security-review', 'security-mitigation', 'skill-inspector', ...designSkillIds] },
  rules: { selected: ['engineering','workflow','security','design'] },
  modules: [],
  commands: {},
  graph: { engine: null, file: null },
  adapters: { codex: { enabled: true, profile: null, skillDiscovery: 'index' }, claude: { enabled: false }, cursor: { enabled: false }, copilot: { enabled: false } },
  policies: { comments: 'code-first', commit: 'inherit-project', telemetry: 'local-only', parallel: 'explicit-only' }
};

export function configPath(root) { return path.join(root, '.scopeway', 'config.json'); }
export function validateConfig(value) {
  assert(value && value.schemaVersion === schemaVersion, `Unsupported Scopeway configuration version: ${value?.schemaVersion}`);
  for (const name of ['context','source','resources','skills','policies']) assert(value[name] && typeof value[name] === 'object' && !Array.isArray(value[name]), `Invalid config ${name}`);
  assert(Number.isInteger(value.context.maxBytes) && value.context.maxBytes >= 1000 && value.context.maxBytes <= 4194304, 'Invalid context budget');
  assert(Number.isInteger(value.context.maxFiles) && value.context.maxFiles > 0 && value.context.maxFiles <= 1000, 'Invalid file limit');
  assert(Number.isInteger(value.resources.maxHeavyJobs) && value.resources.maxHeavyJobs >= 1 && value.resources.maxHeavyJobs <= 32, 'Invalid heavy job limit');
  assert(Number.isInteger(value.resources.maxOutputBytes) && value.resources.maxOutputBytes >= 1024 && value.resources.maxOutputBytes <= 4194304, 'Invalid output limit');
  assert(Number.isInteger(value.resources.maxTaskBytes) && value.resources.maxTaskBytes >= 1024 && value.resources.maxTaskBytes <= 16777216, 'Invalid task record limit');
  for (const field of ['protectedPaths','generatedPaths','roots']) assert(Array.isArray(value.source[field]) && value.source[field].every(item => typeof item === 'string' && item && !item.includes('..') && !path.isAbsolute(item) && !item.includes(':')), `Invalid source ${field}`);
  assert(Array.isArray(value.skills.selected) && value.skills.selected.every(item => /^[a-z][a-z0-9-]+$/.test(item)), 'Invalid selected skills');
  if (value.adapters?.codex?.skillDiscovery !== undefined) assert(['index','individual'].includes(value.adapters.codex.skillDiscovery), 'Invalid Codex skill discovery mode');
  assert(Array.isArray(value.modules) && value.modules.length <= 500 && value.commands && typeof value.commands === 'object' && !Array.isArray(value.commands), 'Invalid modules or commands');
  for (const [name, command] of Object.entries(value.commands)) {
    assert(/^[a-z0-9][a-z0-9:._-]{0,100}$/.test(name), 'Invalid command id');
    assert(command && typeof command.executable === 'string' && command.executable && !/[\r\n\x00]/.test(command.executable), 'Invalid command executable');
    assert(Array.isArray(command.args) && command.args.every(arg => typeof arg === 'string' && !arg.includes('\x00')), 'Invalid command arguments');
    assert(typeof command.cwd === 'string' && !path.isAbsolute(command.cwd) && !command.cwd.includes('..') && !command.cwd.includes(':'), 'Invalid command cwd');
    assert(command.shell !== true, 'Implicit shell commands are not accepted; register a script executable');
  }
  return value;
}

export function loadConfig(root) {
  const file = configPath(root);
  if (!exists(file)) return structuredClone(defaults);
  const value = readJson(root, '.scopeway/config.json');
  if (value.schemaVersion !== schemaVersion) throw new Error(`Unsupported Scopeway configuration version: ${value.schemaVersion}`);
  return validateConfig({ ...structuredClone(defaults), ...value, context: { ...defaults.context, ...value.context }, source: { ...defaults.source, ...value.source }, resources: { ...defaults.resources, ...value.resources }, policies: { ...defaults.policies, ...value.policies } });
}

export function saveConfig(root, value) { writeAtomic(root, '.scopeway/config.json', validateConfig({ ...value, schemaVersion })); }

export function createConfig(root, discovery = {}) {
  const value = structuredClone(defaults);
  value.project.name = discovery.project?.name ?? path.basename(root);
  value.modules = discovery.modules ?? [];
  value.commands = discovery.commands ?? {};
  return validateConfig(value);
}
