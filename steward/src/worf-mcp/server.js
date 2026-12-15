// worf-mcp server (US-DS-25) - Worf's MCP interface.
//
// Design axiom (Jesse, Dec 8, 2026): "the whole point is for other ai
// models and cloud models to be able to hand over secure data handling
// to worf so they never have to see or get access to the data. And worf
// only works for approved and authorized ais that ask for such."
//
// Worf is the hands, never the window. This server wraps the steward's
// existing action surface for MCP clients (stdio transport, JSON-RPC
// 2.0, zero dependencies - the same no-dependency discipline as
// worf-server.ps1's hand-rolled HTTP). Every tool returns outcomes and
// metadata only:
//   - NO tool returns a stored password or a TOTP seed. Ever.
//   - NO tool returns a one-time code: worf_fill_totp generates the
//     code inside the steward and types it in place on the desktop.
//   - The single credential-shaped value this server ever returns is a
//     NEW client credential in the worf_register_client issuance
//     receipt, handed once to the owner-tier caller who issued it.
//
// Authentication (binding, Jesse Dec 8, 2026, 23:01):
//   - The caller's Worf credential arrives ONLY via the WORF_MCP_TOKEN
//     environment variable - never a command-line argument, never
//     hard-coded, never logged, never echoed in any response.
//   - No unauthenticated access: every tool call is validated against
//     the steward on that call. Service-backed tools validate by their
//     own steward call (the steward resolves the credential fresh from
//     its stores on every request, so a revocation lands immediately);
//     owner-tier tools are probed first (see below); script-backed
//     tools validate by a steward call in the same invocation. There
//     is no cached "logged in" state.
//   - Tiered authorization mirrors the steward's policy: metadata
//     tools accept any valid credential (crew tier and up); tools that
//     use or move credential material or change state (fill,
//     fill_totp, import, guided_export, toggle_set, register_client,
//     revoke_client) require the owner tier. This server refuses a
//     crew credential on an owner-tier tool with owner_tier_required
//     BEFORE running anything, and the steward independently refuses
//     crew for the same actions (owner_required) - both sides enforce.
//   - Failure behavior: 5 consecutive authentication failures lock the
//     server out for 60 seconds, doubling per lockout to a 300-second
//     cap; a successful call resets the count. (The steward itself has
//     no lockout today; this strengthens the MCP edge, and the
//     steward's own audit still records every refused attempt.) Every
//     call outcome is appended to logs\worf-mcp-audit.jsonl as
//     { ts, tool, outcome } - tool name and outcome only: no token
//     fragments, no values, no personal info.
//   - Transport: stdio only. This server opens NO network listener.
//
// The credential identifies an authorized AI client (US-DS-25): the
// steward resolves it to a client id + tier from its encrypted
// authorized-clients store, names that id in its audit lines, and
// refuses revoked or unknown credentials on every call. The steward's
// own legacy crew/owner tokens also work (they are the owner's
// built-in credentials).
//
// Environment:
//   WORF_MCP_TOKEN   the caller's Worf credential (required)
//   WORF_ROOT        steward root (default %USERPROFILE%\data-steward)
//   WORF_API_PORT    steward port (default 23911)
//   WORF_POWERSHELL  powershell executable (default powershell.exe)

'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const TOKEN = process.env.WORF_MCP_TOKEN || '';
const ROOT = process.env.WORF_ROOT || path.join(process.env.USERPROFILE || '', 'data-steward');
const PORT = parseInt(process.env.WORF_API_PORT || '23911', 10);
const POWERSHELL = process.env.WORF_POWERSHELL || 'powershell.exe';

