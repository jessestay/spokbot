// Pins src/poster-core.mjs against US-CGR-001/003/004 acceptance
// criteria. Run: node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  decidePoster,
  applyJobResult,
  poolCount,
  decideRefill,
  parseProfileRead,
  followerReadDue,
  classifyCaptionViolations,
  rollDay,
  denverParts,
  mediaTypeFor,
} from "../src/poster-core.mjs";

// 2026-12-09T17:00:00Z = 10:00 MST (Denver, UTC-7 in December)
const T_IN = new Date("2026-12-09T17:00:00Z");
// 2026-12-09T14:00:00Z = 07:00 MST
const T_EARLY = new Date("2026-12-09T14:00:00Z");

const baseState = {
  poster_mode: "live",
  safety_stop: "false",
  safety_reason: "",
  posts_today: 0,
  posts_date: "2026-12-09",
  last_post_at: "",
  daily_target: 9,
  min_spacing_minutes: 45,
  postable_pool_count: 10,
};

const textItem = {
  item_id: "text-day29@2026-12-09",
  kind: "text",
  gate_status: "na",
  caption_status: "pass",
  status: "queued",
  priority: 10,
  created_at: "2026-12-09T00:00:00Z",
};
const epPass = {
  item_id: "ep6-a@2026-12-09",
  kind: "episode_image",
  gate_status: "pass",
  caption_status: "pass",
  status: "queued",
  priority: 20,
  created_at: "2026-12-09T00:00:00Z",
};
const epBlocked = { ...epPass, item_id: "ep2-a@2026-12-05", gate_status: "blocked" };

test("denverParts renders Denver date and hour", () => {
  const p = denverParts(T_IN);
  assert.equal(p.date, "2026-12-09");
  assert.equal(p.hour, 10);
});

test("US-CGR-001: safety stop outranks a dispatchable queue", () => {
  const d = decidePoster({ ...baseState, safety_stop: "true", safety_reason: "CAPTCHA" }, [textItem], T_IN);
  assert.equal(d.action, "stop");
  assert.equal(d.reason, "safety_stop");
});

test("US-CGR-001: shadow mode decides but never dispatches", () => {
  const d = decidePoster({ ...baseState, poster_mode: "shadow" }, [textItem], T_IN);
  assert.equal(d.action, "shadow");
  assert.equal(d.item.item_id, textItem.item_id);
});

test("US-CGR-001: gate-blocked episode image is blocked, never dispatched", () => {
  const d = decidePoster(baseState, [epBlocked], T_IN);
  assert.equal(d.action, "block");
  assert.equal(d.reason, "gate");
});

test("US-CGR-001: episode image with gate_status na is also blocked", () => {
  const d = decidePoster(baseState, [{ ...epPass, gate_status: "na" }], T_IN);
  assert.equal(d.action, "block");
  assert.equal(d.reason, "gate");
});

test("US-CGR-001: caption-blocked item is blocked", () => {
  const d = decidePoster(baseState, [{ ...textItem, caption_status: "blocked" }], T_IN);
  assert.equal(d.action, "block");
  assert.equal(d.reason, "caption");
});

test("US-CGR-001: daily target reached waits", () => {
  const d = decidePoster({ ...baseState, posts_today: 9 }, [textItem], T_IN);
  assert.equal(d.action, "wait");
  assert.equal(d.reason, "daily_target_reached");
});

test("US-CGR-001: spacing enforced, no catch-up burst", () => {
  const recent = new Date(T_IN.getTime() - 10 * 60000).toISOString();
  const d = decidePoster({ ...baseState, last_post_at: recent }, [textItem], T_IN);
  assert.equal(d.action, "wait");
  assert.equal(d.reason, "spacing");
  assert.ok(d.retry_after_min >= 35);
});

test("US-CGR-001: outside the posting window waits", () => {
  const d = decidePoster(baseState, [textItem], T_EARLY);
  assert.equal(d.action, "wait");
  assert.equal(d.reason, "outside_window");
});

test("US-CGR-001: text item dispatches on the ext route, episode image on the vm route", () => {
  assert.equal(decidePoster(baseState, [textItem], T_IN).route, "ext");
  const d = decidePoster(baseState, [epPass], T_IN);
  assert.equal(d.action, "dispatch");
  assert.equal(d.route, "vm");
});

test("US-CGR-001: priority order picks the lowest priority number first", () => {
  const d = decidePoster(baseState, [epPass, textItem], T_IN);
  assert.equal(d.item.item_id, textItem.item_id);
});

test("US-CGR-001: day rollover resets the counter before deciding", () => {
  const s = rollDay({ ...baseState, posts_date: "2026-12-08", posts_today: 9 }, "2026-12-09");
  assert.equal(s.posts_today, 0);
  const d = decidePoster({ ...baseState, posts_date: "2026-12-08", posts_today: 9 }, [textItem], T_IN);
  assert.equal(d.action, "dispatch");
});

test("US-CGR-001: a done job posts the item, increments once, queues record_post", () => {
  const job = { status: "done", result_json: JSON.stringify({ status: "done", data: { post_id: "123" } }) };
  const r = applyJobResult(baseState, textItem, job, T_IN);
  assert.equal(r.item_update.status, "posted");
  assert.equal(r.item_update.posted_url, "https://x.com/cougars/status/123");
  assert.equal(r.state_update.posts_today, 1);
  assert.deepEqual(r.followups, [{ type: "record_post", item_id: textItem.item_id }]);
});

