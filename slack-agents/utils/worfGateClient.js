// utils/worfGateClient.js — the crew-side client for Worf's gate
// (US-FW-207). One contract, two homes: this module wraps the hands-side
// client (hands/servers/worf-gate/src/gateClient.js) so crew agents and
// hands exhibit exactly the same fail-closed behavior.
//
//   const { gateAllows } = require('../utils/worfGateClient');
//   const { proceed, decision } = await gateAllows({
//     requesterRole: 'cmo', dataRef: 'POSTIZ_LOCAL_TOKEN',
//     dataClass: 'credentials', action: 'use-credential',
//     purpose: '…', destination: 'internal',
//   });
//   if (!proceed) { /* stop; decision.reason says why */ }
//
// Proceed exists ONLY on an explicit allow from a reachable gate.
// Deny, redact, escalate, unreachable, timed-out, and malformed answers
// are all refusals. There is no bypass switch.
'use strict';

const path = require('path');
const { WorfGateClient } = require(path.join(
  __dirname, '..', '..', 'hands', 'servers', 'worf-gate', 'src', 'gateClient.js',
));

async function requestGateDecision(request, options = {}) {
  const client = new WorfGateClient(options);
  try {
    return await client.decide(request);
  } finally {
    await client.close().catch(() => {});
  }
}

async function gateAllows(request, options = {}) {
  const client = new WorfGateClient(options);
  try {
    return await client.gateAllows(request);
  } finally {
    await client.close().catch(() => {});
  }
}

module.exports = { requestGateDecision, gateAllows, WorfGateClient };
