// US-FW-149 — criterion-evidence harness (Dec 15, 2026 beta-readiness backlog batch, Captain's Log card 2776).
// Every check names evidence the story itself pins: the star-ask settlement record, and the ask itself in the README top section.
// RED by design until the evidence lands — never a faked pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
test('verification record exists: docs/launch-verification/US-FW-149-readme-star-ask.md', () => { assert.ok(exists('docs/launch-verification/US-FW-149-readme-star-ask.md'), 'missing: docs/launch-verification/US-FW-149-readme-star-ask.md — the runbook-vs-growth-process conflict (G4) is unsettled'); });
test('README carries a star ask', () => { const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8'); assert.ok(/⭐|star (this|the|our) repo/i.test(readme), 'no star ask found in README.md — the growth process gap G4 stands until the settlement ships it'); });
