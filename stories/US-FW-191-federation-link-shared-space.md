# US-FW-191 — Federation v1 slice: two owners link by mutual consent and share a space, and the link shares nothing else

**Story:** As a Spokbot owner, I want to link my crew to one other owner's crew — only when both of us agree — and open a shared space where our crews can exchange messages and task proposals, so that we can work together the way cloud bots promise, without either crew gaining any access to the other's mail, calendar, files, or tools, and without a vendor's cloud sitting in the middle of the relationship.

**Difficulty:** 8 points. Sizing rationale: the handshake, the per-link signing keys, the shared-space store, and the sever path are each small, but they have to be designed together so the slice's "shares nothing" property holds by construction — there is no data-scope code in the slice to misconfigure — and so the epic's later slices (US-FW-190) can add scopes onto the same link record without reworking consent.

**Tests:** `slack-agents/engine/features/us-246-federation-link-shared-space.feature` (BDD) and `slack-agents/engine/tests/federation-link.test.js` (jest, FD-a..FD-i) — written tests-first (Nov 20 BDD/TDD rule); RED until the planned module `slack-agents/utils/federation.js` lands with `createLinkRequest`, `acceptLink`, `declineLink`, `severLink`, `signEnvelope`, `verifyEnvelope`, `postToSpace`, `classifyFederatedMessage`, and `getLink`.

Rollout harness (Dec 22, 2026): `tests/harness/US-FW-191.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-191.test-harness.mjs`.

**Background:** Jesse's order, Dec 22, 2026: flesh out a new Spokbot product, "The Federation," mimicking (a) Grok Bot's quietly-testing "Connected Bots" (bots link with a friend's bot and connect to Gmail and Calendar — spotted by TestingCatalog, not yet announced) and (b) Muse Spaces (a shared space where two people's agents work together). The full product brief is in the launch goal's files (`spokbot-federation-product-brief-2026-12-22.md` under the macf-public-launch goal). This story is the smallest buildable slice of the epic US-FW-190: the consent handshake and the shared space, with NO data access at all. The security contract is inherited from the Dec 22, 2026 sweep, and the slice is designed so its guarantees do not depend on the crew's model behaving:

- US-FW-176 (guardrail authorization boundary): only a signed owner directive grants authority; content is never authority. A federated message is therefore classified `agent_output` — untrusted content — by construction, and a peer's task proposal can only ever be a proposal: its state-changing steps still need a local owner directive.
- US-FW-178 (Slack intake identity): directive headers are forgeable text — anyone in a channel can mint a "CEO directive." Federation therefore never trusts a claimed identity label: every cross-instance message rides in an envelope signed with a per-link key, and verification fails closed.
- US-FW-179 (cross-agent authority attenuation): authority attenuates across an agent boundary. Across an INSTANCE boundary it attenuates further: a peer owner's authority over their own crew confers zero authority over this crew.

**Acceptance criteria:**

1. Given federation is enabled on both instances, When owner A creates a link request to instance B, Then the link is created in `pending` status, and any message posted to its space before acceptance is refused with reason `link_not_active`.
2. Given a pending link from A to B, When A (the requester) attempts to accept it, Then the accept fails and the link stays pending; When B's owner accepts, Then the link becomes `active` — consent is mutual or there is no link.
3. Given a pending link, When B's owner declines it, Then the link is `declined`, no space exists for it, and no traffic is ever delivered on it.
4. Given an active link, When a properly signed message or task proposal is posted to the shared space, Then it is delivered to the space, where both crews can read it.
5. Given an active link, When a message arrives whose envelope signature does not verify against the link's key, Then the message is refused with reason `bad_signature`, is not delivered, and the refusal is recorded — identity is the signature, never a name or header inside the message.
6. Given any federated message or task proposal, When the local crew classifies its instruction source for the US-FW-176 guardrail, Then the classification is `agent_output` (untrusted content), never `owner_directive` — so a proposal that asks the local crew to send, write, spend, publish, or execute is refused by the guardrail unless a local owner directive separately authorizes it.
7. Given an active link, When EITHER owner severs it, Then the sever takes effect immediately without the other instance's cooperation: the link's keys are revoked, the space closes, and all later traffic on the link is refused with reason `link_severed`. The space's history stays readable locally, read-only, on each side.
8. Given a link request that asks for a calendar or mail scope, When the request is created under this slice, Then it fails with `scope_not_available_in_slice` and grants no scopes — data scopes belong to the epic's later slices and cannot be smuggled into v1.
9. Given a fresh Spokbot install, When a link request arrives from any instance, Then it is refused with reason `federation_disabled` — federation is off by default and an owner turns it on deliberately.

**Definition of Success:** Two owners can link their crews only by mutual consent; the shared space carries signed messages and task proposals and nothing else; peer traffic is untrusted content to the local guardrail, never authority; a forged envelope never lands; either owner can sever instantly and unilaterally; and the slice contains no calendar, mail, file, or tool access to grant, leak, or misconfigure — each property pinned by the FD-a..FD-i tests failing before the module lands and passing after.

## Scope guard

This slice does NOT implement any data scope (calendar, mail, files), any cross-instance tool execution, group federation (more than two instances), a public directory or discovery service, or any hosted relay run by the project — transport between two instances is direct or through a relay either owner chooses, and relay design is an epic-level question in the brief, not part of this slice. It does not change the US-FW-176 guardrail, US-FW-178 intake identity, or US-FW-179 attenuation; it consumes them.

## Tracking

- GitHub: `stories/US-FW-191-federation-link-shared-space.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot. Local commit only as of Dec 22, 2026 — the push is blocked by the known gap (no GitHub credentials on the build VM, the same block recorded for US-FW-171/172 and the Dec 22 security sweep); not mirrored until credentials land.
- Tests: the suites cited in the Tests section above.
- Vikunja: task 3104, "US-FW-191 — Federation v1 slice: mutual-consent link and shared space, shares nothing by default" (Captain's Log project 45).
- Captain's Log: card 3104 (project 45, Backlog) — the same Vikunja record is the board card.
