# US-FW-066 — A user can pick the crew's models in chat

**Story:** As a person working with the Spokbot crew in Slack, I want to ask in plain language to switch a tier or a Bot to a different model and be told what is actually in effect, so that choosing the models my crew runs on is something I do in conversation, not by editing a server config file I may not even have access to.

**Difficulty:** 5 points.

**Tests:** `slack-agents/engine/features/us-146-user-model-selection.feature`

Rollout harness (Dec 15, 2026): `tests/harness/US-FW-066.test-harness.mjs` — criterion-evidence checks over the suites and modules named in this story; run `node --test tests/harness/US-FW-066.test-harness.mjs`.
(BDD) and `slack-agents/engine/tests/user-model-selection.test.js`
(jest) — written tests-first (Nov 20 BDD/TDD rule); RED
until the planned module `slack-agents/utils/userModelSelection.js`
lands. The contract the tests pin:

- `classifyModelSelectionRequest(text)` returns
  `{ kind: 'tier', tier, model }` for a tier-switch ask,
  `{ kind: 'role', roleId, model }` for a per-Bot ask
  (display names resolved to roster ids — CTO → `cto`,
  Lawyer → `lawyer`), `{ kind: 'show', roleId? , tier? }`
  for a what-model-is-in-effect ask, and `null` for an
  ordinary task or question that is not a model-selection
  ask.
- `applyModelSelection(config, selection)` works on the
  plain config object the routing layer already honors
  (`{ defaultModel, roleModels, tiers, availableModels }`
  — the US-FW-053 / US-133 shape plus the models.yaml
  tier chains): a tier selection makes the chosen model
  the head of that tier's chain with the previous chain
  preserved behind it as fallbacks; a role selection
  sets that role's entry in `roleModels` and touches no
  other role.
- A selection naming a model that is not in
  `availableModels` is refused — `{ ok: false, reason:
  'unknown_model' }` — and the returned config is
  unchanged: an unavailable model is never written into
  the configuration a gateway would then fail on. A
  selection naming a tier that does not exist is refused
  the same way (`unknown_tier`).
- `applyModelSelection` never mutates the config it was
  given; the caller's original object is untouched, so a
  refused or superseded selection cannot corrupt the
  live configuration.
- `buildModelSelectionReply(result)` renders the
  user-facing answer: a success names what changed (the
  tier or the Bot) and the model now in effect; a refusal
  names the requested model, says plainly that nothing
  was changed, and lists the models that can be picked.
- `describeModelSelection(config, query)` answers the
  show ask from the same config: a tier query names the
  tier's current head model; a role query names the
  role's override when one is set and the crew default
  when none is — the same effective assignment the
  router will use.

**Background:** Persona campaign row #67 (LLM-agnostic:
user picks models, tiers, BYO keys/local), scored
WORKS-BUT-NOT-HOW-A-USER-WOULD-EXPECT on 2026-11-29.
Routing DOES honor configuration — tiers are named model
chains in models.yaml, local engines sit behind the
gateway, and the Gate 1 served-routes guard drops
unserved names at runtime — but the models.yaml header
states the only selection mechanism plainly: "Edit this
file to switch models." Picking or switching is operator
config-file work; there is no chat or UI surface, and a
user who says "switch my Bot to model X" in Slack gets
no product surface for it (grep-verified 2026-11-30: no
model-selection handling exists anywhere in utils/,
engine/, or agents/). Per-role resolution itself is
US-FW-053 / US-133 (config as the single source of
truth); this story is only the user-facing layer on top
of that same config: classification of a selection ask,
a validated change to the same config object, and an
honest reply. Writing the changed config back to the
routing layer's store and wiring the classifier into
the live intake path is the implementation step that
follows the module, in the same fix loop.

**Acceptance criteria:**

1. Given a chat message asking to switch a named tier to a named model, When the selection classification is made, Then the request is classified as a tier selection carrying that tier and that model, and an ordinary task message is classified as no selection request.
2. Given a chat message asking for a named Bot to use a named model, When the selection classification is made, Then the request is classified as a role selection carrying that Bot's roster id and that model.
3. Given a chat message asking what model a tier or a Bot is currently using, When the selection classification is made, Then the request is classified as a show request for that tier or Bot.
4. Given a tier selection for a model the installation can serve, When the selection is applied to the routing configuration, Then the chosen model becomes the head of that tier's chain, the tier's previous models remain behind it as fallbacks, and no other tier changes.
5. Given a role selection for a model the installation can serve, When the selection is applied, Then that role's configured model is the chosen model and every other role's assignment is unchanged.
6. Given a selection naming a model that is not among the installation's available models, When the selection is applied, Then it is refused with the reason `unknown_model`, the configuration is returned unchanged, and the unavailable model appears nowhere in the resulting configuration.
7. Given a selection naming a tier that does not exist in the configuration, When the selection is applied, Then it is refused with the reason `unknown_tier` and the configuration is returned unchanged.
8. Given any selection, When it is applied, Then the configuration object passed in is not mutated.
9. Given an applied selection and a refused selection, When the user-facing replies are built, Then the success reply names what changed and the model now in effect, and the refusal reply names the requested model, states that nothing was changed, and lists the models that can be picked.
10. Given a routing configuration, When the effective selection is described for a tier and for a role, Then the tier description names the tier's current head model, the role description names the role's override when one is set, and the role description names the crew default when no override is set.

## Tracking

- GitHub: `stories/US-FW-066-user-facing-model-selection.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot (push state recorded in `stories/COVERAGE-MAP.md`).
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45) is the execution record of record for this story; no per-story Vikunja task exists (verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 1971 (Spokbot Gate 3 and persona testing, project 45) — program-level coverage; this rollout is card 2285.
