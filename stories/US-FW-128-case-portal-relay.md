# US-FW-128 — Official-portal relay: read the actual contents, relay what the owner needs

**Story:** As a Spokbot owner, I want official-portal items opened and read, with their actual contents relayed to me, so that I never get a notice reported as if it were the document, an invented deadline, or an assertion in my name built on a fact nobody verified.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-208-portal-relay.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-128.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-128.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/portal-relay.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/portalRelay.js`
lands. The contract the tests pin:

- `relayContents({ notice, contents })` never relays a
  notice as the document's contents: when `contents` is
  null (the item exists but was not read), it returns
  `{ relayed: false, reason: 'contents_unread' }`. When
  the contents were read — shaped
  `{ title, actionNeeded, dueDate }` — it returns
  `{ relayed: true, summary }` where the summary carries
  the title and what the owner needs to see (the
  `actionNeeded`) from the contents themselves.
- A summary never invents a deadline: the summary's
  `dueDate` is the date the contents themselves state,
  and contents carrying no date produce a summary with
  `dueDate: null`.
- `checkAssertion({ claim, evidence })` gates assertions
  about a third party (for example that a rule was
  violated): it returns
  `{ allowed: false, reason: 'unverified_fact' }` when
  evidence is missing, and likewise when the evidence does
  not establish the fact or contradicts the claim; it
  returns `{ allowed: true }` only with evidence shaped
  `{ verified: true, supportsClaim: true }` that
  establishes the fact. A message in the owner's name
  never asserts what was not checked.

**Background:** Jesse's Dec 11, 2026 capability-parity
order: Spokbot must eventually do everything the Muse
operation manages for its owner, and do it better. Today
the Muse operation works the owner's official portals —
family-court and case portals among them — by signing in,
reading the actual contents of every new item, and
relaying what the owner needs to see, never reporting an
item as "contents in the portal only"; and when it drafts
a message in the owner's name it verifies the underlying
fact before asserting anything about a third party, after
a Dec 2026 incident where an unverified assertion had to
be corrected on the record. Spokbot has no portal-relay
discipline today: nothing in this tree refuses to relay an
unread item, forbids an invented deadline, or gates an
assertion on verified evidence. This story is only that
relay-and-assertion layer. Signing in to a portal and
reading its items follow in the same fix loop.

**Acceptance criteria:**

1. Given a portal notice whose contents were not read, When the relay is attempted, Then nothing is relayed and the reason is `contents_unread` — a notice is never relayed as the document's contents.
2. Given portal contents that were read, When the relay is attempted, Then the contents are relayed with a summary naming the item and what the owner needs to see.
3. Given read contents that state a date or deadline, When the relay is attempted, Then the summary carries exactly that date.
4. Given read contents that state no date, When the relay is attempted, Then the summary carries `dueDate: null` — no deadline is invented.
5. Given an assertion about a third party with no evidence behind it, When the assertion is checked, Then it is blocked with the reason `unverified_fact`.
6. Given an assertion whose evidence does not establish the fact, or contradicts the claim, When the assertion is checked, Then it is blocked with the reason `unverified_fact`.
7. Given an assertion backed by verified evidence that supports the claim, When the assertion is checked, Then it is allowed.

**Definition of Success:** Spokbot relays portal items only from contents it actually read — an unread item returns `contents_unread`, a summary carries a date only when the contents state one, and no message in the owner's name asserts a fact about a third party unless verified supporting evidence establishes it.

## Tracking

- GitHub: `stories/US-FW-128-case-portal-relay.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1978, "P7 - Build the Spokbot capability-parity backlog" (Captain's Log project 45) is the execution record of record for this parity story, under program card 1971; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1978 (P7 - Build the Spokbot capability-parity backlog, project 45), under program card 1971 (Spokbot Gate 3 and persona testing) — program-level coverage; this rollout is card 2285.
