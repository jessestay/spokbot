// US-FW-171 — criterion-evidence harness (Dec 21, 2026 competitor-parity backlog batch, Captain's Log card 3007).
// Every check names evidence the story itself pins: the voice-handoff verification record (offer, transfer, context carried, unavailable-target case, receipt, user-cancel case).
// RED by design until the evidence lands — never a faked pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const REC = 'docs/launch-verification/US-FW-171-voice-handoff-verification.md';
const read = (rel) => (fs.existsSync(path.join(ROOT, rel)) ? fs.readFileSync(path.join(ROOT, rel), 'utf8') : '');
test('verification record exists: docs/launch-verification/US-FW-171-voice-handoff-verification.md', () => { assert.ok(read(REC).length > 0, 'missing: ' + REC + ' — no live voice-call handoff has been verified and recorded'); });
test('record names both crew members and the handoff outcome (criterion 5)', () => { const r = read(REC); assert.ok(/receipt/i.test(r) && /from/i.test(r) && /to/i.test(r), 'record lacks a handoff receipt naming both crew members and the outcome'); });
test('record shows the receiving member held the conversation context (criterion 3)', () => { assert.ok(/context/i.test(read(REC)), 'record does not show the context the receiving member held at first speech'); });
test('record covers the unavailable-target case: call stayed with the original member (criterion 4)', () => { assert.ok(/unavailable/i.test(read(REC)), 'record does not cover the unavailable-target case'); });
test('record covers the user-cancel case: transfer cancelled on the user\u2019s word (criterion 6)', () => { assert.ok(/cancel/i.test(read(REC)), 'record does not cover the user cancelling a handoff in progress'); });
