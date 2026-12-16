// US-FW-153 — criterion-evidence harness (Dec 15, 2026 beta-readiness backlog batch, Captain's Log card 2776).
// Every check names evidence the story itself pins: the demo video claim-by-claim verification record. Blocked by Gate 3 by design.
// RED by design until the evidence lands — never a faked pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
test('verification record exists: docs/launch-verification/US-FW-153-demo-video.md', () => { assert.ok(exists('docs/launch-verification/US-FW-153-demo-video.md'), 'missing: docs/launch-verification/US-FW-153-demo-video.md — no demo has been recorded against a passing product (Gate 3 has not passed)'); });