test("US-CGR-001: fixture items never touch the real counter or the ledger", () => {
  const fx = { ...textItem, item_id: "fixture-text-1" };
  const job = { status: "done", result_json: JSON.stringify({ status: "done", data: {} }) };
  const r = applyJobResult(baseState, fx, job, T_IN);
  assert.equal(r.state_update.posts_today, 0);
  assert.equal(r.state_update.posts_today_fixture, 1);
  assert.deepEqual(r.followups, []);
});

test("US-CGR-001: CAPTCHA_BLOCKED sets the safety stop", () => {
  const job = { status: "failed", result_json: JSON.stringify({ status: "blocked", error_code: "CAPTCHA_BLOCKED" }) };
  const r = applyJobResult(baseState, textItem, job, T_IN);
  assert.equal(r.safety, "CAPTCHA_BLOCKED");
  assert.equal(r.state_update.safety_stop, "true");
  assert.equal(r.item_update.status, "failed");
});

test("US-CGR-001: an ordinary failure fails the item without a safety stop", () => {
  const job = { status: "failed", result_json: JSON.stringify({ status: "failed", error_code: "COMPOSER_TIMEOUT" }) };
  const r = applyJobResult(baseState, textItem, job, T_IN);
  assert.equal(r.safety, null);
  assert.equal(r.state_update.safety_stop, "false");
  assert.equal(r.item_update.status, "failed");
});

test("US-CGR-002: pool counts only gate-passed own images not yet posted", () => {
  const items = [
    epPass,
    { ...epPass, item_id: "x1", status: "inventory" },
    { ...epPass, item_id: "x2", status: "posted" },
    epBlocked,
    textItem,
    { ...textItem, item_id: "rp1", kind: "feature_repost" },
  ];
  assert.equal(poolCount(items), 2);
});

test("US-CGR-003: refill triggers only when pool low, nothing in flight, cooldown past", () => {
  const now = T_IN;
  assert.deepEqual(decideRefill({ postable_pool_count: 8 }, [], now).trigger, false);
  assert.equal(decideRefill({ postable_pool_count: 3 }, [{ status: "queued" }], now).reason, "generation_in_flight");
  const recent = [{ status: "done", finished_at: new Date(now.getTime() - 2 * 3600000).toISOString() }];
  assert.equal(decideRefill({ postable_pool_count: 3 }, recent, now).reason, "cooldown");
  const old = [{ status: "done", finished_at: new Date(now.getTime() - 8 * 3600000).toISOString() }];
  assert.equal(decideRefill({ postable_pool_count: 3 }, old, now).trigger, true);
  assert.equal(decideRefill({ postable_pool_count: 0 }, [], now).trigger, true);
});

test("US-CGR-004: profile read envelope parses counts", () => {
  const env = JSON.stringify({ status: "done", data: { followers: 481, following: 28 } });
  assert.deepEqual(parseProfileRead(env), { followers: 481, following: 28 });
  assert.equal(parseProfileRead(JSON.stringify({ status: "blocked", error_code: "SIGNIN_REQUIRED" })), null);
});

test("US-CGR-004: follower read due once per Denver day inside the window", () => {
  assert.equal(followerReadDue({ last_follower_date: "2026-12-08" }, T_IN).due, false); // 10:00 is outside 07-09
  const t8 = new Date("2026-12-09T15:30:00Z"); // 08:30 MST
  assert.equal(followerReadDue({ last_follower_date: "2026-12-08" }, t8).due, true);
  assert.equal(followerReadDue({ last_follower_date: "2026-12-09" }, t8).reason, "already_read");
});

test("US-CGR-001 caption profile: emoji-only non-ASCII passes with a note", () => {
  const r = classifyCaptionViolations([{ code: "NON_ASCII", char: "🏷" }, { code: "NON_ASCII", char: "️" }]);
  assert.equal(r.status, "pass");
});

test("US-CGR-001: a future video item routes to the vm media route and is gate-bound", () => {
  // Jesse's explicit-video track is a separate build; the poster
  // shape already accepts the type so it needs no rework later.
  const video = {
    item_id: "vid1@2026-12-10",
    kind: "video",
    media_type: "video",
    gate_status: "pass",
    caption_status: "pass",
    status: "queued",
    priority: 25,
    created_at: "2026-12-09T00:00:00Z",
  };
  const d = decidePoster(baseState, [video], T_IN);
  assert.equal(d.action, "dispatch");
  assert.equal(d.route, "vm");
  const blocked = decidePoster(baseState, [{ ...video, gate_status: "blocked" }], T_IN);
  assert.equal(blocked.action, "block");
  assert.equal(blocked.reason, "gate");
  assert.equal(mediaTypeFor(video), "video");
  assert.equal(mediaTypeFor(epPass), "image");
  assert.equal(mediaTypeFor(textItem), "");
  assert.equal(mediaTypeFor({ kind: "episode_video" }), "video");
});

test("US-CGR-001 caption profile: em dash and semicolon block; non-emoji non-ASCII blocks", () => {
  assert.equal(classifyCaptionViolations([{ code: "EM_DASH" }]).status, "blocked");
  assert.equal(classifyCaptionViolations([{ code: "SEMICOLON" }]).status, "blocked");
  assert.equal(classifyCaptionViolations([{ code: "NON_ASCII", char: "é" }]).status, "blocked");
  assert.equal(classifyCaptionViolations([]).status, "pass");
});
