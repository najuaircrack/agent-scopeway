import fs from 'node:fs';
import path from 'node:path';
import { assert, exists, readJson } from './lib.mjs';

export const SCHEMA_VERSION = 2;
export const CONFIG_PATH = '.scopeway/config.json';

export const DEFAULT_CONFIG = Object.freeze({
  schemaVersion: SCHEMA_VERSION,
  project: { name: null },
  commands: {},
  hygiene: {
    enabled: true,
    maxCommentRatio: 0.3,
    maxFileLines: 600,
    disallowConsoleLog: false,
    disallowPlaceholders: true
  },
  ux: {
    contract: '.scopeway/ux.json',
    uiExtensions: ['.tsx', '.jsx', '.vue', '.svelte', '.html', '.css', '.scss']
  }
});

export function validateConfig(config) {
  assert(config && typeof config === 'object' && !Array.isArray(config), 'Config must be a JSON object');
  assert(config.schemaVersion === SCHEMA_VERSION, `Unsupported config schemaVersion: ${config.schemaVersion} (expected ${SCHEMA_VERSION})`);
  assert(config.commands && typeof config.commands === 'object' && !Array.isArray(config.commands), 'Invalid config.commands');
  for (const [name, command] of Object.entries(config.commands)) {
    assert(/^[a-z0-9][a-z0-9:._-]{0,63}$/.test(name), `Invalid command id: ${name}`);
    assert(command && typeof command === 'object' && !Array.isArray(command), `Invalid command entry: ${name}`);
    assert(typeof command.executable === 'string' && command.executable.trim().length > 0, `Missing executable for command: ${name}`);
    assert(Array.isArray(command.args) && command.args.every(arg => typeof arg === 'string'), `Invalid args for command: ${name}`);
    assert(command.cwd === undefined || (typeof command.cwd === 'string' && !path.isAbsolute(command.cwd) && !command.cwd.includes('..')), `Invalid cwd for command: ${name}`);
    assert(command.shell !== true, `Shell execution is disallowed for command: ${name}`);
  }
  if (config.hygiene !== undefined) {
    assert(typeof config.hygiene === 'object' && config.hygiene !== null, 'Invalid config.hygiene');
    if (config.hygiene.maxCommentRatio !== undefined) {
      assert(typeof config.hygiene.maxCommentRatio === 'number' && config.hygiene.maxCommentRatio > 0 && config.hygiene.maxCommentRatio <= 1, 'maxCommentRatio must be in (0, 1]');
    }
    if (config.hygiene.maxFileLines !== undefined) {
      assert(Number.isInteger(config.hygiene.maxFileLines) && config.hygiene.maxFileLines >= 50, 'maxFileLines must be an integer >= 50');
    }
  }
  return config;
}

export function loadConfig(root) {
  const fullPath = path.join(root, CONFIG_PATH);
  if (!exists(fullPath)) return structuredClone(DEFAULT_CONFIG);
  const raw = readJson(root, CONFIG_PATH);
  return validateConfig({
    ...structuredClone(DEFAULT_CONFIG),
    ...raw,
    project: { ...DEFAULT_CONFIG.project, ...raw.project },
    hygiene: { ...DEFAULT_CONFIG.hygiene, ...raw.hygiene },
    ux: { ...DEFAULT_CONFIG.ux, ...raw.ux }
  });
}

export function detectCommands(root) {
  const commands = {};
  const pkgPath = path.join(root, 'package.json');
  if (exists(pkgPath)) {
    try {
      const pkg = readJson(root, 'package.json');
      const scripts = pkg.scripts ?? {};
      for (const name of ['test', 'lint', 'typecheck']) {
        if (typeof scripts[name] === 'string' && scripts[name].trim() && !/\bscopeway\b/i.test(scripts[name])) {
          commands[name] = { executable: 'npm', args: ['run', name], cwd: '.' };
        }
      }
    } catch {
      return commands;
    }
  }
  if (exists(path.join(root, 'pyproject.toml')) && !commands.test) {
    commands.test = { executable: 'pytest', args: [], cwd: '.' };
  }
  if (exists(path.join(root, 'Cargo.toml')) && !commands.test) {
    commands.test = { executable: 'cargo', args: ['test'], cwd: '.' };
  }
  if (exists(path.join(root, 'go.mod')) && !commands.test) {
    commands.test = { executable: 'go', args: ['test', './...'], cwd: '.' };
  }
  if (exists(path.join(root, 'pom.xml')) && !commands.test) {
    commands.test = { executable: 'mvn', args: ['test'], cwd: '.' };
  }
  if ((exists(path.join(root, 'build.gradle')) || exists(path.join(root, 'build.gradle.kts'))) && !commands.test) {
    commands.test = { executable: 'gradle', args: ['test'], cwd: '.' };
  }
  if (!commands.test && exists(root) && fs.readdirSync(root).some(name => /\.(?:csproj|sln)$/i.test(name))) {
    commands.test = { executable: 'dotnet', args: ['test'], cwd: '.' };
  }
  return commands;
}

export function createConfig(root) {
  let name = path.basename(root);
  if (exists(path.join(root, 'package.json'))) {
    try {
      const pkg = readJson(root, 'package.json');
      if (typeof pkg.name === 'string' && pkg.name.trim()) name = pkg.name.trim();
    } catch {
      name = path.basename(root);
    }
  }
  return validateConfig({
    ...structuredClone(DEFAULT_CONFIG),
    project: { name },
    commands: detectCommands(root)
  });
}
