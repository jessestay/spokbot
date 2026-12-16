// US-FW-152 — criterion-evidence harness (Dec 15, 2026 beta-readiness backlog batch, Captain's Log card 2776).
// Every check names evidence the story itself pins: the outreach tracker completion record (owner and date on every launch-week row).
// RED by design until the evidence lands — never a faked pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
test('verification record exists: docs/launch-verification/US-FW-152-outreach-tracker.md', () => { assert.ok(exists('docs/launch-verification/US-FW-152-outreach-tracker.md'), 'missing: docs/launch-verification/US-FW-152-outreach-tracker.md — tracker owners and pitch dates are still blank'); });
