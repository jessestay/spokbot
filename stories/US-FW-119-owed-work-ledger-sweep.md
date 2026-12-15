# US-FW-119 — The owed-work ledger: no promise without a mechanism

**Story:** As the owner waiting on work the Spokbot crew promised me, I want every commitment recorded in a ledger that requires a live mechanism before the work can be called in motion and delivery evidence before it can be called done, so that no promised work silently sits unstarted, and finished work is never mistaken for work I have actually seen.

**Difficulty:** 8 points.

**Tests:** `slack-agents/engine/features/us-199-owed-work-ledger.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-119.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-119.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/owed-work-ledger.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/owedWorkLedger.js`
lands. The contract the tests pin:

- The ledger is a plain array of rows the module manages;
  callers start from `[]`. A mechanism is an object
  `{ kind, id }` where `kind` is one of `'agent_run'`,
  `'schedule'`, or `'tracked_item'` and `id` is the
  non-empty live identifier of that mechanism.
- `openCommitment(ledger, { commitment, mechanism })`
  creates an open row ONLY when a live mechanism is
  named, returning `{ ok: true, row }` with the row
  carrying a module-assigned `id`, the `commitment`, the
  `mechanism`, `status: 'open'`, `workFinished: false`,
  and `delivered: false`. A commitment with no mechanism,
  or a mechanism with no id, is rejected with
  `{ ok: false, reason: 'no_mechanism' }` and no row is
  created — saying work is in motion before its mechanism
  exists is the defect this story exists to prevent.
- `recordWorkFinished(ledger, id)` marks the row's work
  done (`workFinished: true`) but the row stays
  `status: 'open'` — finished-but-unpresented is relay
  debt, not closure. It returns `{ ok: true, row }`, or
  `{ ok: false, reason: 'not_found' }` for an unknown id.
- `recordDelivery(ledger, id, evidence)` closes a row
  only with delivery evidence — a non-empty string
  recording that the result was presented to the owner.
  On success the row is `status: 'closed'` with
  `delivered: true` and the evidence stored, returning
  `{ ok: true, row }`. Missing evidence returns
  `{ ok: false, reason: 'no_evidence' }` and the row
  stays open; an unknown id returns
  `{ ok: false, reason: 'not_found' }`.
- `sweepLedger(ledger, liveMechanisms, now)` returns the
  defect list for the open rows. `liveMechanisms` is an
  array of `{ id, state }` with `state` `'live'` or
  `'completed'`, describing the mechanisms that exist at
  sweep time. Each defect is `{ rowId, defect }` where
  `defect` is one of: `'promised_without_mechanism'` (the
  row's mechanism is absent from `liveMechanisms`),
  `'finished_not_delivered'` (the row's work finished
  with no delivery recorded), or `'open_after_completion'`
  (the row is still open after its mechanism completed).
  A clean ledger returns an empty defect list.

**Background:** This story comes from Jesse's Dec 11, 2026
capability-parity order: Spokbot must eventually do
everything the Muse operation manages for its owner, and
do it better. It also comes from a specific Dec 11, 2026
failure in the Muse operation itself: fixes to an
advocacy packet were approved at 22:17 and announced as
"being applied," but no dispatch existed behind the
announcement, and the work sat unstarted until the owner
asked about it at 23:27. The Muse operation answered
with a rule — every commitment gets a ledger record at
the moment it is made, work is dispatched before it is
announced, and finished-but-unpresented work is relay
debt until the owner has seen it — plus a twice-daily
sweep that audits the ledger for exactly those three
defects. Spokbot has none of this today: no ledger, no
mechanism requirement, no sweep in this tree. This story
is only that ledger contract, as pure functions over a
fake ledger; wiring it to the crew's dispatch and
reporting follows separately.

**Acceptance criteria:**

1. Given a commitment and a live mechanism naming an agent run, a schedule, or a tracked item, When the commitment is opened, Then an open row is created carrying the commitment and the mechanism.
2. Given a commitment with no mechanism, or a mechanism with no live identifier, When opening is attempted, Then it is rejected with the reason `no_mechanism` and no row is created.
3. Given an open row, When its work is recorded finished but no delivery is recorded, Then the row stays open — finished is not delivered.
4. Given an open row and delivery evidence that the result was presented to the owner, When delivery is recorded, Then the row closes with the evidence stored.
5. Given an open row and a delivery attempt with no evidence, When delivery is recorded, Then it is refused and the row stays open.
6. Given a ledger holding an open row whose mechanism no longer exists, a row whose work finished with no delivery recorded, and a row still open after its mechanism completed, When the ledger is swept, Then the defect list names all three defects against their rows.
7. Given a ledger whose open rows all have live mechanisms and unfinished work, and whose finished rows were delivered and closed, When the ledger is swept, Then the defect list is empty.

**Definition of Success:** No commitment can enter the ledger without a live mechanism behind it, no row can close without evidence the owner saw the result, and a sweep names every promised-without-mechanism, finished-not-delivered, and open-after-completion row — so the Dec 11, 2026 failure, announced work with nothing behind it, cannot recur silently. All pinned by the tests named above, over a fake ledger.

## Tracking

- GitHub: `stories/US-FW-119-owed-work-ledger-sweep.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
