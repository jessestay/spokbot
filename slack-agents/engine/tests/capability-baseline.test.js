/**
 * capability-baseline.test.js — Jesse's order, Oct 24, 2026.
 *
 * Every MACF agent — present or future, listed in grants.json or not —
 * inherits the default capability baseline (the "just works out of the box"
 * toolset, modeled on what Claude Code / Cowork / Dispatch / Meta Muse /
 * Grok ship with). Role grants only ADD. Spend-capable, paid-generation,
 * and desktop-control servers stay gated behind explicit role entries.
 *
 * If this test fails, an agent is missing tools by default. That is a
 * defect in the platform, not a task for the agent.
 */

const fs = require('fs');
const path = require('path');

const GRANTS_PATH = path.join(__dirname, '..', '..', '..', 'hands', 'grants.json');
const { grantedServers, mcpBudgetFor } = require('../../utils/mcpTools');

const grants = JSON.parse(fs.readFileSync(GRANTS_PATH, 'utf8'));
const baseline = (grants.defaults && grants.defaults.baseline_servers) || [];

// The out-of-the-box productivity set every agent must have.
const REQUIRED_BASELINE = [
  'google-workspace', // Gmail, Drive, Docs, Sheets
  'tavily',           // web search / research
  'linkedin',         // professional network, jobs
  'canva',            // design
  'buffer',           // social scheduling
  'github',           // code and repos
  'n8n-mcp',          // automation
  'google-analytics', // analytics reads
  'youtube',          // video platform data
  'slack',            // team comms
  'x',                // social
  'figma',            // design files
  'google-tag-manager',
  'tiktok-research',
  'tiktok-strategy',
];

// Never in the baseline: spending, paid generation, desktop control,
// payment rails. These require Jesse's explicit per-tool decision and a
// role-level grant.
const GATED = [
  'stripe', 'meta-ads',
  'video-gen', 'heygen', 'elevenlabs', 'capcut',
  'desktop-agent', 'desktop-commander',
  'macf-finance',
  'finance-files', // role-token gated: answers only CEO/CFO/CTO tokens
];

// Every agent id the engine can run today.
const AGENT_IDS = [
  'ceo', 'execpm', 'cmo', 'cco', 'cfo', 'cro', 'cto', 'cuxo',
  'lawyer', 'jobcoach', 'facebook', 'hr',
];

describe('capability baseline (grants.json)', () => {
  test('defaults.baseline_servers covers the required out-of-the-box set', () => {
    for (const s of REQUIRED_BASELINE) {
      expect(baseline).toContain(s);
    }
  });

  test('no gated server leaks into the baseline', () => {
    for (const s of GATED) {
      expect(baseline).not.toContain(s);
    }
  });

  test('every baseline server is defined in grants.servers', () => {
    for (const s of baseline) {
      expect(grants.servers[s]).toBeDefined();
    }
  });

  test('tool-call budget floor is at least 24 for every agent', () => {
    for (const id of AGENT_IDS) {
      expect(mcpBudgetFor(id)).toBeGreaterThanOrEqual(24);
    }
  });
});

describe('baseline inheritance (utils/mcpTools.grantedServers)', () => {
  test.each(AGENT_IDS)('agent %s receives the full baseline', (id) => {
    const effective = grantedServers(id);
    for (const s of REQUIRED_BASELINE) {
      expect(effective).toContain(s);
    }
  });

  test('a future agent with no role entry still receives the baseline', () => {
    const effective = grantedServers('some-future-agent');
    for (const s of REQUIRED_BASELINE) {
      expect(effective).toContain(s);
    }
  });

  test('role grants add to the baseline rather than replacing it', () => {
    const cfo = grantedServers('cfo');
    expect(cfo).toContain('macf-finance'); // role-specific, gated
    for (const s of REQUIRED_BASELINE) expect(cfo).toContain(s);
  });

  test('no agent id means no tools (fail-closed for anonymous paths)', () => {
    expect(grantedServers(null)).toEqual([]);
    expect(grantedServers(undefined)).toEqual([]);
  });
});
