// src/gateClient.js — the fail-closed client for Worf's gate (US-FW-207).
//
// Contract: a caller proceeds ONLY when the gate actually answered
// "allow". Every failure to get a decision — the server cannot be
// spawned, the handshake or the call times out, the answer is malformed
// or carries no decision — collapses to the same refusal shape:
//   { decision: 'deny', reason: 'gate_unreachable', failClosed: true }
// There is no bypass: no environment flag, config value, or fallback in
// this module turns a missing answer into a proceed.
'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULT_SERVER_PATH = path.join(__dirname, '..', 'index.js');
const DEFAULT_TIMEOUT_MS = 10000;

function sdkNodeModules() {
  const frameworkRoot = path.resolve(__dirname, '..', '..', '..', '..');
  return [
    path.join(frameworkRoot, 'hands', 'node_modules'),
    path.join(frameworkRoot, 'slack-agents', 'node_modules'),
  ].filter((p) => fs.existsSync(path.join(p, '@modelcontextprotocol', 'sdk')));
}

function sdkNodePath() {
  const parts = [...sdkNodeModules()];
  if (process.env.NODE_PATH) parts.push(process.env.NODE_PATH);
  return parts.join(path.delimiter);
}

// The SDK may live in hands/node_modules (deployed tree) or
// slack-agents/node_modules (bare checkout) rather than on this
// module's own resolution path — resolve it from whichever home exists.
function requireSdkClient() {
  try {
    return {
      Client: require('@modelcontextprotocol/sdk/client/index.js').Client,
      StdioClientTransport: require('@modelcontextprotocol/sdk/client/stdio.js').StdioClientTransport,
    };
  } catch (e) { /* fall through to the anchored search */ }
  const { createRequire } = require('module');
  for (const nm of sdkNodeModules()) {
    try {
      const anchored = createRequire(path.join(nm, 'package.json'));
      return {
        Client: anchored('@modelcontextprotocol/sdk/client/index.js').Client,
        StdioClientTransport: anchored('@modelcontextprotocol/sdk/client/stdio.js').StdioClientTransport,
      };
    } catch (e) { /* try the next home */ }
  }
  throw new Error('@modelcontextprotocol/sdk is not resolvable from hands/ or slack-agents/ node_modules');
}

function failClosed(request, detail) {
  return {
    decision: 'deny',
    reason: 'gate_unreachable',
    failClosed: true,
    detail: String(detail || '').slice(0, 200),
    requesterRole: request && request.requesterRole,
    dataClass: request && request.dataClass,
    action: request && request.action,
  };
}

class WorfGateClient {
  constructor(options = {}) {
    this.serverPath = options.serverPath
      || process.env.WORF_GATE_SERVER_PATH
      || DEFAULT_SERVER_PATH;
    this.auditPath = options.auditPath || process.env.WORF_GATE_AUDIT_PATH || null;
    this.policyPath = options.policyPath || process.env.WORF_GATE_POLICY_PATH || null;
    this.timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
    this._client = null;
    this._transport = null;
    this._connecting = null;
  }

  async _connect() {
    if (this._client) return this._client;
    if (this._connecting) return this._connecting;
    this._connecting = (async () => {
      const { Client, StdioClientTransport } = requireSdkClient();
      const env = { ...process.env, NODE_PATH: sdkNodePath() };
      if (this.auditPath) env.WORF_GATE_AUDIT_PATH = this.auditPath;
      if (this.policyPath) env.WORF_GATE_POLICY_PATH = this.policyPath;
      const transport = new StdioClientTransport({
        command: process.execPath,
        args: [this.serverPath],
        env,
        stderr: 'ignore',
      });
      const client = new Client(
        { name: 'worf-gate-client', version: '1.0.0' },
        { capabilities: {} },
      );
      await client.connect(transport);
      this._transport = transport;
      this._client = client;
      return client;
    })();
    try {
      return await this._connecting;
    } catch (e) {
      this._connecting = null;
      throw e;
    }
  }

  async _withTimeout(promise) {
    let timer = null;
    try {
      return await Promise.race([
        promise,
        new Promise((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`worf-gate did not answer within ${this.timeoutMs}ms`)),
            this.timeoutMs,
          );
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  // The gate's decision, or the fail-closed refusal when no real
  // decision could be obtained. Never throws for gate failures.
  async decide(request) {
    try {
      const client = await this._withTimeout(this._connect());
      const result = await this._withTimeout(
        client.callTool({ name: 'worf_decide', arguments: request }),
      );
      const text = result && result.content && result.content[0] && result.content[0].text;
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed.decision !== 'string' || !parsed.decision) {
        return failClosed(request, 'gate answer carried no decision');
      }
      return parsed;
    } catch (e) {
      // A wedged connection must not wedge the next call too.
      await this.close().catch(() => {});
      return failClosed(request, e && e.message);
    }
  }

  // The proceed signal exists only on an explicit allow.
  async gateAllows(request) {
    const decision = await this.decide(request);
    return { proceed: decision.decision === 'allow', decision };
  }

  async close() {
    const transport = this._transport;
    this._client = null;
    this._transport = null;
    this._connecting = null;
    if (transport) {
      try { await transport.close(); } catch { /* already gone */ }
    }
  }
}

module.exports = { WorfGateClient, failClosed, DEFAULT_SERVER_PATH };
