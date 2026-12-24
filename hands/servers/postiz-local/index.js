#!/usr/bin/env node
// servers/postiz-local/index.js — postiz-local MCP server (US-FW-204)
//
// Capability-scoped MCP server: the Spokbot crew's direct line to Jesse's
// SELF-HOSTED Postiz instance (publisher.staynalive.com). It calls the
// instance's own backend routes — no Postiz cloud relay, no Postiz Public
// API in the path.
//
// Access control (fail closed), mirroring servers/finance:
//   MACF_ROLE must name a role in POSTIZ_LOCAL_ROLES (default "CMO" — the
//   Social Media Agent) and MACF_ROLE_TOKEN must match that role's entry.
//   Any other role -> the server refuses to start. This is the server-side
//   half of the per-role guardrail; grants (which roles load the server)
//   are the other half. Publishing is a high-impact capability, so the
//   gate is not optional.
//
// Credentials:
//   POSTIZ_LOCAL_TOKEN — the locally-issued bearer token for the instance
//   (issued by the instance's own local-auth patch; hash stored server-side,
//   revocable), resolved from the environment (Spokbot's secret store) at
//   spawn. The client errors clearly if it is unset — it never fabricates,
//   and there is no password-login fallback anywhere in this server.
//
// Audit:
//   Every tool call is appended as JSON to logs/postiz-local-audit.log with
//   tool name, argument KEYS (never values that could carry content or
//   credentials), outcome, and a short summary.
'use strict';

const fs = require('fs');
const path = require('path');
const { Server } = require('@modelcontextprotocol/sdk/server/index.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} = require('@modelcontextprotocol/sdk/types.js');
const { PostizClient } = require('./src/postizClient');

const HANDS_ROOT = path.resolve(__dirname, '..', '..');
const ROLE_TOKENS_FILE = path.join(HANDS_ROOT, '.role-tokens');
const AUDIT_LOG = path.join(HANDS_ROOT, 'logs', 'postiz-local-audit.log');

const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
};

// ─── Role gate (fail closed) ────────────────────────────────────────────────
function allowedRoles() {
  return (process.env.POSTIZ_LOCAL_ROLES || 'CMO')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
}

function checkRole() {
  const role = (process.env.MACF_ROLE || '').toUpperCase();
  const token = process.env.MACF_ROLE_TOKEN;
  const allowed = allowedRoles();
  if (!allowed.includes(role)) {
    console.error(
      `[postiz-local] REFUSED: MACF_ROLE must be one of ${allowed.join(', ')}`,
    );
    process.exit(2);
  }
  // Token source: env var MACF_<ROLE>_ROLE_TOKEN first (Railway/production),
  // then the 600-mode role-token file (local dev). Never commit the file.
  let expected = process.env[`MACF_${role}_ROLE_TOKEN`] || null;
  if (!expected) {
    try {
      const lines = fs.readFileSync(ROLE_TOKENS_FILE, 'utf8').split('\n');
      for (const line of lines) {
        const m = line.match(/^([A-Z0-9_]+)=(.+)$/);
        if (m && m[1] === role) expected = m[2].trim();
      }
    } catch (e) { /* missing file -> refuse */ }
  }
  if (!expected || !token || token !== expected) {
    console.error(`[postiz-local] REFUSED: invalid ${role} role token`);
    process.exit(2);
  }
  return role;
}

// ─── Audit log ──────────────────────────────────────────────────────────────
function audit(role, tool, argKeys, ok, summary) {
  const entry = {
    ts: new Date().toISOString(),
    server: 'postiz-local',
    role,
    tool,
    arg_keys: argKeys,
    ok,
    summary,
  };
  try {
    fs.mkdirSync(path.dirname(AUDIT_LOG), { recursive: true });
    fs.appendFileSync(AUDIT_LOG, JSON.stringify(entry) + '\n');
  } catch (e) { /* audit failure must not break the tool call */ }
}

