# US-FW-190 — The Federation (epic): federated Spokbot crews share only what each owner explicitly granted, on that one connection, revocable at any moment

**Story:** As a Spokbot owner, I want my self-hosted crew to federate with other owners' crews — linking by mutual consent, working in shared spaces, and, only where I have granted it on that specific connection, coordinating calendars and reading permitted mail — so that I get the collaboration the cloud bots are starting to promise (Grok Bot's "Connected Bots," Muse Spaces) while my instance stays on my hardware, on my models, under my rules, and no vendor ever holds the map of who my crew works with or what it can see.

**Difficulty:** 13 points. Sizing rationale: this is an epic, sized as one. The protocol (identity, envelopes, transport), the consent and sharing-rule model, and the scoped-data slices each carry their own adversarial surface, and every slice inherits the Dec 22, 2026 security sweep's contract (US-FW-176/178/179) rather than re-deriving it. It is worked as an epic: US-FW-191 (link + shared space, no data scopes) is the first slice; scoped calendar coordination and scoped mail reads are later slices, each its own story with its own tests, picked up only after the earlier slice's tests pass.

**Tests:** `slack-agents/engine/features/us-245-federation-epic.feature` (BDD) and `slack-agents/engine/tests/federation.test.js` (jest, FDE-a..FDE-f) — written tests-first (Nov 20 BDD/TDD rule); RED until the planned module `slack-agents/utils/federation.js` lands with the epic surface (`grantScopes`, `revokeScope`, `getSharingRules`, `authorizeFederatedRead`, `authorizeFederatedAction`, on top of the US-FW-191 handshake functions). The slice suite for the first buildable piece is US-FW-191's.

Rollout harness (Dec 22, 2026): `tests/harness/US-FW-190.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-190.test-harness.mjs`.

**Background:** Jesse's order, Dec 22, 2026, after the Spokbot mention watch reported Grok Bot quietly testing "Connected Bots" — bots that link with a friend's bot and connect to Gmail and Calendar (TestingCatalog, Dec 22, 2026; not officially announced). Jesse: "We need to flesh out a new product as a backlog item that mimics this and muse spaces. We can call it 'The Federation.'" The product brief (audience, differentiation, v1 vs later scope, consent model, open questions for Jesse) lives in the launch goal's files as `spokbot-federation-product-brief-2026-12-22.md`.

The positioning follows Jesse's Spokbot rule — lead with the pain points of sysadmins, CIOs, decision makers, and developers, never with receipts: a cloud bot that links to your friends' bots can read whatever the platform's terms let it read; the platform holds the relationship graph (who works with whom); consent is a settings page the vendor can redesign; and when the vendor changes terms, the link's powers change with them. The Federation's answer is structural: the link lives between two self-hosted instances, the sharing rules live on the receiving owner's machine, the default is sharing nothing, and severing is a local act the peer cannot block, delay, or appeal.

The epic's security contract is the Dec 22, 2026 sweep applied at an instance boundary:

- US-FW-176: content never gains authority. Everything arriving over a federation link is content (`agent_output`) to the local guardrail — including messages from a peer owner the local owner personally trusts. Trust governs what data scopes an owner grants; it never converts a peer's words into local authority.
- US-FW-178: headers are forgeable text. Federation identity is therefore a per-link key pair and signed envelopes, verified before anything is delivered or read.
- US-FW-179: authority attenuates across agents. Across instances it attenuates to zero for state-changing work: `authorizeFederatedAction` refuses every state-changing, sending, publishing, spending, or executing call whose only authority is a federated message, whatever the sharing rules grant. Sharing rules govern READS of named data scopes; they are never a delegation of the local crew.

**Acceptance criteria:**

1. Given a newly accepted federation link with no granted scopes, When the peer requests any cross-instance data read (calendar events, calendar free/busy, mail), Then every read is refused with reason `scope_not_granted`, and each refusal is appended to the local audit log — the default state of every connection is sharing nothing.
2. Given a link whose receiving owner granted the scope `calendar.freebusy`, When the peer requests free/busy, Then the read is allowed at depth `freebusy_only` (busy blocks only — no event titles, attendees, locations, or notes cross the link); When the peer requests full calendar events on the same link, Then the read is refused with reason `scope_not_granted` — a grant is read at exactly the depth it names.
3. Given a pending or active link, When the REQUESTING owner attempts to grant themselves a scope, Then the grant fails and the connection's sharing rules still grant nothing — scopes are granted only by the owner whose data the scope reads.
4. Given a link with a granted scope, When the granting owner revokes that scope, Then the revocation takes effect immediately: the very next read under that scope is refused with reason `scope_not_granted`, with no restart, renegotiation, or peer cooperation required.
5. Given a link with any scopes granted, When a federated message asks the local crew to perform a state-changing, sending, publishing, spending, or executing tool call, Then `authorizeFederatedAction` refuses it with reason `content_not_authority` (the US-FW-176 verdict) — sharing rules govern reads, never local actions.
6. Given a link with granted scopes, When either owner severs the link, Then every scope closes with the link: later reads under previously granted scopes are refused with reason `link_severed`, and the link's keys are revoked so later traffic cannot authenticate at all.
7. Given any cross-instance read, grant, revocation, or refusal, When the local instance records it, Then one append-only audit record names the link, the resource or scope, and the verdict — an owner can always answer "what has this connection seen?" from their own machine, and no crew tool can edit or delete the record.
8. Given two instances that have never linked, When either side attempts any federation read or message without an active, mutually accepted link, Then it is refused — there is no ambient federation, no directory lookup that grants access, and no trust inherited from any other connection (a scope granted on one link confers nothing on any other link).

**Definition of Success:** A Spokbot owner can federate with another owner's instance knowing that (a) nothing is shared until they grant a named scope on that one connection, (b) a grant reads at exactly its named depth, (c) revocation and severing are immediate, unilateral, and local, (d) peer words can never run local tools, and (e) the local audit log answers what every connection saw — with each property pinned by the FDE-a..FDE-f tests (and the US-FW-191 slice tests) failing before the module lands and passing after.

## Scope guard

This epic does NOT build a hosted service, a public directory, or a project-run relay; it does not federate with closed cloud bots (Grok Bot, Muse) — federation is between Spokbot instances whose owners control both ends' software; it does not make any scope grantable by default, in bulk, or by the requesting side; and it does not schedule itself ahead of the launch gates — it is backlog behind Gate 3, picked up by the spokbot-launch-driver only after the gates clear, per the owed-work ledger row of Dec 22, 2026.

## Tracking

- GitHub: `stories/US-FW-190-federation-epic.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot. Local commit only as of Dec 22, 2026 — the push is blocked by the known gap (no GitHub credentials on the build VM, the same block recorded for US-FW-171/172 and the Dec 22 security sweep); not mirrored until credentials land.
- Tests: the suites cited in the Tests section above, plus US-FW-191's slice suites.
- Vikunja: task 3103, "US-FW-190 — The Federation (epic): two owners Spokbot crews federate under per-connection sharing rules" (Captain's Log project 45).
- Captain's Log: card 3103 (project 45, Backlog) — the same Vikunja record is the board card.
