/**
 * rename migration (US-FW-095 / US-175, retire the MACF name from
 * functional identifiers).
 *
 * Jesse's direction (Dec 9, 2026, 08:18 MST): "MACF should no
 * longer be used and be replaced by SpokBot everywhere." Class A
 * (every reader-facing mention) was swept the same day. Class B —
 * identifiers other code resolves — renames only through the
 * staged migration this suite pins.
 *
 * Written tests-first (Jesse's Nov 20 BDD/TDD rule).
 *
 * RM-a is the inventory guard (AC1, AC9): it walks the tree and
 * fails on any MACF/macf occurrence that is neither a classified
 * Class B identifier nor a recorded historical exception. It is
 * GREEN by design the day it lands — it is the guard that keeps
 * Class A from regressing while Class B waits for its window —
 * and it stays in the suite until AC9 empties its allowlist.
 *
 * RM-b/RM-c/RM-d are RED until slack-agents/utils/identifierCompat.js
 * lands with: resolveEnv(name, env) / resolveAlias(name) /
 * contractMarkers(). They require the module lazily so the guard
 * above can run before the module exists.
 *
 * RM-a inventory guard: every remaining occurrence is classified (AC1).
 * RM-b env resolution prefers SPOKBOT_, falls back to MACF_ (AC2).
 * RM-c alias resolution maps spokbot-* to the registered macf-* (AC3).
 * RM-d the contract parser accepts both marker generations (AC7).
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..', '..');

// Files that name the legacy identifiers by design: the migration's
// own story, feature, and this suite.
const SELF_FILES = new Set([
  'stories/US-FW-095-macf-identifier-rename-migration.md',
  'slack-agents/engine/features/us-175-rename-migration.feature',
  'slack-agents/engine/tests/rename-migration.test.js',
]);

// Recorded historical exceptions (US-FW-095): never renamed.
// Verbatim quotes, a recorded payload fixture, a generated unit
// inventory, and self-generated test data.
const HISTORICAL_FILES = new Set([
  'tests/fixtures/directive-payload.json',
  'supervision/UNITS.txt',
]);
const HISTORICAL_LINE_PATTERNS = [
  /MACF PDF TOOL TEST/, // kernel-p2-tools: written and read back by the same test
  /baked into the MACF/, // sprintDemo.js/.test.js: verbatim Jesse quote
  /should be built into the MACF/, // ticket-triage.test.js: verbatim Jesse quote, one line
  /\/\/ the MACF\."/, // ticket-triage.js: the same quote, wrapped across lines
  /part of the MACF should have detected/, // vikunja-supervision.feature: verbatim Jesse quote
  /should be part of the MACF/, // vikunja-supervision.test.js: the same quote, wrapped
  /Check MACF project \(2\)/, // sprintDemo: the Vikunja project name, as quoted
  /\(MACF\), missing project 16 \(Revenue Sprint\)/, // sprintDemo.test.js: incident record
  /home is the MACF operations tree/, // COVERAGE-MAP: the legacy operations tree keeps its on-disk name; the guard story lives in that tree's own store
  /\| US-FW-095 \| Retire the MACF name/, // COVERAGE-MAP row for the migration itself: names the retired name by design, like the story doc in SELF_FILES
  /still carries the retired MACF name/, // fixture US-175 title: the migration story's own registry entry names what it retires
  /classified Class B identifier from the inventory above/, // fixture US-175 AC1: the guard's own criterion, carried in the registry
  /only then is the MACF fallback removed/, // fixture US-175 env-class criterion: the migration's own record
  /only remaining MACF\/macf occurrences in the tree are the recorded historical exceptions/, // fixture US-175 AC9: the guard's own end-state criterion
];

// Class B line shapes (US-FW-095 inventory classes 1-8): the
// Vikunja project name and the schedule job titles.
const CLASS_B_LINE_PATTERNS = [
  /\/\/ MACF, Revenue Sprint/, // PROJECTS = [2, 16] — project 2 is named MACF
  /the MACF board/, // workEngine: the same project's board
  /"MACF engine watchdog"/, // schedules.json job title (class 8)
  /"MACF self-healer"/, // schedules.json job title (class 8)
  /project still carries its pre-rename name, MACF/, // VIKUNJA_RUNBOOK note
];

// Token shapes that are Class B identifiers wherever they appear:
// env vars and role tokens (class 1), the contract marker (7),
// macf-* aliases/services/servers/hosts (2, 3, 4, 9), and any
// path or session token carrying macf with a separator (5, 7).
const CLASS_B_TOKEN_PATTERNS = [
  /MACF_[A-Z0-9_]+/g,
  /\bMACF[A-Z][A-Z0-9_]*\b/g, // the concatenated env-var spelling (MACFSTATEDIR in the US-175 criteria, class 1)
  /MACF_<[^>]+>[A-Z0-9_]*/g, // MACF_<ROLE>_ROLE_TOKEN template form
  /MACF_\$\{[^}]+\}[A-Z0-9_]*/g, // MACF_${role}_ROLE_TOKEN template form
  /MACF_\*/g, // the MACF_* family, referenced as a family
  /MACF-CONTRACT/g,
  /SPOKBOT-CONTRACT/g,
  /\w*MACF-[A-Za-z0-9-]+/g, // Cloudflared-MACF-LLM-style unit labels
  /macf-[a-z0-9-]+/g,
  /[A-Za-z0-9_~.]*macf[A-Za-z0-9_./:-]*/g,
];

