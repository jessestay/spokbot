// US-FW-151 — criterion-evidence harness (Dec 15, 2026 beta-readiness backlog batch, Captain's Log card 2776).
// Every check names evidence the story itself pins: the generated story registry file, carrying the staged IDs.
// RED by design until the evidence lands — never a faked pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
test('generated story registry exists: slack-agents/engine/.user-stories.json', () => { assert.ok(exists('slack-agents/engine/.user-stories.json'), 'missing: the generated registry file does not exist in this tree — the staged entries were never inserted'); });test('registry carries the staged IDs US-129 and US-219', () => { const p = path.join(ROOT, 'slack-agents', 'engine', '.user-stories.json'); if (!fs.existsSync(p)) assert.fail('registry file missing — staged insertion has not run'); const text = fs.readFileSync(p, 'utf8'); assert.ok(text.includes('US-129'), 'US-129 not found in the registry — the US-124..129 staged block is not inserted'); assert.ok(text.includes('US-219'), 'US-219 not found in the registry — the US-211..219 staged block is not inserted'); });
