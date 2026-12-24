#!/usr/bin/env node
// servers/worf-gate/index.js — Worf's private-data gate (US-FW-206)
//
// The enforced form of Jesse's rule (Dec 23, 2026, 20:40 MST): "All
// private data in Spokbot should go through worf first before deciding
// what to do with it."
//
// Any crew component may spawn this server and ask for a decision; the
// gate holds no data and no values — callers pass a reference name, a
// data class, an action, a purpose, and a destination, and receive one
// decision (allow / redact / deny / escalate) with a reason. Every
// decision is written to the audit log BEFORE it is returned, and an
// unwritable audit turns the decision into a deny: a decision that
// cannot be recorded is not made.
//
// Access model: spawning this stdio server is the trust boundary (the
// same local-process model the other hands run under). The requester
// role is claimed in the request and recorded in the audit exactly as
// claimed — a claimed role is not proof, and the gate is documented
// that way (US-FW-208); owner-only classes never allow on a bare
// claim. Decisions come from policy.json, which Worf enforces and
// never edits.
'use strict';

const { Server } = require('@modelcontextprotocol/sdk/server/index.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} = require('@modelcontextprotocol/sdk/types.js');
const { loadPolicy, decide, createAuditor } = require('./src/gateCore');

const TOOLS = [
  {
    name: 'worf_decide',
    description:
      'Ask Worf\'s gate for a decision BEFORE processing private data. Pass metadata only — ' +
      'a reference name (never the value), the data class, the action, a purpose, and a ' +
      'destination. Returns allow / redact / deny / escalate with a reason. No decision from ' +
      'the gate means do not proceed.',
    inputSchema: {
      type: 'object',
      properties: {
        requesterRole: { type: 'string', description: 'Your crew role (agent id or MACF role name).' },
        dataRef: { type: 'string', description: 'Reference NAME for the data — never the value itself.' },
        dataClass: {
          type: 'string',
          enum: ['credentials', 'banking', 'tax-ids', 'health', 'personal-identifiers',
            'private-communications', 'business-confidential', 'public'],
          description: 'The data class, from the gate policy.',
        },
        action: {
          type: 'string',
          enum: ['read', 'store', 'forward', 'publish', 'use-credential', 'delete'],
        },
        purpose: { type: 'string', description: 'Why the data is being processed. Required; never audited verbatim.' },
        destination: {
          type: 'string',
          enum: ['internal', 'external', 'public'],
          description: 'Where the data would go. Default internal.',
        },
        ownerDirective: {
          type: 'boolean',
          description: 'Worf only: the request rides a flagged owner directive (owner-only classes).',
        },
      },
      required: ['requesterRole', 'dataRef', 'dataClass', 'action', 'purpose'],
    },
  },
  {
    name: 'worf_policy',
    description:
      'Read the gate policy metadata: data classes, owner-only classes, actions, destinations, and the policy version decisions are made under.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'worf_audit_recent',
    description:
      'Read the most recent gate audit entries (metadata only — the audit never contains values or purpose text).',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'How many entries, default 20.' },
      },
    },
  },
];

async function main() {
  const policy = loadPolicy();
  const auditor = createAuditor({});
  const server = new Server(
    { name: 'worf-gate', version: '1.0.0' },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args = {} } = request.params;
    try {
      let result;
      if (name === 'worf_decide') {
        let decision = decide(args, policy);
        // Audit before answering; an unrecorded decision is not made.
        if (!auditor.record(args, decision)) {
          decision = {
            ...decision,
            decision: 'deny',
            reason: 'audit_unavailable',
          };
        }
        result = decision;
      } else if (name === 'worf_policy') {
        result = {
          version: policy.version,
          classes: policy.classes,
          ownerOnlyClasses: policy.ownerOnlyClasses,
          actions: policy.actions,
          destinations: policy.destinations,
        };
      } else if (name === 'worf_audit_recent') {
        result = { entries: auditor.readRecent(args.limit || 20) };
      } else {
        throw new Error(`unknown tool: ${name}`);
      }
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (err) {
      return {
        content: [{ type: 'text', text: `Error: ${err.message}` }],
        isError: true,
      };
    }
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error(`[worf-gate] fatal: ${err.message}`);
  process.exit(1);
});