// ─── Tools ──────────────────────────────────────────────────────────────────
const TOOLS = [
  {
    name: 'postiz_list_channels',
    description:
      "List the social channels (integrations) connected to Jesse's self-hosted Postiz instance.",
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'postiz_list_groups',
    description:
      'List the channel groups (customers) on the Postiz instance. Use a group id to scope post lists.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'postiz_list_posts',
    description:
      'List posts on the Postiz instance. state: all | scheduled | draft | published. ' +
      'Note the instance only lists non-published posts dated now or later — a draft whose ' +
      'date has passed will not appear here; read it with postiz_get_post instead.',
    inputSchema: {
      type: 'object',
      properties: {
        page: { type: 'number', description: 'Page index, default 0.' },
        limit: { type: 'number', description: 'Page size, default 100.' },
        state: {
          type: 'string',
          enum: ['all', 'scheduled', 'draft', 'published'],
          description: 'Filter by post state, default all.',
        },
        integrations: {
          type: 'string',
          description: 'Optional comma-separated channel (integration) ids to filter by.',
        },
        customer: { type: 'string', description: 'Optional group (customer) id to filter by.' },
      },
    },
  },
  {
    name: 'postiz_get_post',
    description:
      'Read one post back from the Postiz instance by its post id (the postId postiz_create_post returns). ' +
      'Works for drafts of any date, and the result carries the post group id. ' +
      'A deleted or unknown id errors with the instance 404.',
    inputSchema: {
      type: 'object',
      properties: {
        post_id: { type: 'string', description: 'Post id, from postiz_create_post or postiz_list_posts.' },
      },
      required: ['post_id'],
    },
  },
  {
    name: 'postiz_create_post',
    description:
      'Create a post on one channel of the Postiz instance. type "draft" saves a draft, ' +
      '"schedule" schedules it for the given ISO date, "now" publishes immediately. ' +
      'Publishing is high-impact: use "now" only when a human or a standing rule has approved the post.',
    inputSchema: {
      type: 'object',
      properties: {
        integration_id: { type: 'string', description: 'Channel (integration) id, from postiz_list_channels.' },
        content: { type: 'string', description: 'Post text.' },
        type: {
          type: 'string',
          enum: ['draft', 'schedule', 'now'],
          description: 'Default draft.',
        },
        date: {
          type: 'string',
          description: 'ISO datetime. Required for type "schedule"; defaults to now otherwise.',
        },
        images: {
          type: 'array',
          description:
            'Optional media records as returned by postiz_upload_media (objects with id/path), attached to the post.',
          items: { type: 'object' },
        },
        settings: {
          type: 'object',
          description: 'Optional per-channel settings object, passed through to the instance.',
        },
        short_link: {
          type: 'boolean',
          description:
            'Optional: shorten links in the post. The instance requires this field on create; defaults to false.',
        },
        tags: {
          type: 'array',
          description:
            'Optional post tags, passed through to the instance (array of {value, label} objects). The instance requires this field on create; defaults to [].',
          items: { type: 'object' },
        },
      },
      required: ['integration_id', 'content'],
    },
  },
  {
    name: 'postiz_upload_media',
    description:
      'Upload a media file (image or video) from a local file path to the Postiz instance media library. Returns the media record to pass as an image to postiz_create_post.',
    inputSchema: {
      type: 'object',
      properties: {
        file_path: { type: 'string', description: 'Absolute or relative path of the file to upload.' },
      },
      required: ['file_path'],
    },
  },
  {
    name: 'postiz_delete_post',
    description:
      'Delete a post (its whole post group) from the Postiz instance. Give post_id — the id ' +
      'postiz_create_post returns — and the tool resolves the group itself; or give a group id ' +
      'directly (as shown by postiz_list_posts or postiz_get_post). Deleting a group that matches ' +
      'nothing is an error, never a silent success.',
    inputSchema: {
      type: 'object',
      properties: {
        post_id: { type: 'string', description: 'Post id, from postiz_create_post. Resolved to its group before deleting.' },
        group: { type: 'string', description: 'Post group id. Use post_id instead when you have it.' },
      },
    },
  },
];

