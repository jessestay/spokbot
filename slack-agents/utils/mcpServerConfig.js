// utils/mcpServerConfig.js — US-FW-069 (registry US-149):
// configuration contract for registering a custom MCP server
// by URL as well as by command, in the same grants config.
//
// Persona campaign row #33 (2026-11-29): command servers work,
// but engine/mcpClient.js connected only via StdioClientTransport
// and threw "has no command configured" for any server without
// a command, so a URL-only MCP server could not be registered
// at all. This module is the pure contract layer (no network):
//
//  - classifyServerConfig: command-only -> 'stdio', url-only
//    -> 'http', neither or both -> 'invalid' (an ambiguous
//    config is never silently resolved to one transport).
//  - validateServerConfig: refuses neither, both, non-http(s)
//    urls, and urls with embedded credentials; no error ever
//    contains a credential value from the config.
//  - buildTransportSpec: stdio spec preserving command+args;
//    streamable-http spec carrying the url with header values
//    expanded from ${VAR} placeholders against the supplied
//    environment. A missing env var, or an invalid config,
//    builds no spec (null) — fail closed, no invented value,
//    no fallback to a local command for a URL server.
//  - validateServerConfigs: per-name results over a
//    grants-shaped map; one invalid entry never poisons the
//    valid servers beside it.
'use strict';

function nonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function classifyServerConfig(config) {
  if (!config || typeof config !== 'object') return 'invalid';
  const hasCommand = nonEmptyString(config.command);
  const hasUrl = nonEmptyString(config.url);
  if (hasCommand && !hasUrl) return 'stdio';
  if (hasUrl && !hasCommand) return 'http';
  return 'invalid';
}

function validateServerConfig(name, config) {
  const errors = [];
  const kind = classifyServerConfig(config);
  if (kind === 'invalid') {
    const hasCommand = !!(config && nonEmptyString(config.command));
    const hasUrl = !!(config && nonEmptyString(config.url));
    if (hasCommand && hasUrl) {
      errors.push('server config is ambiguous: it carries both a command and a url; specify exactly one');
    } else {
      errors.push('server config must carry exactly one of a command or a url');
    }
    return { ok: false, transport: null, errors };
  }
  if (kind === 'http') {
    let parsed = null;
    try {
      parsed = new URL(config.url);
    } catch (e) {
      errors.push('url is not a valid url');
      return { ok: false, transport: null, errors };
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      errors.push('url must use http or https');
    }
    if (parsed.username || parsed.password) {
      // Never echo the url or any part of it: it carries a credential.
      errors.push('url must not contain embedded credentials');
    }
    if (errors.length) return { ok: false, transport: null, errors };
    return { ok: true, transport: 'http' };
  }
  return { ok: true, transport: 'stdio' };
}

function expandHeaderValue(value, env) {
  if (typeof value !== 'string') return { ok: true, value };
  let missing = false;
  const expanded = value.replace(/\$\{([^}]+)\}/g, (m, varName) => {
    if (!env || env[varName] === undefined) {
      missing = true;
      return m;
    }
    return String(env[varName]);
  });
  return missing ? { ok: false, value: null } : { ok: true, value: expanded };
}

function buildTransportSpec(config, env) {
  const validation = validateServerConfig('server', config);
  if (!validation.ok) return null;
  if (validation.transport === 'stdio') {
    return {
      type: 'stdio',
      command: config.command,
      args: Array.isArray(config.args) ? [...config.args] : [],
    };
  }
  const headers = {};
  const rawHeaders = (config && typeof config.headers === 'object' && config.headers) || {};
  for (const [key, value] of Object.entries(rawHeaders)) {
    const expanded = expandHeaderValue(value, env || {});
    if (!expanded.ok) return null;
    headers[key] = expanded.value;
  }
  return { type: 'streamable-http', url: config.url, headers };
}

function validateServerConfigs(servers) {
  const results = {};
  if (!servers || typeof servers !== 'object') return results;
  for (const [name, config] of Object.entries(servers)) {
    results[name] = validateServerConfig(name, config);
  }
  return results;
}

module.exports = {
  classifyServerConfig,
  validateServerConfig,
  buildTransportSpec,
  validateServerConfigs,
};
