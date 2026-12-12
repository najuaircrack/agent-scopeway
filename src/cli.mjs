import fs from 'node:fs';
import { assert, json, packageRoot, parseFlags, readJson, rootOf } from './lib.mjs';

const manifest = readJson(packageRoot(), 'package.json');

const HELP = `Agent Scopeway ${manifest.version}
Keep coding agents clean, consistent, verified, and easy to understand.

Usage: scopeway <command> [options] [--root PATH]

Commands:
  init [--dry-run] [--claude] [--cursor] [--copilot]
      Set up .scopeway/config.json, blueprints/, and AGENTS.md rules.

  blueprint list
  blueprint presets
  blueprint use <preset-id> [--force]
  blueprint show <id>
  blueprint match --file <path>
  blueprint add --id <id> --title <title> --files <glob1,glob2> [--example <path>] [--why <text>] [--rules <r1;r2>] [--avoid <a1;a2>]
  blueprint add <spec.json | ->
  blueprint extract [--glob <pattern>] [--min 2] [--write]
  blueprint remove <id>
      Save or install research-backed reference implementations and conventions.

  check [--only <cmd>] [--file <path>] [--base <ref>] [--no-hygiene] [--strict]
      Run configured tests/linters plus code-hygiene checks on changed files.

  verify run [contract.json] [--out .work/acceptance-evidence.json] [--junit <xml> | --tap <tap>] [-- <test command...>]
  verify check [contract.json] [evidence.json] [--base <sha>] [--format markdown] [--sha256 <digest>] [--require]
      Verify a clean checkout of the current commit. Use --tap - to read a fresh runner's stdout.

  ux init [--force]
  ux check [--file <path>] [--base <ref>] [--strict]
      Enforce one project UI/UX contract (banned patterns + empty/loading/error/mobile states).

  explain [--base <ref>] [--json]
      Generate a concise plain-English + Mermaid flowchart summary of current changes.

  run [--max-lines <n>] [--out .work/last-run.log] -- <command...>
      Run a noisy command, return only high-signal errors/summary, and save full output to disk.

  search <query> [--file .work/last-run.log] [--limit <n>] [--chunk-lines <n>]
      BM25 snippet search over saved logs or large files so raw dumps stay out of context.

  mcp
      Serve read-only MCP tools on standard input and output.
  analytics [--file <events.jsonl> [--baseline <events.jsonl>]] [--rates <prices.json>]
      Summarize compact log estimates or compare recorded Codex usage.
  bench [plan | run] [--suite <tasks.json>] [--models <a,b>] [--repeats 3] [--seed 42] [--rates <prices.json>]
      Preview paired trials. Only bench run invokes Codex and executes generated code.
  visual [check | update] [--config .scopeway/visual.json]
      Compare screenshots or explicitly approve new baselines.
  report [--base <ref>] [--strict] [--sha256 <digest>] [--json]
      Run quality checks and summarize results for a pull request.

  version | help
`;

function splitList(value, separator = ',') {
  if (!value || typeof value !== 'string') return [];
  return value.split(separator).map(item => item.trim()).filter(Boolean);
}

function readInput(root, file) {
  return file === '-' ? JSON.parse(fs.readFileSync(0, 'utf8')) : readJson(root, file);
}