const BIN_DIR = path.join(ROOT, 'bin');
const MCP_DIR = path.join(BIN_DIR, 'worf-mcp');
const HELPER = path.join(MCP_DIR, 'worf-mcp-helper.ps1');
const LAUNCHER = path.join(MCP_DIR, 'worf-mcp-guided-launcher.ps1');
const IMPORT_SCRIPT = path.join(BIN_DIR, 'worf-import-export.ps1');
const GUIDED_SCRIPT = path.join(BIN_DIR, 'worf-guided-export.ps1');
const LOG_DIR = path.join(ROOT, 'logs');
const MCP_AUDIT = path.join(LOG_DIR, 'worf-mcp-audit.jsonl');
const GUIDED_PTR = path.join(LOG_DIR, 'worf-mcp-guided-current.txt');

const PROTOCOL_VERSIONS = ['2024-11-05', '2025-03-26', '2025-06-18'];

// ------------------------------------------------------------------ audit
function mcpAudit(tool, outcome) {
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    const line = JSON.stringify({ ts: new Date().toISOString(), tool, outcome }) + '\n';
    fs.appendFileSync(MCP_AUDIT, line, 'utf8');
  } catch (e) {
    process.stderr.write('worf-mcp: audit append failed\n');
  }
}

// ------------------------------------------------------------------ lockout
const authState = { consecutiveFailures: 0, lockoutUntil: 0, lockoutMs: 60000 };
function isLockedOut() { return Date.now() < authState.lockoutUntil; }
function noteAuthFailure() {
  authState.consecutiveFailures += 1;
  if (authState.consecutiveFailures >= 5) {
    authState.lockoutUntil = Date.now() + authState.lockoutMs;
    authState.lockoutMs = Math.min(authState.lockoutMs * 2, 300000);
    authState.consecutiveFailures = 0;
  }
}
function noteSuccess() {
  authState.consecutiveFailures = 0;
  authState.lockoutMs = 60000;
}

// ------------------------------------------------------------------ steward
function stewardRequest(action, fields) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(Object.assign({ action }, fields || {}));
    const req = http.request({
      host: '127.0.0.1', port: PORT, path: '/request', method: 'POST',
      headers: { 'X-Worf-Token': TOKEN, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
      timeout: 20000,
    }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch (e) { reject(new Error('service_unreadable')); }
      });
    });
    req.on('timeout', () => { req.destroy(new Error('service_unreachable')); });
    req.on('error', () => reject(new Error('service_unreachable')));
    req.write(body);
    req.end();
  });
}

function stewardHealth() {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port: PORT, path: '/health', method: 'GET', timeout: 10000 }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch (e) { reject(new Error('service_unreadable')); }
      });
    });
    req.on('timeout', () => { req.destroy(new Error('service_unreachable')); });
    req.on('error', () => reject(new Error('service_unreachable')));
    req.end();
  });
}

// Map a steward receipt to a tool outcome. Returns { ok, value } or
// { ok:false, reason }. Authentication failures feed the lockout.
function receiptOutcome(receipt) {
  if (!receipt || typeof receipt !== 'object') return { ok: false, reason: 'service_unreadable' };
  if (receipt.receipt === 'done') { noteSuccess(); return { ok: true, value: receipt }; }
  const reason = receipt.reason || 'blocked';
  if (reason === 'unauthenticated') noteAuthFailure();
  return { ok: false, reason };
}

// Validate the current credential for a metadata-tier script-backed
// call: a list_classes steward call in the same invocation.
async function validateMetadataTier() {
  const r = await stewardRequest('list_classes', {});
  const o = receiptOutcome(r);
  if (!o.ok) throw new Error(o.reason);
  return o.value;
}

// Probe the current credential's tier for an owner-tier tool, BEFORE
// running anything: list_inventory is owner-only in the steward's
// policy, so its outcome names the tier. The probe payload (banking
// metadata) is discarded here and never forwarded to the client.
async function requireOwnerTier() {
  const r = await stewardRequest('list_inventory', {});
  if (r && r.receipt === 'done') { noteSuccess(); return; }
  const reason = (r && r.reason) || 'blocked';
  if (reason === 'owner_only_class') throw new Error('owner_tier_required');
  if (reason === 'unauthenticated') { noteAuthFailure(); throw new Error('unauthenticated'); }
  throw new Error(reason);
}

