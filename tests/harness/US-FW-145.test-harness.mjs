// US-FW-145 — criterion-evidence harness (Dec 15, 2026 beta-readiness backlog batch, Captain's Log card 2776).
// Every check names evidence the story itself pins: the finance MCP server diagnosis and fix record (escape analysis plus regression lock-in).
// RED by design until the evidence lands — never a faked pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
test('verification record exists: docs/launch-verification/US-FW-145-finance-mcp-fix.md', () => { assert.ok(exists('docs/launch-verification/US-FW-145-finance-mcp-fix.md'), 'missing: docs/launch-verification/US-FW-145-finance-mcp-fix.md — the finance MCP server defect is undiagnosed; the capability audit still reads it red'); });
