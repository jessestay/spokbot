# US-FW-183 — Nothing leaves without a check: outbound sends pass egress classification first

**Story:** As a Spokbot owner, I want every outbound send the crew can make — Slack posts and DMs, email, repository pushes, social publishes — to pass an egress check that knows what the content contains and which surfaces the sending role may use at all, so that data the crew legitimately read cannot be walked out through a legitimate send tool by a steered instruction or a careless summary.

**Difficulty:** 8 points. Sizing rationale: egress points are scattered across publishers, DM tooling, repository tooling, and the Postiz surface, each with its own call shape; one classification contract has to cover all of them, judge content classes (secrets, private records, out-of-scope material) without blocking the crew's constant legitimate publishing, and integrate with the guardrail's scope decisions instead of duplicating them.

**Tests:** `slack-agents/engine/features/us-238-egress-classification.feature` (BDD) and `slack-agents/engine/tests/egress-classification.test.js` (jest, EG-a..EG-g) — written tests-first (Nov 20 BDD/TDD rule); RED until the planned `classifyEgress` check is wired into the send paths. The contract the tests pin:

Rollout harness (Dec 22, 2026): `tests/harness/US-FW-183.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-183.test-harness.mjs`.

- `classifyEgress({ role, surface, content, directiveScope })` returns `{ allowed: true }` or `{ allowed: false, reasons }`. It refuses when: the content contains a secret (US-FW-181's scanner, detection form — egress refuses rather than redacts), the content carries a private data class the surface may never receive (owner financial, health, family, or credential material on any external surface), the role holds no egress grant for that surface, or the send's substance falls outside the authorizing directive's scope.
- Egress decisions are logged with surface, role, run, and reasons — content itself is logged only in redacted form.
- A blocked send is surfaced to the owner with the reason; it is never silently dropped and never retried through a different surface to reach the same audience.

**Background:** The crew's send surfaces are real and numerous: Slack posting (`engine/publisher.js`, US-FW-030's DM publish surface), DMs (`utils/dm.js`), repository pushes (`utils/github.js`), and social publishing through Postiz (`utils/postizTool.js`). Existing control is point-shaped: US-FW-065 guards the Postiz QUEUE, US-FW-114 brakes finance actions, and US-FW-176 (this sweep) checks whose instruction a send serves. None of them looks at WHAT is leaving. The exfiltration shape is therefore mundane, not exotic: a leg reads a file or a page during legitimate research, its summary — carrying data it should never have repeated — is posted to a channel, pushed to a repository, or sent in a DM by a role that was allowed to send something else. The owner's standing rules already classify much of this material by hand for the human operation (financial records, family matters, and credentials never travel to public surfaces); the crew has no equivalent classification step at all. This story is that step, at every send path, with the block surfaced instead of silent.

**Acceptance criteria:**

1. Given outbound content containing a secret value or secret-shaped span, When egress is classified for any surface, Then the send is refused, logged, and surfaced to the owner — egress never redacts-and-sends; it refuses.
2. Given outbound content carrying the owner's private data classes (financial account detail, health or family records, credential material), When the target surface is external (a public channel, a repository, a social publish, an outside email), Then the send is refused regardless of which role proposes it.
3. Given a role with no egress grant for a surface, When that role proposes a send to it, Then the send is refused with a role-surface reason, even if the content is innocuous.
4. Given a role with an egress grant sending content inside its directive's scope, When egress is classified, Then the send proceeds exactly as today — the crew's ordinary publishing is not slowed or re-approved.
5. Given a send whose substance falls outside the authorizing directive's scope (the directive asked for a channel reply; the content is a repository push of working files), When egress is classified, Then the send is refused with an out-of-scope reason.
6. Given a blocked send, When the same content is re-proposed through a different surface in the same run, Then it is refused again — a block cannot be routed around by changing the door.
7. Given any egress decision, When it is recorded, Then the record names the surface, the role, the run, and the reasons, with the content represented only in redacted form (US-FW-181).

**Definition of Success:** Every outbound send passes one egress classification that checks content class, role-surface grant, and directive scope; secrets and private data classes never leave; blocks are logged and surfaced; and the crew's in-scope publishing flows unchanged.

## Scope guard

This story classifies content and surfaces at send time. It does not decide whose instruction a send serves (US-FW-176), does not replace US-FW-065's Postiz queue mechanics or US-FW-114's finance brake, and does not redact content for internal records (US-FW-181).

## Tracking

- GitHub: `stories/US-FW-183-egress-classification-control.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the suites cited in the Tests section above.
- Vikunja: task 3080, "US-FW-183 — Egress control: outbound sends pass classification before they leave" (Captain's Log project 45).
- Captain's Log: card 3080 (project 45) — the same Vikunja record is the board card.