async function dispatch(client, name, args) {
  switch (name) {
    case 'postiz_list_channels':
      return client.listChannels();
    case 'postiz_list_groups':
      return client.listGroups();
    case 'postiz_list_posts':
      return client.listPosts({
        page: args.page,
        limit: args.limit,
        state: args.state,
        integrations: args.integrations,
        customer: args.customer,
      });
    case 'postiz_get_post':
      return client.getPost(args.post_id);
    case 'postiz_create_post':
      return client.createPost({
        type: args.type || 'draft',
        date: args.date,
        integrationId: args.integration_id,
        content: args.content,
        images: args.images || [],
        settings: args.settings || {},
        shortLink: args.short_link,
        tags: args.tags,
      });
    case 'postiz_upload_media': {
      const filePath = args.file_path;
      const data = fs.readFileSync(filePath);
      const filename = path.basename(filePath);
      const contentType =
        MIME_BY_EXT[path.extname(filename).toLowerCase()] || 'application/octet-stream';
      return client.uploadMedia({ data, filename, contentType });
    }
    case 'postiz_delete_post':
      if (args.post_id) return client.deletePostById(args.post_id);
      if (args.group) return client.deletePost(args.group);
      throw new Error('postiz_delete_post: post_id or group is required');
    default:
      throw new Error(`unknown tool: ${name}`);
  }
}

function summarize(name, result) {
  if (Array.isArray(result)) {
    if (result[0] && result[0].postId) return `post ${result[0].postId}`;
    return `${result.length} item(s)`;
  }
  if (result && typeof result === 'object') {
    if (result.group) return `group ${result.group}`;
    if (result.id) return `id ${result.id}`;
    if (Array.isArray(result.posts)) return `${result.posts.length} post(s)`;
  }
  return 'ok';
}

// ─── Worf gate (US-FW-207) ──────────────────────────────────────────────────
// This server acts on a credential (POSTIZ_LOCAL_TOKEN). Before it
// serves a single tool call, it asks Worf's private-data gate for a
// use-credential decision on that reference. Only an explicit allow
// lets startup continue: a deny, an escalation, or an unreachable gate
// refuses the start, exactly as fail-closed as the role gate above.
// The gate's own audit records the decision; the token value is never
// part of the request — the gate sees the reference name only.
async function checkGate(role) {
  const { WorfGateClient } = require('../worf-gate/src/gateClient');
  const gate = new WorfGateClient({
    serverPath: process.env.WORF_GATE_SERVER_PATH || undefined,
    auditPath: process.env.WORF_GATE_AUDIT_PATH || undefined,
    policyPath: process.env.WORF_GATE_POLICY_PATH || undefined,
  });
  try {
    const { proceed, decision } = await gate.gateAllows({
      requesterRole: role,
      dataRef: 'POSTIZ_LOCAL_TOKEN',
      dataClass: 'credentials',
      action: 'use-credential',
      purpose: 'postiz-local crew tool calls to the self-hosted Postiz instance',
      destination: 'internal',
    });
    if (!proceed) {
      console.error(
        `[postiz-local] REFUSED: Worf gate decision is ${decision.decision} (${decision.reason}) — the gate must allow credential use before this server starts`,
      );
      process.exit(2);
    }
  } finally {
    await gate.close().catch(() => {});
  }
}

async function main() {
  const role = checkRole();
  await checkGate(role);
  const client = new PostizClient({});
  const server = new Server(
    { name: 'postiz-local', version: '1.0.0' },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args = {} } = request.params;
    try {
      const result = await dispatch(client, name, args);
      audit(role, name, Object.keys(args), true, summarize(name, result));
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    } catch (err) {
      audit(role, name, Object.keys(args), false, String(err.message).slice(0, 200));
      return {
        content: [{ type: 'text', text: `Error: ${err.message}` }],
        isError: true,
      };
    }
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`[postiz-local] serving for role ${role}`);
}

main().catch((err) => {
  console.error('[postiz-local] fatal:', err.message);
  process.exit(1);
});
