# US-FW-151 — The staged story entries are inserted into the engine story registry under their own IDs

**Story:** As a Spokbot operator, I want the registry-ready story entries staged since Nov 28, 2026 (US-124 through US-129 and US-211 through US-219) inserted into the engine story registry under their staged IDs, so that the registry lint, the linkage lint, and the acceptance audits can see the whole backlog the crew is actually working from.

**Difficulty:** 8 points. Sizing rationale: the registry tops out at US-123 while the staged sequence runs to US-219, and the engine story writer auto-numbers from its next ID, so a naive insertion mints colliding IDs; the work must extend or safely bypass the writer without corrupting the registry every other tool reads, and must prove the result against three separate lints.

**Status:** Backlog — noted Dec 15, 2026 on Jesse's order (19:29 MST); not started.

**Acceptance criteria:**
1. Given the staged registry-ready entries (US-124 through US-129 and US-211 through US-219, staged in the launch goal's hidden_files story files), When the insertion runs, Then each staged entry exists in the engine story registry under its staged ID — no entry is renumbered and no existing entry is overwritten.
2. Given the inserted registry, When the story lint and the story-registry acceptance audit run against it, Then the registry reads cleanly and the generated registry file the audit reads (`slack-agents/engine/.user-stories.json`) exists and matches the registry's contents.
3. Given the us-218 and us-219 feature files (US-FW-140 and US-FW-141), When the linkage lint runs, Then both feature files are reported linked — the AC5 failure recorded in the Dec 15, 2026 regression sweep is closed.
4. Given any staged entry whose content fails the story standard, When insertion reaches it, Then that entry is reported by ID with its defect — never silently inserted and never silently dropped.

## Tests

`tests/userStoriesRegistry.test.mjs` and `tests/linkageLint.test.mjs` (node:test, framework surface) plus rollout harness `tests/harness/US-FW-151.test-harness.mjs` — criterion-evidence checks; run `node --test tests/harness/US-FW-151.test-harness.mjs`. The harness is RED by design until the registry file exists and carries the staged IDs, which the harness pins.

**Background:** The driver log records the standing gap across the whole staged sequence: registry-ready entries were staged in the launch goal's hidden_files from Nov 28, 2026 onward, but insertion via the engine story writer was never done, because the staging registry still tops out at US-123 and the writer auto-numbers from its next ID — calling it would mint US-124/US-125 and collide with the staged sequence. The Dec 15, 2026 regression sweep (Lane B) recorded the downstream symptoms: the linkage lint's AC5 fails on the us-218/us-219 feature files, and the story-registry acceptance audit fails with ENOENT on the missing generated registry file. US-FW-003 and US-FW-004 own the registry lint and read path; this story owns the insertion itself. Source: beta readiness audit, Dec 15, 2026 (item 32), and the driver log's standing registry item.

## Tracking

- GitHub: `stories/US-FW-151-story-registry-staged-entry-insertion.md` — canonical store in the Spokbot framework tree; repo of record https://github.com/jessestay/spokbot.
- Tests: the suites cited in the Tests section above.
- Vikunja: program-level coverage — task 1971, "Spokbot Gate 3 and persona testing" (Captain's Log project 45, the framework program card of record), plus batch card 2776 created for this Dec 15, 2026 backlog batch; no per-story Vikunja task exists (store convention, verified Dec 15, 2026 — see `stories/COVERAGE-MAP.md`).
- Captain's Log: card 2776 (Spokbot beta readiness backlog — Dec 15, 2026, project 45, Backlog) — batch card for this story; program-level coverage card 1971.
