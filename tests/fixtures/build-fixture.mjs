// Builds tests/fixtures/user-stories.fixture.json — the FRAMEWORK-COPY
// registry fixture used by the lint tests. It is generated from the
// pristine production baseline snapshot
// (~/workspace/spokbot-build/baseline-server/slack-agents/engine/.user-stories.json),
// which is never edited. The transformations are exactly the ones the
// F12 backfill prescribes, and each is enumerated here so the fixture's
// provenance is reproducible:
//
//   1. Step-B references (2026-11-18): the eight zero-test stories that
//      gained BDD+TDD in the framework tree (US-110, US-113, US-114,
//      US-116, US-117, US-119, US-122, US-123) get their feature/suite
//      paths; US-115 gains its BDD feature (its TDD ref already
//      existed). US-120 and US-121 stay empty — step-B findings: their
//      components are instance-side, absent from the framework tree.
//   2. US-112 / US-113 criterion repairs: each story carried one
//      criterion in compressed "Given …, Then …" form with no explicit
//      "When" (measured by US-FW-003's lint). The missing When clause
//      is inserted, wording otherwise unchanged. The PRODUCTION
//      registry gets this same repair at its first post-cutover edit;
//      until then only this fixture carries it.
//
// Usage: node tests/fixtures/build-fixture.mjs
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const baselinePath = path.join(os.homedir(),
  'workspace/spokbot-build/baseline-server/slack-agents/engine/.user-stories.json');
const outPath = path.join(import.meta.dirname, 'user-stories.fixture.json');

const data = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
const stories = Array.isArray(data) ? data : data.stories;
const byId = Object.fromEntries(stories.map(s => [s.id, s]));

const STEP_B_REFS = {
  'US-110': ['engine/features/us-110-weekly-content-batch.feature', 'engine/tests/us-110-content-batch.test.js'],
  'US-113': ['engine/features/us-113-social-publishing.feature', 'engine/tests/us-113-social-publishing.test.js'],
  'US-114': ['engine/features/us-114-seo-changes.feature', 'engine/tests/us-114-seo-changes.test.js'],
  'US-116': ['engine/features/us-116-capability-audit.feature', 'engine/tests/us-116-capability-audit.test.js'],
  'US-117': ['engine/features/us-117-dead-letter-inspection.feature', 'engine/tests/us-117-dead-letter.test.js'],
  'US-119': ['engine/features/us-119-finance-snapshot.feature', 'engine/tests/us-119-finance-snapshot.test.js'],
  'US-122': ['engine/features/us-122-demo-relay.feature', 'engine/tests/us-122-demo-relay.test.js'],
  'US-123': ['engine/features/us-123-watchdog-liveness.feature', 'engine/tests/us-123-watchdog-liveness.test.js'],
};
for (const [id, [bdd, tdd]] of Object.entries(STEP_B_REFS)) {
  byId[id].bdd_tests = [bdd];
  byId[id].tdd_tests = [tdd];
}
byId['US-115'].bdd_tests = ['engine/features/us-115-deliverables-counted-when-sent.feature'];

// Criterion repairs: insert the missing "When" clause, nothing else.
function repair(story, from, to) {
  const i = story.acceptance_criteria.indexOf(from);
  if (i === -1) throw new Error(`${story.id}: criterion to repair not found verbatim`);
  story.acceptance_criteria[i] = to;
}
repair(byId['US-112'],
  'Given a ledger write failure, Then the failure is loud in the run log and the prior ledger stays intact.',
  'Given a ledger write failure, When the write is attempted, Then the failure is loud in the run log and the prior ledger stays intact.');
repair(byId['US-113'],
  'Given no approval, Then nothing publishes.',
  'Given no approval, When the publish step runs, Then nothing publishes.');

const out = Array.isArray(data) ? stories : { ...data, stories };
fs.writeFileSync(outPath, JSON.stringify(out, null, 2) + '\n');
console.log(`wrote ${outPath}: ${stories.length} stories`);
