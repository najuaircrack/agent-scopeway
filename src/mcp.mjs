import { createInterface } from 'node:readline';
import { listBlueprints, matchBlueprints, showBlueprint } from './blueprints.mjs';
import { checkVerification } from './verify.mjs';
import { checkUx } from './ux.mjs';
import { analytics } from './analytics.mjs';
import { scanCodeHygiene } from './check.mjs';
import { loadConfig } from './config.mjs';
import { assert, gitChangedFiles, safePath } from './lib.mjs';

const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const tools = [
  ['blueprint_list', 'List reference blueprints.', null, root => listBlueprints(root)],
  ['blueprint_match', 'Match reference rules for one repository file.', 'file', (root, a) => matchBlueprints(root, [a.file])],
  ['blueprint_show', 'Read a blueprint and its example.', 'id', (root, a) => showBlueprint(root, a.id)],
  ['hygiene_check', 'Scan changed files without running project commands.', null,
    async root => scanCodeHygiene(root, await gitChangedFiles(root), loadConfig(root).hygiene)],
  ['ux_check', 'Review changed UI files for UX warnings.', null, root => checkUx(root, { strict: true })],
  ['verify_check', 'Inspect the current acceptance evidence.', null, root => checkVerification(root)],
  ['analytics', 'Summarize local context compaction estimates.', null, root => analytics(root)]
].map(([name, description, field, call]) => ({
  call, field, schema: {
    name, description, annotations: { readOnlyHint: true, openWorldHint: false },
    inputSchema: { type: 'object', additionalProperties: false,
      properties: field ? { [field]: { type: 'string', minLength: 1 } } : {}, required: field ? [field] : [] }
  }
}));

export function session(root, version) {
  let state = 'new';
  return async message => {
    const { id, method, params = {} } = message ?? {};
    const validId = typeof id === 'string' || Number.isSafeInteger(id);
    const error = (code, message) => ({ jsonrpc: '2.0', id: validId ? id : null, error: { code, message } });
    const reply = result => ({ jsonrpc: '2.0', id, result });
    if (message?.jsonrpc !== '2.0' || typeof method !== 'string' || (id !== undefined && !validId)) {
      return error(-32600, 'Invalid request');
    }
    if (id === undefined) {
      if (method === 'notifications/initialized' && state === 'starting') state = 'ready';
      return null;
    }
    if (!params || typeof params !== 'object' || Array.isArray(params)) return error(-32602, 'Invalid parameters');
    if (method === 'ping') return reply({});
    if (method === 'initialize' && state === 'new') {
      if (typeof params.protocolVersion !== 'string') return error(-32602, 'Expected protocolVersion');
      state = 'starting';
      return reply({ protocolVersion: versions.includes(params.protocolVersion) ? params.protocolVersion : versions[0],
        capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'agent-scopeway', version } });
    }
    if (state !== 'ready') return error(-32002, 'Initialize the session first');
    if (method === 'tools/list') return reply({ tools: tools.map(t => t.schema) });
    if (method !== 'tools/call') return error(-32601, 'Method not found');
    const tool = tools.find(t => t.schema.name === params.name);
    if (!tool) return error(-32602, 'Unknown tool');
    const args = params.arguments ?? {};
    if (typeof args !== 'object' || Array.isArray(args) || Object.keys(args).some(k => k !== tool.field) ||
        (tool.field && (typeof args[tool.field] !== 'string' || !args[tool.field].trim()))) {
      return error(-32602, 'Invalid tool arguments');
    }
    try {
      if (args.file) safePath(root, args.file);
      const text = JSON.stringify(await tool.call(root, args));
      assert(Buffer.byteLength(text) <= 1024 * 1024, 'Tool result exceeds 1 MiB');
      return reply({ content: [{ type: 'text', text }] });
    } catch (e) {
      return reply({ isError: true, content: [{ type: 'text', text: e.message }] });
    }
  };
}

export async function serve(root, version, write) {
  const dispatch = session(root, version);
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    let response;
    try {
      assert(Buffer.byteLength(line) <= 1024 * 1024, 'Message too large');
      response = await dispatch(JSON.parse(line));
    } catch {
      response = { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Invalid JSON message' } };
    }
    if (response) write(JSON.stringify(response) + '\n');
  }
}
