// poster-core.mjs — the shared decision logic for the @cougars n8n
// pipeline (stories US-CGR-001..004). Pure functions only: no I/O, no
// clock reads except through the `now` argument. The n8n builder
// inlines this exact source into the workflow Code nodes, and the
// Jest-style node:test suite in tests/poster-core.test.mjs pins it —
// the workflows run the tested code, not a copy of it.
//
// State shape (from cougars_pipeline_state key/value rows):
//   { poster_mode: 'live'|'shadow', safety_stop: 'true'|'false',
//     safety_reason, posts_today, posts_date (Denver YYYY-MM-DD),
//     last_post_at (ISO), daily_target, min_spacing_minutes,
//     postable_pool_count, last_follower_date, last_follower_count,
//     last_generation_finished_at }
// Queue item shape (cougars_content_queue row):
//   { item_id, kind: 'text'|'episode_image'|'feature_repost'|'video',
//     media_type: 'image'|'video'|'',
//     gate_status: 'pass'|'blocked'|'na',
//     caption_status: 'pass'|'blocked',
//     status: 'queued'|'dispatching'|'posted'|'blocked_gate'|
//             'blocked_caption'|'failed'|'shadow_dispatch',
//     priority (number, lower first), created_at }

export const POST_WINDOW_START_HOUR = 8; // Denver
export const SAFETY_ERROR_CODES = [
  "CAPTCHA_BLOCKED",
  "SIGNIN_REQUIRED",
  "ACCOUNT_LOCKED",
  "RATE_LIMITED",
  "SAFETY_STOP",
  "WRONG_ACCOUNT",
];

export function denverParts(now) {
  // Returns { date: 'YYYY-MM-DD', hour, minute } in America/Denver.
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Denver",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = {};
  for (const p of fmt.formatToParts(now)) parts[p.type] = p.value;
  const hour = parts.hour === "24" ? 0 : Number(parts.hour);
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hour,
    minute: Number(parts.minute),
  };
}

export function rollDay(state, todayStr) {
  // Returns a NEW state with the daily counter rolled if the Denver
  // date has moved on. Never mutates the input.
  const s = { ...state };
  if (s.posts_date !== todayStr) {
    s.posts_date = todayStr;
    s.posts_today = 0;
  }
  return s;
}

