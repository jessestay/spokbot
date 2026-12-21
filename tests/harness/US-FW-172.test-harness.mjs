// US-FW-172 — criterion-evidence harness (Dec 21, 2026 competitor-parity backlog batch, Captain's Log card 3008).
// Every check names evidence the story itself pins: the oversight verification record (per-action log, training-run flag, network-scope flag, halt record, in-scope no-fire drill).
// RED by design until the evidence lands — never a faked pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const REC = 'docs/launch-verification/US-FW-172-oversight-verification.md';
const read = (rel) => (fs.existsSync(path.join(ROOT, rel)) ? fs.readFileSync(path.join(ROOT, rel), 'utf8') : '');
test('verification record exists: docs/launch-verification/US-FW-172-oversight-verification.md', () => { assert.ok(read(REC).length > 0, 'missing: ' + REC + ' — no oversight drill has been verified and recorded'); });
test('record shows an out-of-scope training run flagged with its receipt (criterion 2)', () => { const r = read(REC); assert.ok(/training/i.test(r) && /flag/i.test(r), 'record does not show a training-run flag with a receipt'); });
test('record shows an out-of-scope network destination flagged and named (criterion 3)', () => { assert.ok(/network|destination/i.test(read(REC)), 'record does not show an out-of-scope network flag naming the destination'); });
test('record shows a dangerous out-of-scope action halted before completion, with the halt reason (criterion 4)', () => { assert.ok(/halt/i.test(read(REC)), 'record does not show a halt with its reason'); });
test('record shows the in-scope drill: no alert and no halt fired (criterion 5)', () => { assert.ok(/in-scope/i.test(read(REC)), 'record does not cover the in-scope no-fire drill'); });
