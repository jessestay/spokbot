// Pins src/queue-scan.mjs against US-CGR-002 acceptance criteria.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseExtensionQueue,
  classifyGateExit,
  statusForFolderDate,
  episodeItemId,
  reviewRowFor,
  buildEpisodeRow,
  buildTextRow,
} from "../src/queue-scan.mjs";

test("extension queue parses day-numbered posts verbatim", () => {
  const text = [
    "Day 28:",
    "Lesson format post line one.",
    "Second line.",
    "",
    "Day 29:",
    "Settle this: what actually makes a cougar a cougar?",
    "Wrong answers welcome too.",
    "",
  ].join("\n");
  const days = parseExtensionQueue(text);
  assert.equal(days.length, 2);
  assert.equal(days[0].day, 28);
  assert.equal(days[0].text, "Lesson format post line one.\nSecond line.");
  assert.equal(days[1].day, 29);
  assert.match(days[1].text, /Settle this/);
});

test("US-CGR-002: gate exit codes classify as the checker decides", () => {
  assert.equal(classifyGateExit(0).gate_status, "pass");
  assert.equal(classifyGateExit(1).gate_status, "blocked");
  assert.equal(classifyGateExit(2).gate_status, "blocked");
});

test("US-CGR-002: only future-dated folders are dispatchable", () => {
  assert.equal(statusForFolderDate("2026-12-10", "2026-12-09"), "queued");
  assert.equal(statusForFolderDate("2026-12-09", "2026-12-09"), "inventory");
  assert.equal(statusForFolderDate("2026-12-08", "2026-12-09"), "inventory");
});

test("item ids are stable and readable", () => {
  assert.equal(episodeItemId("2026-12-09", 6, "a"), "ep6-a@2026-12-09");
});

test("US-CGR-002: no registry entry means awaiting_review, never a verdict", () => {
  const row = reviewRowFor({ hash: "abc", file: "ep9-a.png", surface: "post", landedAt: "2026-12-09T00:00:00Z", entry: null });
  assert.equal(row.status, "awaiting_review");
  assert.equal(row.verdict, "");
  assert.equal(row.reviewer, "");
});

test("US-CGR-002: a registry entry is copied, not judged", () => {
  const entry = { verdict: "FAIL", anatomy: "pass", faces: "pass", realism: "fail", reviewer: "Jesse (glance)", date: "2026-12-09" };
  const row = reviewRowFor({ hash: "abc", file: "ep9-a.png", surface: "post", landedAt: "2026-12-09T00:00:00Z", entry });
  assert.equal(row.status, "recorded");
  assert.equal(row.verdict, "FAIL");
  assert.equal(row.realism, "fail");
  assert.equal(row.reviewer, "Jesse (glance)");
});

test("US-CGR-002: episode row carries checker outcomes verbatim", () => {
  const row = buildEpisodeRow({
    date: "2026-12-10", episode: 7, beat: "a",
    imagePath: "/q/2026-12-10/ep7-a.png", imageHash: "deadbeef",
    caption: "A caption.", gate: classifyGateExit(1), captionCheck: { status: "pass", reason: "clean" },
    todayStr: "2026-12-09",
  });
  assert.equal(row.item_id, "ep7-a@2026-12-10");
  assert.equal(row.kind, "episode_image");
  assert.equal(row.gate_status, "blocked");
  assert.equal(row.status, "queued");
  assert.equal(row.caption_status, "pass");
});

test("text row: day posts are na-gate, caption-checked, priority ahead of episodes", () => {
  const row = buildTextRow({ day: 29, date: "2026-12-10", text: "Settle this?", captionCheck: { status: "pass", reason: "clean" } });
  assert.equal(row.kind, "text");
  assert.equal(row.gate_status, "na");
  assert.ok(row.priority < 20);
});