function num(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function mediaTypeFor(item) {
  // The media dimension of a queue item, independent of its kind.
  // 'video' is reserved for Jesse's explicit-video track (ordered
  // Dec 8, 2026, scoped separately): the poster routes video items
  // to the VM media route exactly like images, so a video item type
  // can be added later without reworking the poster — the worker's
  // media executor currently refuses video with a named error until
  // that track's workflow is built.
  if (item && typeof item.media_type === "string" && item.media_type) return item.media_type;
  if (!item) return "";
  if (item.kind === "episode_image") return "image";
  if (item.kind === "video" || item.kind === "episode_video") return "video";
  return "";
}

export function decidePoster(stateIn, items, now) {
  // The one decision the Content Poster workflow makes per run.
  const { date, hour } = denverParts(now);
  const state = rollDay(stateIn, date);

  if (String(state.safety_stop) === "true") {
    return { action: "stop", reason: "safety_stop", detail: state.safety_reason || "", state };
  }
  if (hour < POST_WINDOW_START_HOUR) {
    return { action: "wait", reason: "outside_window", state };
  }
  const target = num(state.daily_target, 9);
  const posted = num(state.posts_today, 0);
  if (posted >= target) {
    return { action: "wait", reason: "daily_target_reached", state };
  }
  if (state.last_post_at) {
    const spacingMin = num(state.min_spacing_minutes, 45);
    const elapsedMin = (now.getTime() - new Date(state.last_post_at).getTime()) / 60000;
    if (elapsedMin < spacingMin) {
      return {
        action: "wait",
        reason: "spacing",
        retry_after_min: Math.ceil(spacingMin - elapsedMin),
        state,
      };
    }
  }

  const queued = items
    .filter((i) => i.status === "queued")
    .sort((a, b) => num(a.priority, 100) - num(b.priority, 100) || String(a.created_at).localeCompare(String(b.created_at)));
  if (!queued.length) {
    return { action: "wait", reason: "queue_empty", state };
  }
  const item = queued[0];

  const mediaType = mediaTypeFor(item);
  if ((item.kind === "episode_image" || mediaType === "video") && item.gate_status !== "pass") {
    return { action: "block", item, reason: "gate", state };
  }
  if (item.caption_status !== "pass") {
    return { action: "block", item, reason: "caption", state };
  }

  const route = mediaType ? "vm" : "ext";
  if (String(state.poster_mode) !== "live") {
    return { action: "shadow", item, route, state };
  }
  return { action: "dispatch", item, route, state };
}

export function parseJobResult(resultJson) {
  // Extension/VM result envelopes arrive as JSON strings. Returns
  // { ok, status, url, error_code, raw } — never throws.
  let raw = null;
  try {
    raw = typeof resultJson === "string" ? JSON.parse(resultJson || "{}") : resultJson || {};
  } catch (e) {
    return { ok: false, status: "unparseable", url: "", error_code: "BAD_RESULT_JSON", raw: null };
  }
  const data = raw.data || raw;
  const status = String(raw.status || data.status || "");
  const url =
    data.post_url || data.url || data.permalink ||
    (data.post_id ? `https://x.com/cougars/status/${data.post_id}` : "");
  return {
    ok: status === "done",
    status,
    url,
    error_code: String(raw.error_code || data.error_code || ""),
    raw,
  };
}

export function applyJobResult(stateIn, item, jobRow, now) {
  // Maps a finished job row onto (item update, state update, follow-up
  // jobs). Pure: the verifier workflow applies the returned writes.
  const { date } = denverParts(now);
  const state = rollDay({ ...stateIn }, date);
  const parsed = parseJobResult(jobRow.result_json);
  const isFixture = String(item.item_id).startsWith("fixture-");

  if (jobRow.status === "done" && parsed.ok) {
    const next = { ...state };
    if (isFixture) {
      next.posts_today_fixture = num(next.posts_today_fixture, 0) + 1;
    } else {
      next.posts_today = num(next.posts_today, 0) + 1;
      next.last_post_at = now.toISOString();
    }
    return {
      item_update: { status: "posted", posted_url: parsed.url, posted_at: now.toISOString(), notes: item.notes || "" },
      state_update: next,
      followups: isFixture ? [] : [{ type: "record_post", item_id: item.item_id }],
      safety: null,
    };
  }

  const code = parsed.error_code || (jobRow.error_code || "") || "JOB_FAILED";
  if (SAFETY_ERROR_CODES.includes(code)) {
    const next = { ...state, safety_stop: "true", safety_reason: `${code} on item ${item.item_id} at ${now.toISOString()}` };
    return {
      item_update: { status: "failed", notes: `safety stop: ${code}` },
      state_update: next,
      followups: [],
      safety: code,
    };
  }
  return {
    item_update: { status: "failed", notes: `job failed: ${code}` },
    state_update: state,
    followups: [],
    safety: null,
  };
}

export function poolCount(items) {
  // Postable pool = own-image items whose gate passed and which are
  // not yet posted or dead. Text and repost items are not pool.
  return items.filter(
    (i) =>
      i.kind === "episode_image" &&
      i.gate_status === "pass" &&
      ["queued", "inventory"].includes(i.status)
  ).length;
}

export function decideRefill(state, recentGenJobs, now) {
  // US-CGR-003: threshold 8, in-flight guard, 6h cooldown.
  const pool = num(state.postable_pool_count, 0);
  if (pool >= 8) return { trigger: false, reason: "pool_full", pool };
  const active = recentGenJobs.find((j) => ["queued", "claimed"].includes(j.status));
  if (active) return { trigger: false, reason: "generation_in_flight", pool };
  const lastDone = recentGenJobs
    .filter((j) => j.finished_at)
    .sort((a, b) => String(b.finished_at).localeCompare(String(a.finished_at)))[0];
  if (lastDone) {
    const ageH = (now.getTime() - new Date(lastDone.finished_at).getTime()) / 3600000;
    if (ageH < 6) return { trigger: false, reason: "cooldown", pool, age_h: ageH };
  }
  return { trigger: true, reason: "pool_low", pool };
}

export function parseProfileRead(resultJson) {
  // x_profile_read result envelope → { followers, following } or null.
  const parsed = parseJobResult(resultJson);
  if (!parsed.ok || !parsed.raw) return null;
  const data = parsed.raw.data || parsed.raw;
  const followers = Number(data.followers);
  const following = Number(data.following);
  if (!Number.isFinite(followers)) return null;
  return { followers, following: Number.isFinite(following) ? following : null };
}

export function followerReadDue(state, now) {
  const { date, hour } = denverParts(now);
  if (state.last_follower_date === date) return { due: false, reason: "already_read", date };
  if (hour < 7 || hour > 9) return { due: false, reason: "outside_window", date };
  return { due: true, date };
}

// Caption mechanical profile for the @cougars surface (US-CGR-001):
// check_content.py --type social is run by the VM worker; its
// violations are classified here. The episode marker and the queue's
// brand paw are non-ASCII by design (approved content plan), so a
// NON-ASCII-only failure whose characters are all emoji-class passes
// with a note. Em dashes, semicolons, placeholders, stock AI words,
// and any other violation block.
export function classifyCaptionViolations(violations) {
  // violations: [{code, char?}] with code in
  // 'EM_DASH'|'SEMICOLON'|'NON_ASCII'|'PLACEHOLDER'|'STOCK_WORD'|other
  const hard = violations.filter((v) => v.code !== "NON_ASCII");
  if (hard.length) {
    return { status: "blocked", reason: `caption checks failed: ${hard.map((v) => v.code).join(", ")}` };
  }
  const nonAscii = violations.filter((v) => v.code === "NON_ASCII");
  if (nonAscii.length) {
    const allEmoji = nonAscii.every((v) => typeof v.char === "string" && /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2B00}-\u{2BFF}]/u.test(v.char));
    if (!allEmoji) {
      return { status: "blocked", reason: "caption checks failed: NON_ASCII (non-emoji characters)" };
    }
    return { status: "pass", reason: "content-gate: emoji-only non-ASCII (episode marker / brand paw, by design)" };
  }
  return { status: "pass", reason: "content-gate clean" };
}
