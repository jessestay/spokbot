# US-FW-041 — A directive reply may only claim work its receipts prove

**Story:** As the operator of a Spokbot instance, I want a
directive's final reply checked against the run's own tool
receipts before it is posted — claims of tool work with no
matching successful receipt are corrected by one grounded
regeneration, or replaced by a plain factual completion line
built from the receipts — so that the channel never hears
"verified by reading it back" for a read-back that never
happened, and the receipt ledger stays the single ground truth
for what the team says it did.

**Difficulty:** 3 points.

**Acceptance criteria:**

1. Given a reply claiming "verified by reading the file back"
   over a run whose receipts hold webFetch + fileWrite but no
   fileRead (the battery B shape), When the reply is checked
   against the receipts, Then the unreceipted claim is flagged
   with the missing tool family.
2. Given a reply whose claims match successful receipts (the
   battery A shape: fileWrite + fileRead behind "wrote the
   specified line … and verified its contents"), When the reply
   is checked, Then it posts exactly as the agent wrote it.
3. Given a run that needs the fallback completion line, When the
   line is built, Then it is built only from successful receipts
   (tool + artifact refs) and claims nothing else; Given a run
   with no successful receipts, Then the line says so.
4. Given finalize with an injected regenerator that returns a
   grounded rewrite, When finalize runs, Then the rewrite is
   posted; Given a regenerator that returns still-ungrounded
   text or throws, Then the factual fallback line is posted
   instead and the directive still completes.
5. Given `MACF_REPLY_GROUNDING=off`, When a reply is finalized,
   Then the pre-grounding behavior is restored exactly.

## Tests

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-041.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-041.test-harness.mjs`.

`slack-agents/engine/tests/reply-grounding.test.js`
(jest) — pins the contract for
`slack-agents/utils/replyGrounding.js` and its hook in
`engine/directiveFinalize.js` (`finalizeDelegation`):

- an unreceipted claim is caught: the battery B shape — a reply
  claiming "verified by reading the file back" over a run whose
  receipts hold webFetch + fileWrite but no fileRead — is
  flagged with the missing tool family;
- receipted claims pass untouched: the battery A shape — "wrote
  the specified line … and verified its contents" over fileWrite
  + fileRead receipts — posts exactly as the agent wrote it;
- the fallback completion line is built only from successful
  receipts (tool + artifact refs) and claims nothing else; a
  run with no successful receipts gets a line that says so;
- finalize integration: with a regenerator (injected) that
  returns a grounded rewrite, the rewrite is posted; with one
  that returns still-ungrounded text, or throws, the factual
  fallback line is posted instead — the directive still
  completes (the work is done; only its description was wrong);
- `MACF_REPLY_GROUNDING=off` restores the pre-grounding
  behavior exactly.

**Background:** Phase 4 of the soak fix plan (2026-11-21). The
Phase 3 battery produced two claim/receipt gaps. Battery B's
reply asserted a verification read-back that has no receipt in
the ledger (the file's content is real — the slice verified it
directly — but the agent's claim about its own process was
not). Battery C confabulated status content wholesale. The
receipt ledger already records every execution at the moment
it happens (Pillar 1); completion bookkeeping reads it, but
reply drafting never did. This story closes that side: the
checker is a small deterministic claim→tool-family map (read
back / verified by reading → fileRead; wrote / saved → fileWrite;
fetched → webFetch; listed → fileList; posted → any post-family
receipt), judged only against `status: 'ok'` receipts from the
directive's own run window — the same window
`countToolReceiptsSince` already uses. Regeneration is one
`chat()` call with the receipts listed in context, raced
against a bounded timeout; it is an enhancement, never a
dependency — every failure path lands on the deterministic
fallback line. Scope: the poller's finalize post path (the
path the staging battery exercises); the engine workflow's
visible-reply mirror is a noted follow-up.

Also linked (linkage lint, US-FW-007): `slack-agents/engine/tests/directive-reply-grounding-numbers.test.js`.

## Tracking

- GitHub: `stories/US-FW-041-reply-grounding.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
