// US-FW-143 — criterion-evidence harness (Dec 15, 2026 beta-readiness backlog batch, Captain's Log card 2776).
// Every check names evidence the story itself pins: the SP-G1 waitlist audience measurement record (tag counts and conversion, dated, test rows excluded).
// RED by design until the evidence lands — never a faked pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
test('verification record exists: docs/launch-verification/US-FW-143-waitlist-audience.md', () => { assert.ok(exists('docs/launch-verification/US-FW-143-waitlist-audience.md'), 'missing: docs/launch-verification/US-FW-143-waitlist-audience.md — SP-G1 has not fired and no audience measurement exists'); });
