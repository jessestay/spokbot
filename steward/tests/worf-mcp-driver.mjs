// worf-mcp-driver.mjs - scenario driver for the US-DS-25 test suite.
//
// Spawns the Worf MCP server (server.js) over stdio with a controlled
// credential in the environment, speaks JSON-RPC to it, and prints one
// PASS:/FAIL: line per check for the PowerShell suite to count. Secrets
// it is handed (tokens, forbidden strings) arrive ONLY through the
// environment and are never printed; forbidden strings are scan targets,
// never output.
//
// Usage: node worf-mcp-driver.mjs <scenario>
// Scenarios: handshake | noauth | wrongtoken | crew | owner | lifecycle |
//            nosee | lockout
// Env: WORF_MCP_SERVER (server.js path), WORF_ROOT, TOK_CREW, TOK_OWNER,
//      TEST_PW_KEY, TEST_TOTP_KEY, FIXTURE_CSV,
//      FORBID_PW, FORBID_SEED, FORBID_CODE_A, FORBID_CODE_B

import { spawn } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const scenario = process.argv[2];
const SERVER = process.env.WORF_MCP_SERVER;
const ROOT = process.env.WORF_ROOT || '';
const PW_KEY = process.env.TEST_PW_KEY || 'MCPTEST_PASSWORD';
const TOTP_KEY = process.env.TEST_TOTP_KEY || 'MCPTEST_TOTP';
const WRONG = 'EXAMPLE_WRONG_TOKEN_00000000000000000000000000000000';

let failures = 0;
function check(name, ok, detail = '') {
  if (!ok) failures++;
  process.stdout.write(`${ok ? 'PASS' : 'FAIL'}: US-DS-25 ${name}${detail ? ' ' + detail : ''}\n`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class McpClient {
  constructor(token) {
    const env = { ...process.env };
    delete env.WORF_MCP_TOKEN;
    if (token !== null && token !== undefined) env.WORF_MCP_TOKEN = token;
    this.child = spawn(process.execPath, [SERVER], { env, stdio: ['pipe', 'pipe', 'pipe'] });
    this.buf = '';
    this.pending = new Map();
    this.nextId = 1;
    this.stderr = '';
    this.child.stderr.on('data', (d) => { this.stderr += d.toString('utf8'); });
    this.child.stdout.on('data', (d) => {
      this.buf += d.toString('utf8');
      let idx;
      while ((idx = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, idx).trim();
        this.buf = this.buf.slice(idx + 1);
        if (!line) continue;
        let msg;
        try { msg = JSON.parse(line); } catch { continue; }
        if (msg.id !== undefined && this.pending.has(msg.id)) {
          const { resolve } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          resolve(msg);
        }
      }
    });
  }
  send(obj) { this.child.stdin.write(JSON.stringify(obj) + '\n'); }
  request(method, params, timeoutMs = 90000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('timeout:' + method)); }, timeoutMs);
      this.pending.set(id, { resolve: (m) => { clearTimeout(timer); resolve(m); } });
      this.send({ jsonrpc: '2.0', id, method, params });
    });
  }
  async init() {
    const r = await this.request('initialize', {
      protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'worf-mcp-driver', version: '1.0.0' },
    });
    this.send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    return r;
  }
  async call(name, args = {}, timeoutMs) {
    const r = await this.request('tools/call', { name, arguments: args }, timeoutMs);
    return r.result || {};
  }
  close() { try { this.child.stdin.end(); } catch {} try { this.child.kill(); } catch {} }
}

function textOf(result) {
  if (!result || !Array.isArray(result.content)) return '';
  return result.content.map((c) => c.text || '').join('\n');
}
function jsonOf(result) {
  const t = textOf(result);
  try { return JSON.parse(t); } catch { return null; }
}
function isErr(result, needle) {
  return result && result.isError === true && textOf(result).includes(needle);
}

async function withClient(token, fn) {
  const c = new McpClient(token);
  try { await c.init(); return await fn(c); }
  finally { c.close(); }
}

const EXPECTED_TOOLS = [
  'worf_feature_toggle_set', 'worf_feature_toggles', 'worf_fill', 'worf_fill_totp',
  'worf_guided_export', 'worf_health', 'worf_import', 'worf_list_clients',
  'worf_list_keys', 'worf_presence_check', 'worf_register_client', 'worf_revoke_client',
].sort();

