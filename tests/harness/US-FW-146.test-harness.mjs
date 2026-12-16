// US-FW-146 — criterion-evidence harness (Dec 15, 2026 beta-readiness backlog batch, Captain's Log card 2776).
// Every check names an artifact the story itself pins: a one-pager PDF deployed under site/press/.
// RED by design until the evidence lands — never a faked pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
test('press one-pager PDF exists under site/press/', () => { const dir = path.join(ROOT, 'site', 'press'); const pdfs = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.toLowerCase().endsWith('.pdf')) : []; assert.ok(pdfs.length > 0, 'missing: no PDF exists under site/press/ — the one-pager is page-only'); });