// ------------------------------------------------------------------ scripts
function runPowerShellJson(script, args, timeoutMs) {
  const res = spawnSync(POWERSHELL, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script].concat(args), {
    encoding: 'utf8', timeout: timeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024,
  });
  if (res.error) throw new Error('script_unreachable');
  const out = (res.stdout || '').split(/\r?\n/).map((s) => s.trim()).filter((s) => s.length > 0);
  for (let i = out.length - 1; i >= 0; i--) {
    try { return JSON.parse(out[i]); } catch (e) { /* keep looking up */ }
  }
  throw new Error('script_unreadable');
}

function pickFields(obj, fields) {
  const out = {};
  for (const f of fields) { if (obj && Object.prototype.hasOwnProperty.call(obj, f)) out[f] = obj[f]; }
  return out;
}

// ------------------------------------------------------------------ guided export
function guidedLogPath() {
  try {
    const p = fs.readFileSync(GUIDED_PTR, 'utf8').trim();
    return p || null;
  } catch (e) { return null; }
}
function readGuidedLines() {
  const p = guidedLogPath();
  if (!p) return { log: null, lines: [] };
  let text = '';
  try { text = fs.readFileSync(p, 'utf8'); } catch (e) { return { log: p, lines: [] }; }
  const lines = [];
  for (const raw of text.split(/\r?\n/)) {
    const t = raw.trim();
    if (!t) continue;
    try { lines.push(JSON.parse(t)); } catch (e) { /* partial line while writing */ }
  }
  return { log: p, lines };
}
function guidedTerminal(lines) {
  if (!lines.length) return false;
  const last = lines[lines.length - 1];
  if (last && (last.receipt || last.state === 'complete' || last.state === 'error' || last.state === 'failed')) return true;
  return false;
}