async function main() {
  if (!SERVER || !existsSync(SERVER)) { check('server.js present for driver', false, 'WORF_MCP_SERVER unset or missing'); process.exit(1); }

  if (scenario === 'handshake') {
    await withClient(process.env.TOK_OWNER || null, async (c) => {
      const list = await c.request('tools/list', {});
      const names = ((list.result && list.result.tools) || []).map((t) => t.name).sort();
      check('tools/list matches the US-DS-25 spec exactly', JSON.stringify(names) === JSON.stringify(EXPECTED_TOOLS), `tools=${names.length}`);
      check('no worf_totp_code tool exists', !names.includes('worf_totp_code'));
    });
  }

  if (scenario === 'noauth') {
    await withClient(null, async (c) => {
      const r = await c.call('worf_presence_check', { key: PW_KEY });
      check('no credential configured -> call refused unauthenticated', isErr(r, 'unauthenticated'), textOf(r).slice(0, 60));
      const h = await c.call('worf_health', {});
      check('no credential configured -> even health is refused', isErr(h, 'unauthenticated'));
    });
  }

  if (scenario === 'wrongtoken') {
    await withClient(WRONG, async (c) => {
      const r = await c.call('worf_presence_check', { key: PW_KEY });
      check('wrong credential -> call refused unauthenticated', isErr(r, 'unauthenticated'), textOf(r).slice(0, 60));
    });
  }

  if (scenario === 'crew') {
    await withClient(process.env.TOK_CREW, async (c) => {
      const h = jsonOf(await c.call('worf_health', {}));
      check('crew: worf_health ok', !!h && h.status === 'ok', h ? `service=${h.service}` : '');
      const lk = jsonOf(await c.call('worf_list_keys', {}, 120000));
      const mine = lk && Array.isArray(lk.keys) ? lk.keys.find((k) => k.key === PW_KEY) : null;
      check('crew: worf_list_keys returns metadata incl. test key present=true', !!mine && mine.present === true && !!mine.class, lk ? `keys=${lk.keys.length}` : '');
      const p = jsonOf(await c.call('worf_presence_check', { key: PW_KEY }));
      check('crew: worf_presence_check test key -> present true', !!p && p.present === true);
      const ft = jsonOf(await c.call('worf_feature_toggles', {}));
      check('crew: worf_feature_toggles returns the three US-DS-21 toggles', !!ft && typeof ft.fill_on_desktop === 'boolean' && typeof ft.export_import === 'boolean' && typeof ft.register_at_use === 'boolean');
      const lc = jsonOf(await c.call('worf_list_clients', {}));
      check('crew: worf_list_clients returns metadata array', !!lc && Array.isArray(lc.clients));
      const ownerTools = [
        ['worf_fill', { key: PW_KEY, target: 'dry-run' }],
        ['worf_fill_totp', { key: TOTP_KEY, target: 'dry-run' }],
        ['worf_import', { path: process.env.FIXTURE_CSV || 'C:\\nonexistent.csv', dry_run: true }],
        ['worf_guided_export', { mode: 'start' }],
        ['worf_feature_toggle_set', { feature: 'fill_on_desktop', enabled: true }],
        ['worf_register_client', { name: 'Crew Should Not Register', tier: 'crew' }],
        ['worf_revoke_client', { client: 'no-such-client' }],
      ];
      for (const [name, args] of ownerTools) {
        const r = await c.call(name, args);
        check(`crew: ${name} refused owner_tier_required`, isErr(r, 'owner_tier_required'), textOf(r).slice(0, 60));
      }
    });
  }

  if (scenario === 'owner') {
    await withClient(process.env.TOK_OWNER, async (c) => {
      const f = jsonOf(await c.call('worf_fill', { key: PW_KEY, target: 'dry-run' }));
      check('owner: worf_fill dry-run -> done', !!f && f.receipt === 'done' && f.filled === false, f ? `receipt=${f.receipt}` : '');
      const ft = await c.call('worf_fill_totp', { key: TOTP_KEY, target: 'dry-run' });
      const fj = jsonOf(ft);
      check('owner: worf_fill_totp dry-run -> done with seconds_remaining', !!fj && fj.receipt === 'done' && typeof fj.seconds_remaining === 'number', fj ? `receipt=${fj.receipt}` : '');
      check('owner: worf_fill_totp response has no code field', !!fj && !('code' in fj));
      const bad = await c.call('worf_fill_totp', { key: PW_KEY, target: 'dry-run' });
      check('owner: worf_fill_totp on a password key -> not_a_totp_key error', isErr(bad, 'not_a_totp_key'), textOf(bad).slice(0, 60));
      const unk = await c.call('worf_presence_check', { key: 'WORF_MCP_NO_SUCH_KEY' });
      check('owner: presence_check unknown key -> clean unregistered_key error', isErr(unk, 'unregistered_key'), textOf(unk).slice(0, 60));
      const imp = jsonOf(await c.call('worf_import', { path: process.env.FIXTURE_CSV, dry_run: true }, 300000));
      check('owner: worf_import dry-run on fixture -> receipt done, counts only', !!imp && imp.receipt === 'done' && imp.dry_run === true && typeof imp.importable === 'number', imp ? `importable=${imp.importable} already_present=${imp.already_present}` : '');
      const off = jsonOf(await c.call('worf_feature_toggle_set', { feature: 'fill_on_desktop', enabled: false }));
      check('owner: toggle fill_on_desktop off -> state shows false', !!off && off.features && off.features.fill_on_desktop === false);
      const blocked = await c.call('worf_fill', { key: PW_KEY, target: 'dry-run' });
      check('owner: fill while toggled off -> feature_disabled', isErr(blocked, 'feature_disabled'), textOf(blocked).slice(0, 60));
      const on = jsonOf(await c.call('worf_feature_toggle_set', { feature: 'fill_on_desktop', enabled: true }));
      check('owner: toggle fill_on_desktop back on -> state shows true', !!on && on.features && on.features.fill_on_desktop === true);
      const badFeature = await c.call('worf_feature_toggle_set', { feature: 'no_such_feature', enabled: true });
      check('owner: toggle unknown feature -> clean unknown_feature error', isErr(badFeature, 'unknown_feature'), textOf(badFeature).slice(0, 60));
      const ge = jsonOf(await c.call('worf_guided_export', { mode: 'start' }));
      check('owner: worf_guided_export start -> launched', !!ge && ge.launched === true && !!ge.state_file, ge ? `state_file=${ge.state_file}` : '');
      let sawWaiting = false;
      for (let i = 0; i < 30 && !sawWaiting; i++) {
        await sleep(3000);
        const st = jsonOf(await c.call('worf_guided_export', { mode: 'status' }));
        if (st && Array.isArray(st.states) && st.states.some((s) => s.state === 'waiting_for_authentication')) sawWaiting = true;
      }
      check('owner: guided export reaches waiting_for_authentication', sawWaiting);
    });
  }

  if (scenario === 'lifecycle') {
    let clientId = null; let clientToken = null;
    await withClient(process.env.TOK_OWNER, async (c) => {
      const reg = jsonOf(await c.call('worf_register_client', { name: 'MCP Suite Client', tier: 'crew' }));
      clientId = reg && reg.client; clientToken = reg && reg.token;
      check('lifecycle: register_client returns id + credential once', !!clientId && typeof clientToken === 'string' && clientToken.length >= 40, clientId ? `client=${clientId}` : '');
      const list = await c.call('worf_list_clients', {});
      const lj = jsonOf(list);
      const entry = lj && Array.isArray(lj.clients) ? lj.clients.find((x) => x.id === clientId) : null;
      check('lifecycle: list_clients shows the client (name, tier, not revoked)', !!entry && entry.name === 'MCP Suite Client' && entry.tier === 'crew' && entry.revoked === false);
      check('lifecycle: list_clients output does NOT contain the credential', !!clientToken && !textOf(list).includes(clientToken));
    });
    if (clientToken) {
      await withClient(clientToken, async (c) => {
        const p = jsonOf(await c.call('worf_presence_check', { key: PW_KEY }));
        check('lifecycle: client credential works for metadata calls', !!p && p.present === true);
        const f = await c.call('worf_fill', { key: PW_KEY, target: 'dry-run' });
        check('lifecycle: crew-tier client refused on worf_fill', isErr(f, 'owner_tier_required'));
      });
      await withClient(process.env.TOK_OWNER, async (c) => {
        const rv = jsonOf(await c.call('worf_revoke_client', { client: clientId }));
        check('lifecycle: revoke_client -> done, revoked true', !!rv && rv.receipt === 'done' && rv.revoked === true);
        const again = await c.call('worf_revoke_client', { client: 'definitely-not-a-client' });
        check('lifecycle: revoke unknown id -> client_not_found', isErr(again, 'client_not_found'), textOf(again).slice(0, 60));
      });
      await withClient(clientToken, async (c) => {
        const p = await c.call('worf_presence_check', { key: PW_KEY });
        check('lifecycle: revoked client credential is refused unauthenticated', isErr(p, 'unauthenticated'), textOf(p).slice(0, 60));
      });
    } else {
      check('lifecycle: client steps could run (registration produced a credential)', false);
    }
  }

  if (scenario === 'nosee') {
    const forbids = [process.env.FORBID_PW, process.env.FORBID_SEED, process.env.FORBID_CODE_A, process.env.FORBID_CODE_B]
      .filter((s) => typeof s === 'string' && s.length >= 4);
    check('nosee: forbidden scan strings were provided', forbids.length >= 3, `strings=${forbids.length}`);
    await withClient(process.env.TOK_OWNER, async (c) => {
      const corpus = [];
      const grab = async (name, args, t) => { const r = await c.call(name, args, t); corpus.push(textOf(r)); return r; };
      await grab('worf_health', {});
      await grab('worf_list_keys', {}, 120000);
      await grab('worf_presence_check', { key: PW_KEY });
      await grab('worf_presence_check', { key: TOTP_KEY });
      await grab('worf_fill', { key: PW_KEY, target: 'dry-run' });
      await grab('worf_fill_totp', { key: TOTP_KEY, target: 'dry-run' });
      await grab('worf_feature_toggles', {});
      await grab('worf_feature_toggle_set', { feature: 'register_at_use', enabled: true });
      await grab('worf_list_clients', {});
      await grab('worf_import', { path: process.env.FIXTURE_CSV, dry_run: true }, 300000);
      await grab('worf_guided_export', { mode: 'status' });
      const reg = jsonOf(await grab('worf_register_client', { name: 'NoSee Scan Client', tier: 'crew' }));
      if (reg && reg.client) { await grab('worf_revoke_client', { client: reg.client }); }
      const all = corpus.join('\n');
      const leaked = forbids.filter((s) => all.includes(s));
      check('nosee: no stored value, seed, or generated code in ANY tool response', leaked.length === 0, `responses=${corpus.length} leaked=${leaked.length}`);
    });
  }

  if (scenario === 'lockout') {
    const auditPath = ROOT ? join(ROOT, 'logs', 'worf-mcp-audit.jsonl') : '';
    const before = auditPath && existsSync(auditPath) ? readFileSync(auditPath, 'utf8').split('\n').length : 0;
    const c = new McpClient(WRONG);
    try {
      await c.init();
      let unauth = 0;
      for (let i = 0; i < 5; i++) {
        const r = await c.call('worf_presence_check', { key: PW_KEY });
        if (isErr(r, 'unauthenticated')) unauth++;
      }
      check('lockout: five wrong-credential calls refused unauthenticated', unauth === 5, `unauth=${unauth}`);
      const sixth = await c.call('worf_presence_check', { key: PW_KEY });
      check('lockout: sixth call refused locked_out', isErr(sixth, 'locked_out'), textOf(sixth).slice(0, 60));
      check('lockout: wrong credential never appears in server stderr', !c.stderr.includes(WRONG));
    } finally { c.close(); }
    if (auditPath && existsSync(auditPath)) {
      const lines = readFileSync(auditPath, 'utf8').split('\n').slice(before);
      const joined = lines.join('\n');
      check('lockout: MCP audit gained auth-failure lines naming tool + outcome only', lines.some((l) => l.includes('auth_failed') && l.includes('worf_presence_check')));
      check('lockout: wrong credential never appears in the MCP audit file', !joined.includes(WRONG));
    } else {
      check('lockout: MCP audit file exists for inspection', false, 'missing worf-mcp-audit.jsonl');
    }
  }

  process.exit(Math.min(failures, 200));
}

main().catch((e) => { check(`${scenario} driver completed without exception`, false, String(e && e.message || e).slice(0, 80)); process.exit(1); });