export async function run(args, io = {}) {
  const write = io.write ?? (value => process.stdout.write(value));
  const print = value => write(json(value));
  const { flags, positionals, passthrough } = parseFlags(args);
  const [command, subcommand, ...rest] = positionals;

  if (!command || command === 'help' || flags.help) {
    write(HELP);
    return;
  }
  if (command === 'version' || flags.version) {
    print({ name: manifest.name, version: manifest.version });
    return;
  }

  for (const name of ['root', 'base', 'file']) {
    assert(flags[name] === undefined || (typeof flags[name] === 'string' && flags[name].trim()), `Provide a value for --${name}`);
  }
  const root = rootOf(flags.root);
  let result;

  if (command === 'init') {
    const { initRepository } = await import('./init.mjs');
    result = initRepository(root, {
      dryRun: Boolean(flags['dry-run']),
      force: Boolean(flags.force),
      claude: Boolean(flags.claude),
      cursor: Boolean(flags.cursor),
      copilot: Boolean(flags.copilot)
    });
  } else if (command === 'blueprint' || command === 'blueprints') {
    const bp = await import('./blueprints.mjs');
    if (!subcommand || subcommand === 'list') {
      result = bp.listBlueprints(root);
    } else if (subcommand === 'presets') {
      result = bp.listPresets();
    } else if (subcommand === 'use') {
      assert(rest[0], 'Preset id is required');
      result = bp.usePreset(root, rest[0], { force: Boolean(flags.force) });
    } else if (subcommand === 'show') {
      assert(rest[0], 'Blueprint id is required');
      result = bp.showBlueprint(root, rest[0]);
    } else if (subcommand === 'match') {
      const files = flags.file ? splitList(String(flags.file), ',') : rest;
      assert(files.length > 0, 'Provide --file <path> to match blueprints');
      result = bp.matchBlueprints(root, files);
    } else if (subcommand === 'add') {
      const spec = rest[0]
        ? readInput(root, rest[0])
        : {
            id: flags.id,
            title: flags.title,
            files: splitList(flags.files, ','),
            ...(flags.example ? { example: flags.example } : {}),
            ...(flags.why ? { why: flags.why } : {}),
            ...(flags.rules ? { rules: splitList(flags.rules, ';') } : {}),
            ...(flags.avoid ? { avoid: splitList(flags.avoid, ';') } : {}),
            ...(flags.author ? { author: flags.author } : {})
          };
      result = bp.addBlueprint(root, spec);
    } else if (subcommand === 'extract') {
      const { extractBlueprints } = await import('./extract.mjs');
      result = await extractBlueprints(root, {
        pattern: flags.glob, minimum: Number(flags.min ?? 2), write: flags.write === true && !flags['dry-run']
      });
    } else if (subcommand === 'remove') {
      assert(rest[0], 'Blueprint id is required');
      result = bp.removeBlueprint(root, rest[0]);
    } else {
      throw new Error(`Unknown blueprint subcommand: ${subcommand}`);
    }
  } else if (command === 'check') {
    const { runCheck } = await import('./check.mjs');
    result = await runCheck(root, {
      only: typeof flags.only === 'string' ? flags.only : undefined,
      files: typeof flags.file === 'string' ? splitList(flags.file, ',') : undefined,
      base: typeof flags.base === 'string' ? flags.base : undefined,
      hygiene: !flags['no-hygiene'],
      strict: Boolean(flags.strict)
    });
    if (!result.passed) process.exitCode = 1;
  } else if (command === 'verify') {
    const verify = await import('./verify.mjs');
    if (subcommand === 'run') {
      assert(flags.junit === undefined || typeof flags.junit === 'string', 'Provide a path for --junit');
      assert(flags.tap === undefined || typeof flags.tap === 'string', 'Provide a path or - for --tap');
      result = await verify.runVerification(root, {
        contract: rest[0],
        out: typeof flags.out === 'string' ? flags.out : undefined,
        junit: typeof flags.junit === 'string' ? flags.junit : undefined,
        tap: typeof flags.tap === 'string' ? flags.tap : undefined,
        runnerCommand: passthrough
      });
    } else if (subcommand === 'check' || !subcommand) {
      result = await verify.checkVerification(root, {
        contract: rest[0],
        evidence: rest[1],
        sha256: flags.sha256,
        base: typeof flags.base === 'string' ? flags.base : undefined
      });
      if (flags.require && !result.passed) process.exitCode = 1;
      if (flags.format === 'markdown') {
        write(verify.formatVerificationMarkdown(result));
        return result;
      }
    } else {
      throw new Error(`Unknown verify subcommand: ${subcommand}`);
    }
  } else if (command === 'ux') {
    const ux = await import('./ux.mjs');
    if (subcommand === 'init') {
      result = ux.initUxContract(root, { force: Boolean(flags.force) });
    } else if (subcommand === 'check' || !subcommand) {
      result = await ux.checkUx(root, {
        files: typeof flags.file === 'string' ? splitList(flags.file, ',') : undefined,
        base: typeof flags.base === 'string' ? flags.base : undefined,
        strict: Boolean(flags.strict)
      });
      if (!result.passed) process.exitCode = 1;
    } else {
      throw new Error(`Unknown ux subcommand: ${subcommand}`);
    }
  } else if (command === 'mcp') {
    const { serve } = await import('./mcp.mjs');
    return serve(root, manifest.version, write);
  } else if (command === 'analytics') {
    const { analytics } = await import('./analytics.mjs');
    result = analytics(root, { file: flags.file, baseline: flags.baseline, rates: flags.rates });
  } else if (command === 'bench') {
    assert(!subcommand || ['plan', 'run'].includes(subcommand), 'Expected bench plan or bench run');
    const { benchmark } = await import('./benchmark.mjs');
    result = await benchmark(root, {
      suite: flags.suite, models: flags.models === undefined ? undefined : splitList(flags.models),
      repeats: Number(flags.repeats ?? 3), seed: Number(flags.seed ?? 42),
      rates: flags.rates, dryRun: subcommand !== 'run' || Boolean(flags['dry-run'])
    });
    if (result.complete === false) process.exitCode = 1;
  } else if (command === 'visual') {
    assert(!subcommand || ['check', 'update'].includes(subcommand), 'Expected visual check or visual update');
    const { visual } = await import('./visual.mjs');
    result = await visual(root, { config: flags.config, update: subcommand === 'update' });
    if (!result.passed) process.exitCode = 1;
  } else if (command === 'report') {
    const { qualityReport } = await import('./report.mjs');
    result = await qualityReport(root, { base: flags.base, strict: Boolean(flags.strict), sha256: flags.sha256 });
    if (!result.passed) process.exitCode = 1;
    if (!flags.json) {
      write(result.markdown);
      return result;
    }
  } else if (command === 'explain') {
    const { generateExplain } = await import('./explain.mjs');
    result = await generateExplain(root, { base: typeof flags.base === 'string' ? flags.base : undefined });
    if (!flags.json) {
      write(result.markdown);
      return result;
    }
  } else if (command === 'run') {
    const { runCompact } = await import('./context.mjs');
    const commandArgs = passthrough.length > 0 ? passthrough : [subcommand, ...rest].filter(Boolean);
    result = await runCompact(root, commandArgs, {
      maxLines: flags['max-lines'] ? Number(flags['max-lines']) : undefined,
      out: typeof flags.out === 'string' ? flags.out : undefined
    });
    if (!result.passed) process.exitCode = 1;
  } else if (command === 'search') {
    const { searchFile } = await import('./context.mjs');
    const query = [subcommand, ...rest].filter(Boolean).join(' ');
    result = await searchFile(root, {
      file: typeof flags.file === 'string' ? flags.file : undefined,
      query,
      limit: flags.limit ? Number(flags.limit) : undefined,
      chunkLines: flags['chunk-lines'] ? Number(flags['chunk-lines']) : undefined
    });
  } else {
    throw new Error(`Unknown command: ${command}; run "scopeway help"`);
  }

  print(result);
  return result;
}