// ------------------------------------------------------------------ tools
const TOOLS = [
  {
    name: 'worf_health',
    description: 'Worf steward service health and version. Metadata only.',
    inputSchema: { type: 'object', properties: {} },
    tier: 'metadata',
    async run() {
      await validateMetadataTier();
      const h = await stewardHealth();
      return { status: h.status, service: h.service, version: h.version };
    },
  },
  {
    name: 'worf_list_keys',
    description: 'List vault key METADATA only: key names, data classes, and presence. Never returns any value.',
    inputSchema: { type: 'object', properties: {} },
    tier: 'metadata',
    async run() {
      const classes = await validateMetadataTier();
      const grouped = classes.classes || {};
      const keys = [];
      for (const cls of Object.keys(grouped)) {
        for (const key of grouped[cls]) {
          let present = null;
          const pr = await stewardRequest('presence_check', { key });
          if (pr && pr.receipt === 'done') present = pr.present === true;
          keys.push({ key, class: cls, present });
        }
      }
      return { keys, count: keys.length };
    },
  },
  {
    name: 'worf_presence_check',
    description: 'Is a named key present in the vault? Returns presence metadata only, never a value.',
    inputSchema: { type: 'object', properties: { key: { type: 'string' } }, required: ['key'] },
    tier: 'metadata',
    async run(args) {
      const r = await stewardRequest('presence_check', { key: String(args.key || '') });
      const o = receiptOutcome(r);
      if (!o.ok) throw new Error(o.reason);
      return { key: o.value.key, class: o.value.class, present: o.value.present === true };
    },
  },
  {
    name: 'worf_fill',
    description: 'Fill a stored value in place on the desktop (focused window, or dry-run). The value is used in place and is NEVER returned. Owner tier.',
    inputSchema: { type: 'object', properties: { key: { type: 'string' }, target: { type: 'string', enum: ['focused-window', 'dry-run'] } }, required: ['key'] },
    tier: 'owner',
    async run(args) {
      await requireOwnerTier();
      const r = await stewardRequest('fill_on_desktop', { key: String(args.key || ''), target: String(args.target || 'focused-window') });
      const o = receiptOutcome(r);
      if (!o.ok) throw new Error(o.reason);
      return pickFields(o.value, ['receipt', 'action', 'key', 'class', 'target', 'dryRun', 'filled']);
    },
  },
  {
    name: 'worf_fill_totp',
    description: 'Generate the current one-time code for a TOTP key and fill it in place on the desktop. Returns the outcome and seconds remaining in the code window - NEVER the code. Owner tier.',
    inputSchema: { type: 'object', properties: { key: { type: 'string' }, target: { type: 'string', enum: ['focused-window', 'dry-run'] } }, required: ['key'] },
    tier: 'owner',
    async run(args) {
      await requireOwnerTier();
      const r = await stewardRequest('fill_totp', { key: String(args.key || ''), target: String(args.target || 'focused-window') });
      const o = receiptOutcome(r);
      if (!o.ok) throw new Error(o.reason);
      return pickFields(o.value, ['receipt', 'action', 'key', 'class', 'target', 'dryRun', 'filled', 'seconds_remaining']);
    },
  },
  {
    name: 'worf_import',
    description: 'Run Worf\'s export-import on a file the owner exported from a password manager. Returns counts only, never file contents. Owner tier.',
    inputSchema: { type: 'object', properties: { path: { type: 'string' }, dry_run: { type: 'boolean' } }, required: ['path'] },
    tier: 'owner',
    async run(args) {
      await requireOwnerTier();
      const psArgs = ['-Path', String(args.path || '')];
      if (args.dry_run) psArgs.push('-DryRun');
      const receipt = runPowerShellJson(IMPORT_SCRIPT, psArgs, 300000);
      if (receipt.receipt && receipt.receipt !== 'done') throw new Error(receipt.reason || 'import_blocked');
      return pickFields(receipt, ['receipt', 'dry_run', 'format', 'total_rows', 'unique_entries', 'duplicates', 'malformed', 'already_present', 'importable', 'imported', 'skipped', 'totp_unique', 'totp_malformed', 'totp_already_present', 'totp_importable', 'file_destroyed']);
    },
  },
  {
    name: 'worf_guided_export',
    description: 'Launch Worf\'s guided Brave passwords export, or read its state. The export waits for the owner to type their Windows password in person; Worf never handles that credential. Owner tier.',
    inputSchema: { type: 'object', properties: { mode: { type: 'string', enum: ['start', 'status'] } } },
    tier: 'owner',
    async run(args) {
      await requireOwnerTier();
      const action = String(args.mode || args.action || 'start');
      if (action === 'status') {
        const { log, lines } = readGuidedLines();
        if (!log) return { state: 'not_started', states: [] };
        const states = lines.filter((l) => l && l.state).map((l) => ({ state: l.state }));
        const last = lines[lines.length - 1] || {};
        const out = { state: last.state || (last.receipt ? 'done' : 'running'), states, log: path.basename(log) };
        if (last.receipt) out.receipt = pickFields(last, ['receipt', 'imported', 'skipped', 'already_present', 'malformed', 'duplicates', 'file_destroyed', 'dry_run']);
        return out;
      }
      const existing = readGuidedLines();
      if (existing.log && existing.lines.length && !guidedTerminal(existing.lines)) {
        // 'In progress' only while the recorded guided process is
        // actually alive (the launcher leaves a .pid sidecar). A run
        // that crashed or was killed must not wedge every future start
        // behind a stale 'already running'. No sidecar (older runs):
        // fall back to trusting the non-terminal log.
        let alive = true;
        try {
          const pid = parseInt(fs.readFileSync(existing.log + '.pid', 'utf8').trim(), 10);
          if (pid) { alive = false; try { process.kill(pid, 0); alive = true; } catch (e) { alive = false; } }
        } catch (e) { /* no sidecar */ }
        if (alive) {
          const last = existing.lines[existing.lines.length - 1];
          return { launched: false, state: 'already_running', current: last.state || 'running', state_file: path.basename(existing.log) };
        }
      }
      fs.mkdirSync(LOG_DIR, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const logPath = path.join(LOG_DIR, `worf-mcp-guided-${stamp}.jsonl`);
      // Launch through the launcher script: passing a raw file
      // descriptor as stdio kills a detached child silently on Windows,
      // a -Command string mangles its inner quotes, and a detached
      // Node spawn of PowerShell never starts at all here. The launcher
      // uses Start-Process with output redirection, which creates the
      // guided process independently - it outlives this server and
      // streams its JSON state lines to the log as they happen, stderr
      // kept apart. The launcher itself exits as soon as Start-Process
      // returns, and we wait for that (bounded) so 'started' is true.
      await new Promise((resolve) => {
        const child = spawn(POWERSHELL, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', LAUNCHER, '-Script', GUIDED_SCRIPT, '-Log', logPath], {
          stdio: 'ignore', windowsHide: true,
        });
        const timer = setTimeout(() => resolve(), 15000);
        child.on('exit', () => { clearTimeout(timer); resolve(); });
        child.on('error', () => { clearTimeout(timer); resolve(); });
      });
      fs.writeFileSync(GUIDED_PTR, logPath, 'utf8');
      return { launched: true, state: 'started', state_file: path.basename(logPath) };
    },
  },
  {
    name: 'worf_feature_toggles',
    description: 'Read Worf feature toggle states (US-DS-21). Metadata only.',
    inputSchema: { type: 'object', properties: {} },
    tier: 'metadata',
    async run() {
      await validateMetadataTier();
      const r = runPowerShellJson(HELPER, ['-Mode', 'get', '-Root', ROOT], 30000);
      if (!r.ok) throw new Error(r.reason || 'helper_error');
      return r.features;
    },
  },
  {
    name: 'worf_feature_toggle_set',
    description: 'Set one Worf feature toggle (US-DS-21). Unknown feature names fail closed. Owner tier.',
    inputSchema: { type: 'object', properties: { feature: { type: 'string' }, enabled: { type: 'boolean' } }, required: ['feature', 'enabled'] },
    tier: 'owner',
    async run(args) {
      await requireOwnerTier();
      const r = runPowerShellJson(HELPER, ['-Mode', 'set', '-Feature', String(args.feature || ''), '-Enabled', args.enabled ? 'true' : 'false', '-Root', ROOT], 30000);
      if (!r.ok) throw new Error(r.reason || 'helper_error');
      return { features: r.features };
    },
  },
  {
    name: 'worf_list_clients',
    description: 'List authorized AI clients: id, name, tier, created/revoked/last-used timestamps. Metadata only - never a credential.',
    inputSchema: { type: 'object', properties: {} },
    tier: 'metadata',
    async run() {
      const r = await stewardRequest('list_clients', {});
      const o = receiptOutcome(r);
      if (!o.ok) throw new Error(o.reason);
      return { clients: o.value.clients || [] };
    },
  },
  {
    name: 'worf_register_client',
    description: 'Register a new authorized AI client and issue its own credential. The credential is returned ONCE in this issuance receipt to the owner-tier caller; it is stored encrypted and never shown again. Owner tier.',
    inputSchema: { type: 'object', properties: { name: { type: 'string' }, tier: { type: 'string', enum: ['crew', 'owner'] } }, required: ['name', 'tier'] },
    tier: 'owner',
    async run(args) {
      await requireOwnerTier();
      const r = await stewardRequest('register_client', { name: String(args.name || ''), tier: String(args.tier || '') });
      const o = receiptOutcome(r);
      if (!o.ok) throw new Error(o.reason);
      return pickFields(o.value, ['receipt', 'action', 'client', 'name', 'tier', 'token']);
    },
  },
  {
    name: 'worf_revoke_client',
    description: 'Revoke an authorized AI client by id. Its credential stops working on the very next call. Owner tier.',
    inputSchema: { type: 'object', properties: { client: { type: 'string' } }, required: ['client'] },
    tier: 'owner',
    async run(args) {
      await requireOwnerTier();
      const r = await stewardRequest('revoke_client', { client: String(args.client || '') });
      const o = receiptOutcome(r);
      if (!o.ok) throw new Error(o.reason);
      return pickFields(o.value, ['receipt', 'action', 'client', 'revoked']);
    },
  },
];

