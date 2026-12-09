// queue-scan.mjs — row building + classification for the @cougars
// gate-keeper (US-CGR-002). The pure functions are pinned by
// tests/queue-scan.test.mjs; the scan executor at the bottom is the
// only part that touches the filesystem or the checker binaries, and
// it copies their outcomes into rows — it never invents a verdict.

export function parseExtensionQueue(text) {
  const days = [];
  let current = null;
  for (const line of String(text).split("\n")) {
    const m = line.match(/^Day\s+(\d+):\s*$/);
    if (m) {
      if (current) days.push(current);
      current = { day: Number(m[1]), lines: [] };
    } else if (current) {
      current.lines.push(line);
    }
  }
  if (current) days.push(current);
  return days
    .map((d) => ({ day: d.day, text: d.lines.join("\n").trim() }))
    .filter((d) => d.text.length > 0);
}

export function classifyGateExit(exitCode, reason = "") {
  // The checker is the gate: exit 0 is the only pass. 1 = blocked,
  // 2 = unreadable surface — also blocked, never a silent pass.
  if (exitCode === 0) return { gate_status: "pass", gate_reason: reason || "registry PASS (checker exit 0)" };
  return {
    gate_status: "blocked",
    gate_reason: reason || (exitCode === 2 ? "gate checker ERROR (exit 2): registry or image unreadable" : "gate blocked (checker exit 1)"),
  };
}

export function statusForFolderDate(folderDate, todayStr) {
  // Only future-dated folders are dispatchable. Today's and past
  // folders are inventory: visible to the pool accounting and the
  // review queue, never handed to the poster by the sync. (The
  // pipeline takes over from tomorrow's folder forward; today's
  // folder stays with whatever process already owns today.)
  return folderDate > todayStr ? "queued" : "inventory";
}

export function episodeItemId(date, episode, beat) {
  return `ep${episode}-${beat}@${date}`;
}

export function textItemId(day, date) {
  return `text-day${day}@${date}`;
}

export function reviewRowFor({ hash, file, surface, landedAt, entry }) {
  const base = {
    hash,
    file,
    surface: surface || "post",
    landed_at: landedAt,
    status: "awaiting_review",
    verdict: "",
    anatomy: "",
    faces: "",
    realism: "",
    reviewer: "",
    reviewed_at: "",
    notes: "",
  };
  if (!entry) return base;
  return {
    ...base,
    status: "recorded",
    verdict: entry.verdict || "",
    anatomy: entry.anatomy || "",
    faces: entry.faces || "",
    realism: entry.realism || "",
    reviewer: entry.reviewer || "",
    reviewed_at: entry.date || "",
    notes: "copied from files/cougars-image-registry.yaml at sync time; the registry is the review record",
  };
}

export function buildEpisodeRow({ date, episode, beat, imagePath, imageHash, caption, gate, captionCheck, todayStr }) {
  return {
    item_id: episodeItemId(date, episode, beat),
    kind: "episode_image",
    media_type: "image",
    day: "",
    episode: String(episode),
    beat,
    caption,
    image_path: imagePath,
    image_hash: imageHash,
    gate_status: gate.gate_status,
    gate_reason: gate.gate_reason,
    caption_status: captionCheck.status,
    caption_reason: captionCheck.reason,
    status: statusForFolderDate(date, todayStr),
    priority: beat === "a" ? 20 : 21,
    posted_url: "",
    posted_at: "",
    ext_job_id: "",
    notes: "",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

export function buildTextRow({ day, date, text, captionCheck }) {
  return {
    item_id: textItemId(day, date),
    kind: "text",
    media_type: "",
    day: String(day),
    episode: "",
    beat: "",
    caption: text,
    image_path: "",
    image_hash: "",
    gate_status: "na",
    gate_reason: "",
    caption_status: captionCheck.status,
    caption_reason: captionCheck.reason,
    status: "queued",
    priority: 10,
    posted_url: "",
    posted_at: "",
    ext_job_id: "",
    notes: "",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

export function buildRepostRow({ postId, url, caption, date, captionCheck }) {
  // Feature-repost rows are created by the judgment layer (engagement
  // study) through the worker's queue-repost entry point; the
  // pipeline only dispatches them mechanically.
  return {
    item_id: `repost-${postId}@${date}`,
    kind: "feature_repost",
    media_type: "",
    day: "",
    episode: "",
    beat: "",
    caption: caption || "",
    image_path: "",
    image_hash: "",
    gate_status: "na",
    gate_reason: "",
    caption_status: captionCheck ? captionCheck.status : "pass",
    caption_reason: captionCheck ? captionCheck.reason : "native repost: no caption of ours",
    status: "queued",
    priority: 30,
    posted_url: url,
    posted_at: "",
    ext_job_id: "",
    notes: "",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}
