// US-FW-138 — criterion-evidence harness (Dec 15, 2026 story-completeness rollout, Captain's Log card 2285).
// Every check names a release artifact the story itself pins. All checks
// are RED by design until the release-engineering artifacts land in the
// tree — as of Dec 15, 2026 none of them exist. Never a faked pass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
test('release artifact exists: CHANGELOG.md', () => { assert.ok(exists('CHANGELOG.md'), 'missing: CHANGELOG.md — no changelog exists in the framework tree'); });
test('release artifact exists: CONTRIBUTING.md', () => { assert.ok(exists('CONTRIBUTING.md'), 'missing: CONTRIBUTING.md — no contributor guide exists in the framework tree'); });
test('release artifact exists: VERSION file', () => { assert.ok(exists('VERSION') || exists('version.txt'), 'missing: no version file exists in the framework tree'); });