const TOOL_MAP = {};
for (const t of TOOLS) TOOL_MAP[t.name] = t;

// ------------------------------------------------------------------ json-rpc
function send(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}
function rpcError(id, code, message) {
  send({ jsonrpc: '2.0', id: id === undefined ? null : id, error: { code, message } });
}

async function handleCall(msg) {
  const id = msg.id;
  const params = msg.params || {};
  const name = params.name;
  const args = params.arguments || {};
  const tool = TOOL_MAP[name];
  if (!tool) {
    mcpAudit(String(name || ''), 'unknown_tool');
    send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify({ error: 'unknown_tool' }) }], isError: true } });
    return;
  }
  if (isLockedOut()) {
    mcpAudit(name, 'locked_out');
    send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify({ error: 'locked_out' }) }], isError: true } });
    return;
  }
  try {
    const value = await tool.run(args);
    mcpAudit(name, 'done');
    send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(value) }], isError: false } });
  } catch (e) {
    const reason = (e && e.message) || 'error';
    mcpAudit(name, reason === 'unauthenticated' ? 'auth_failed' : reason);
    send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify({ error: reason }) }], isError: true } });
  }
}

async function handleMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  const method = msg.method;
  if (method === 'initialize') {
    const requested = msg.params && msg.params.protocolVersion;
    const version = PROTOCOL_VERSIONS.includes(requested) ? requested : '2024-11-05';
    send({
      jsonrpc: '2.0', id: msg.id,
      result: {
        protocolVersion: version,
        capabilities: { tools: {} },
        serverInfo: { name: 'worf-mcp', version: '1.0.0' },
      },
    });
    return;
  }
  if (method === 'ping') { send({ jsonrpc: '2.0', id: msg.id, result: {} }); return; }
  if (method === 'tools/list') {
    send({
      jsonrpc: '2.0', id: msg.id,
      result: { tools: TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })) },
    });
    return;
  }
  if (method === 'tools/call') { await handleCall(msg); return; }
  if (method && method.startsWith('notifications/')) return;
  if (msg.id !== undefined) rpcError(msg.id, -32601, 'method_not_found');
}

