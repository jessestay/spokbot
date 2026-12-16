// US-FW-156 — criterion-evidence harness (Dec 15, 2026 beta-readiness backlog batch, Captain's Log card 2776).
// Every check names evidence the story itself pins: the fixture-resolution record for the MCP connectivity suites.
// RED by design until the evidence lands — never a faked pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
test('verification record exists: docs/launch-verification/US-FW-156-mcp-checkout-fixture.md', () => { assert.ok(exists('docs/launch-verification/US-FW-156-mcp-checkout-fixture.md'), 'missing: docs/launch-verification/US-FW-156-mcp-checkout-fixture.md — the connectivity suites still fail on a missing hands/grants.json in a framework-only checkout'); });
