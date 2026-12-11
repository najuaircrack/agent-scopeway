const USAGE = `Usage: summarize --input <path> [--json] [--help]\n`;

export function parseArgs(argv) {
  const options = { input: null, json: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--json') options.json = true;
    else if (arg === '--input' && argv[i + 1]) options.input = argv[++i];
    else return { ok: false, exitCode: 2, error: `Unknown or incomplete option: ${arg}` };
  }
  if (!options.help && !options.input) {
    return { ok: false, exitCode: 2, error: 'Missing required option: --input <path>' };
  }
  return { ok: true, options };
}

export function runCli(argv, io = { stdout: process.stdout, stderr: process.stderr }) {
  const parsed = parseArgs(argv);
  if (!parsed.ok) {
    io.stderr.write(`error: ${parsed.error}\n${USAGE}`);
    return parsed.exitCode;
  }
  if (parsed.options.help) {
    io.stdout.write(USAGE);
    return 0;
  }
  const summary = { input: parsed.options.input, status: 'ready' };
  if (parsed.options.json) {
    io.stdout.write(JSON.stringify(summary) + '\n');
  } else {
    io.stdout.write(`Ready: ${summary.input}\n`);
  }
  return 0;
}