// The macf OS user (class 6) is referenced throughout HATCHET.md
// in backticks and runuser lines; no other macf prose lives there.
const OS_USER_FILES = new Set(['slack-agents/engine/HATCHET.md']);

// Code files whose only MACF is a variable named for the tree
// path (class 5): supervision/checks/backup.py's MACF constant.
const CODE_IDENTIFIER_FILES = new Set(['supervision/checks/backup.py']);

const SKIP_DIRS = new Set(['node_modules', '.git']);
const BINARY_EXTS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.pdf', '.zip', '.ico', '.woff', '.woff2']);

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (!BINARY_EXTS.has(path.extname(entry.name))) yield full;
  }
}

function unclassifiedLines() {
  const bad = [];
  for (const full of walk(ROOT)) {
    const rel = path.relative(ROOT, full).split(path.sep).join('/');
    if (SELF_FILES.has(rel) || HISTORICAL_FILES.has(rel)) continue;
    let text;
    try { text = fs.readFileSync(full, 'utf8'); } catch { continue; }
    const lines = text.split('\n');
    lines.forEach((line, i) => {
      if (!/macf/i.test(line)) return;
      if (OS_USER_FILES.has(rel)) return;
      if (CODE_IDENTIFIER_FILES.has(rel)) return;
      if (HISTORICAL_LINE_PATTERNS.some((re) => re.test(line))) return;
      if (CLASS_B_LINE_PATTERNS.some((re) => re.test(line))) return;
      let rest = line;
      for (const re of CLASS_B_TOKEN_PATTERNS) rest = rest.replace(re, '');
      if (/macf/i.test(rest)) bad.push(`${rel}:${i + 1}: ${line.trim()}`);
    });
  }
  return bad;
}

describe('rename migration (US-FW-095 / US-175)', () => {
  test('RM-a inventory guard: every remaining MACF/macf occurrence is classified Class B or a recorded exception', () => {
    const bad = unclassifiedLines();
    expect(bad).toEqual([]);
  });

  test('RM-b env resolution prefers SPOKBOT_ and falls back to MACF_', () => {
    const { resolveEnv } = require('../../utils/identifierCompat');
    expect(resolveEnv('STATE_DIR', { MACF_STATE_DIR: '/legacy' })).toBe('/legacy');
    expect(resolveEnv('STATE_DIR', { MACF_STATE_DIR: '/legacy', SPOKBOT_STATE_DIR: '/new' })).toBe('/new');
    expect(resolveEnv('STATE_DIR', {})).toBeUndefined();
  });

  test('RM-c alias resolution maps spokbot-* to the registered macf-* alias and passes other names through', () => {
    const { resolveAlias } = require('../../utils/identifierCompat');
    expect(resolveAlias('spokbot-smart-paid')).toBe('macf-smart-paid');
    expect(resolveAlias('spokbot-local')).toBe('macf-local');
    expect(resolveAlias('claude-sonnet-4-5')).toBe('claude-sonnet-4-5');
  });

  test('RM-d the contract parser accepts both marker generations', () => {
    const { contractMarkers } = require('../../utils/identifierCompat');
    expect(contractMarkers()).toEqual(expect.arrayContaining(['SPOKBOT-CONTRACT', 'MACF-CONTRACT']));
  });
});