// ------------------------------------------------------------------ startup
// Validate the credential once at startup (the steward is probed again
// on every call regardless). The note names the tier only - never any
// part of the credential.
(async () => {
  if (!TOKEN) {
    process.stderr.write('worf-mcp: WORF_MCP_TOKEN is not set; every tool call will be refused as unauthenticated\n');
    return;
  }
  try {
    const r = await stewardRequest('list_inventory', {});
    if (r && r.receipt === 'done') process.stderr.write('worf-mcp: startup validation ok (tier: owner)\n');
    else if (r && r.reason === 'owner_only_class') process.stderr.write('worf-mcp: startup validation ok (tier: crew)\n');
    else if (r && r.reason === 'unauthenticated') process.stderr.write('worf-mcp: startup validation failed (credential refused)\n');
    else process.stderr.write('worf-mcp: startup validation inconclusive (steward reachable, unexpected receipt)\n');
  } catch (e) {
    process.stderr.write('worf-mcp: startup validation inconclusive (steward unreachable)\n');
  }
})();

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  let idx;
  while ((idx = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, idx).trim();
    buffer = buffer.slice(idx + 1);
    if (!line) continue;
    let msg;
    try { msg = JSON.parse(line); }
    catch (e) { rpcError(null, -32700, 'parse_error'); continue; }
    if (Array.isArray(msg)) { for (const m of msg) { void handleMessage(m); } }
    else { void handleMessage(msg); }
  }
});
process.stdin.on('end', () => { process.exit(0); });
