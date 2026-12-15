// vm-worker.mjs — the @cougars pipeline's hands on this VM
// (US-CGR-005). Claims cougars_vm_jobs rows through the n8n public
// API and executes them: queue_sync, media_post, generation_batch,
// append_follower_log, record_post, render_review_queue.
//
// The worker never writes registry verdicts, never touches the X API,
// and never retries a safety failure. Pure helpers are pinned by
// tests/vm-worker.test.mjs.
//
// Usage:
//   node src/vm-worker.mjs --once     claim and run one job, then exit
//   node src/vm-worker.mjs --watch    poll forever (30s interval)
//   node src/vm-worker.mjs --status   print table ids + pending counts
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ensureTunnel, getAllRows, insertRow, updateRow } from "./n8n-api.mjs";
import { denverParts, classifyCaptionViolations } from "./poster-core.mjs";
import {
  parseExtensionQueue,
  classifyGateExit,
  reviewRowFor,
  buildEpisodeRow,
  buildTextRow,
} from "./queue-scan.mjs";

const run = promisify(execFile);
const HOME = os.homedir();
export const GOAL = path.join(HOME, "workspace/goals/income-growth-engine-run-by-muse");
export const PATHS = {
  queueDir: path.join(GOAL, "hidden_files/cougars-own-content-queue"),
  inboxDir: path.join(GOAL, "hidden_files/cougars-image-pool-inbox"),
  registry: path.join(GOAL, "files/cougars-image-registry.yaml"),
  gateChecker: path.join(HOME, "workspace/tools/cougars-image-gate/check_cougars_image_gate.py"),
  contentChecker: path.join(HOME, "workspace/tools/content-gate/check_content.py"),
  extQueue: path.join(GOAL, "hidden_files/cougars-queue-extension.md"),
  followerLog: path.join(GOAL, "hidden_files/cougars-follower-log.md"),
  reviewFile: path.join(GOAL, "hidden_files/cougars-review-queue.md"),
  pipelineLog: path.join(GOAL, "hidden_files/cougars-pipeline-log.md"),
  buildLog: path.join(GOAL, "hidden_files/cougars-launch-build-log.md"),
  slots: path.join(GOAL, "hidden_files/posting-slots/slots.py"),
  desktopSsh: path.join(HOME, ".ssh/desktop-ssh.sh"),
};

// ------------------------------------------------------------------
// Pure helpers (pinned by tests)
// ------------------------------------------------------------------

export function claimNext(jobs) {
  const queued = jobs
    .filter((j) => j.status === "queued")
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  return queued[0] || null;
}

export function isStaleClaim(job, now, staleMin = 10) {
  if (job.status !== "claimed" || !job.claimed_at) return false;
  return now.getTime() - new Date(job.claimed_at).getTime() > staleMin * 60000;
}

export function followerLogAppend(text, { date, followers, following, source }) {
  // First writer wins: a row for the date already present (written by
  // an engagement session or an earlier pipeline run) is left alone.
  const rowRe = new RegExp(`\\|\\s*${date}[\\s|]`);
  if (rowRe.test(text)) return { changed: false, text };
  const row = `| ${date} | ${followers} | ${following ?? "—"} | ${source} |\n`;
  return { changed: true, text: text.replace(/\s*$/, "\n") + row };
}

export function parseContentCheckOutput(stdout) {
  // Maps check_content.py FAIL lines onto the violation codes the
  // caption profile in poster-core.mjs classifies.
  const violations = [];
  for (const line of String(stdout).split("\n")) {
    const m = line.match(/^FAIL: line \d+: (.+)$/);
    if (!m) continue;
    const what = m[1];
    if (/em dash|en dash|spaced double hyphen/.test(what)) violations.push({ code: "EM_DASH" });
    else if (/semicolon/.test(what)) violations.push({ code: "SEMICOLON" });
    else if (/non-ASCII character U\+([0-9A-F]+)/.test(what)) {
      const cp = parseInt(what.match(/U\+([0-9A-F]+)/)[1], 16);
      violations.push({ code: "NON_ASCII", char: String.fromCodePoint(cp) });
    } else if (/stock AI word/.test(what)) violations.push({ code: "STOCK_WORD" });
    else if (/placeholder/.test(what)) violations.push({ code: "PLACEHOLDER" });
    else violations.push({ code: "OTHER" });
  }
  return violations;
}

export function buildMediaPosterScript({ caption, imageBase64, imageName, mime }) {
  // Page script for the CDP harness (evalfile). Verifies the account
  // switcher, attaches the image through a DataTransfer on the file
  // input, verifies the composer thumbnail, fills and verifies the
  // caption, and clicks Post. Returns a JSON string.
  return `(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const TEXT = ${JSON.stringify(caption)};
  const pageText = (document.body && document.body.innerText) || '';
  if (/account has been locked|verify you are human|unusual activity|temporarily restricted/i.test(pageText)) {
    return JSON.stringify({ err: 'SAFETY_STOP', why: 'lock/captcha marker on page' });
  }
  const sw = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
  const who = sw ? (sw.innerText || '') : '';
  if (!/@cougars/.test(who)) return JSON.stringify({ err: 'wrong_account', who });
  let box = null;
  for (let i = 0; i < 30; i++) { box = document.querySelector('[data-testid="tweetTextarea_0"]'); if (box) break; await sleep(1000); }
  if (!box) return JSON.stringify({ err: 'no_textbox' });
  box.scrollIntoView({ block: 'center' }); await sleep(600); box.focus(); await sleep(500);
  const bin = atob(${JSON.stringify(imageBase64)});
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const file = new File([new Blob([bytes], { type: ${JSON.stringify(mime)} })], ${JSON.stringify(imageName)}, { type: ${JSON.stringify(mime)} });
  const input = document.querySelector('input[type="file"][data-testid="fileInput"]') || document.querySelector('input[type="file"]');
  if (!input) return JSON.stringify({ err: 'no_file_input' });
  const dt = new DataTransfer(); dt.items.add(file);
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  input.dispatchEvent(new Event('input', { bubbles: true }));
  let thumb = false;
  for (let i = 0; i < 20; i++) {
    await sleep(1000);
    const att = document.querySelector('[data-testid="attachments"]');
    if (att && (att.querySelector('img') || att.querySelector('video') || att.querySelector('[data-testid="mediaRemoveButton"]') || att.querySelector('button[aria-label*="Remove"]'))) { thumb = true; break; }
  }
  if (!thumb) return JSON.stringify({ err: 'thumbnail_missing' });
  document.execCommand('selectAll', false, null); document.execCommand('delete', false, null); await sleep(300);
  document.execCommand('insertText', false, TEXT);
  await sleep(1200);
  const got = (box.innerText || '').trim();
  if (got !== TEXT.trim()) return JSON.stringify({ err: 'text_mismatch', got: got.slice(0, 300) });
  const btn = document.querySelector('[data-testid="tweetButtonInline"]') || document.querySelector('[data-testid="tweetButton"]');
  if (!btn) return JSON.stringify({ err: 'no_post_btn' });
  if (btn.getAttribute('aria-disabled') === 'true') return JSON.stringify({ err: 'post_btn_disabled' });
  btn.click(); await sleep(4500);
  const boxAfter = document.querySelector('[data-testid="tweetTextarea_0"]');
  const cleared = !boxAfter || !(boxAfter.innerText || '').trim();
  return JSON.stringify({ posted: true, cleared, who });
})()`;
}

export function buildProfileVerifyScript() {
  // Reads the newest post on the @cougars profile: its /status/ link
  // and text, for read-back verification of a media post.
  return `(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 20; i++) { if (document.querySelector('article')) break; await sleep(1000); }
  const sw = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
  const who = sw ? (sw.innerText || '') : '';
  if (!/@cougars/.test(who)) return JSON.stringify({ err: 'wrong_account', who });
  const art = document.querySelector('article');
  if (!art) return JSON.stringify({ err: 'no_article', who });
  const link = art.querySelector('a[href*="/status/"]');
  const href = link ? link.getAttribute('href') : '';
  const m = href.match(/\\/status\\/(\\d+)/);
  return JSON.stringify({ who, post_id: m ? m[1] : '', url: m ? 'https://x.com' + href.split('/analytics')[0] : '', text: (art.innerText || '').slice(0, 400) });
})()`;
}

// ------------------------------------------------------------------
// Table access
// ------------------------------------------------------------------

function loadTableIds() {
  const p = path.join(HOME, "workspace/cougars-pipeline/n8n/cougars-tables.json");
  const ids = JSON.parse(fs.readFileSync(p, "utf8"));
  return ids;
}

async function upsertByKey(tableId, keyField, row) {
  const rows = await getAllRows(tableId);
  const existing = rows.find((r) => r[keyField] === row[keyField]);
  if (existing) {
    const { created_at, ...fields } = row;
    await updateRow(tableId, existing.id, { ...fields, updated_at: new Date().toISOString() });
    return "updated";
  }
  await insertRow(tableId, row);
  return "inserted";
}

async function setStateMany(ids, entries) {
  const rows = await getAllRows(ids.state);
  for (const [key, value] of Object.entries(entries)) {
    const existing = rows.find((r) => r.key === key);
    if (existing) await updateRow(ids.state, existing.id, { value: String(value), updated_at: new Date().toISOString() });
    else await insertRow(ids.state, { key, value: String(value), updated_at: new Date().toISOString() });
  }
}

// ------------------------------------------------------------------
// Executors
// ------------------------------------------------------------------

async function runGateChecker(imagePath) {
  try {
    const { stdout } = await run("python3", [PATHS.gateChecker, "--image", imagePath], { timeout: 60000 });
    return classifyGateExit(0, stdout.trim().split("\n")[0]);
  } catch (e) {
    const code = typeof e.code === "number" ? e.code : 2;
    const out = `${e.stdout || ""}`;
    const failLine = out.split("\n").find((l) => l.startsWith("FAIL ")) || "";
    return classifyGateExit(code, failLine.replace(/^FAIL [^:]+: /, "") || undefined);
  }
}

async function runCaptionCheck(caption) {
  const tmp = path.join(os.tmpdir(), `coug-caption-${crypto.randomUUID()}.txt`);
  fs.writeFileSync(tmp, caption, "utf8");
  try {
    await run("python3", [PATHS.contentChecker, tmp, "--type", "social", "--strict"], { timeout: 60000 });
    return { status: "pass", reason: "content-gate clean" };
  } catch (e) {
    const violations = parseContentCheckOutput(e.stdout || "");
    if (!violations.length) return { status: "blocked", reason: "content checker errored without a parseable verdict" };
    const c = classifyCaptionViolations(violations);
    return { status: c.status, reason: c.reason };
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

async function loadRegistryEntries() {
  // Reuse the gate checker's own parser so the registry subset is
  // interpreted by exactly one implementation.
  const py = [
    "import json,sys",
    `sys.path.insert(0, ${JSON.stringify(path.dirname(PATHS.gateChecker))})`,
    "import check_cougars_image_gate as g",
    `reg = g.load_registry(${JSON.stringify(PATHS.registry)})`,
    "print(json.dumps(reg['entries']))",
  ].join("\n");
  const { stdout } = await run("python3", ["-c", py], { timeout: 60000 });
  return JSON.parse(stdout);
}

function sha256File(p) {
  return crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
}

async function execQueueSync(ids) {
  const now = new Date();
  const today = denverParts(now).date;
  const registry = await loadRegistryEntries();
  const counts = { scanned: 0, pass: 0, blocked: 0, awaiting_review: 0, text_rows: 0 };

  const folders = [];
  if (fs.existsSync(PATHS.queueDir)) {
    for (const name of fs.readdirSync(PATHS.queueDir)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(name)) folders.push(name);
    }
  }
  folders.sort();

  for (const date of folders) {
    const dir = path.join(PATHS.queueDir, date);
    let meta = {};
    try {
      meta = JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf8"));
    } catch (e) {
      /* meta is advisory; file presence rules */
    }
    const episode = meta.episode || 0;
    for (const beat of ["a", "b"]) {
      const imgName = episode ? `ep${episode}-${beat}.png` : null;
      const imgPath = imgName ? path.join(dir, imgName) : null;
      if (!imgPath || !fs.existsSync(imgPath)) continue;
      const capPath = path.join(dir, `ep${episode}-${beat}.caption.txt`);
      const caption = fs.existsSync(capPath) ? fs.readFileSync(capPath, "utf8").trim() : "";
      counts.scanned++;
      const hash = sha256File(imgPath);
      const gate = await runGateChecker(imgPath);
      const captionCheck = caption ? await runCaptionCheck(caption) : { status: "blocked", reason: "caption file missing" };
      if (gate.gate_status === "pass") counts.pass++;
      else counts.blocked++;
      const row = buildEpisodeRow({ date, episode, beat, imagePath: imgPath, imageHash: hash, caption, gate, captionCheck, todayStr: today });
      // Never resurrect a terminal row: posted/blocked items keep the
      // status the poster/verifier gave them.
      const existing = (await getAllRows(ids.queue)).find((r) => r.item_id === row.item_id);
      if (existing && ["posted", "dispatching", "blocked_gate", "blocked_caption", "failed", "shadow_dispatch"].includes(existing.status)) {
        await updateRow(ids.queue, existing.id, {
          gate_status: row.gate_status, gate_reason: row.gate_reason,
          caption_status: row.caption_status, caption_reason: row.caption_reason,
          image_hash: hash, updated_at: new Date().toISOString(),
        });
      } else {
        await upsertByKey(ids.queue, "item_id", row);
      }
      const entry = registry[hash] || null;
      const rrow = reviewRowFor({ hash, file: imgPath, surface: "post", landedAt: `${date}T00:00:00Z`, entry });
      if (!entry) counts.awaiting_review++;
      await upsertByKey(ids.review, "hash", rrow);
    }
  }

  // Pool inbox (generation output landing zone): hash + review-queue
  // only. Inbox images join the content queue only when a dated
  // episode folder adopts them (production's job), never directly.
  if (fs.existsSync(PATHS.inboxDir)) {
    for (const day of fs.readdirSync(PATHS.inboxDir)) {
      const dir = path.join(PATHS.inboxDir, day);
      if (!fs.statSync(dir).isDirectory()) continue;
      for (const name of fs.readdirSync(dir)) {
        if (!/\.(png|jpe?g|webp)$/i.test(name)) continue;
        const p = path.join(dir, name);
        const hash = sha256File(p);
        const entry = registry[hash] || null;
        if (!entry) counts.awaiting_review++;
        await upsertByKey(ids.review, "hash", reviewRowFor({ hash, file: p, surface: "post", landedAt: `${day}T00:00:00Z`, entry }));
      }
    }
  }

  // Text queue: day posts from the extension file. The next unposted
  // day is tracked in pipeline state by the poster/verifier; the sync
  // files every written day from (next_text_day) forward, dated by
  // Denver tomorrow + offset so the poster's future-folder rule and
  // the day cadence line up.
  const stateRows = await getAllRows(ids.state);
  const state = Object.fromEntries(stateRows.map((r) => [r.key, r.value]));
  const nextDay = Number(state.next_text_day || 29);
  if (fs.existsSync(PATHS.extQueue)) {
    const days = parseExtensionQueue(fs.readFileSync(PATHS.extQueue, "utf8"));
    const tomorrow = new Date(now.getTime() + 86400000);
    const baseDate = denverParts(tomorrow).date;
    let offset = 0;
    for (const d of days) {
      if (d.day < nextDay) continue;
      const dateObj = new Date(`${baseDate}T12:00:00Z`);
      dateObj.setUTCDate(dateObj.getUTCDate() + offset++);
      const date = dateObj.toISOString().slice(0, 10);
      const captionCheck = await runCaptionCheck(d.text);
      const row = buildTextRow({ day: d.day, date, text: d.text, captionCheck });
      const existing = (await getAllRows(ids.queue)).find((r) => r.item_id === row.item_id);
      if (!existing) {
        await insertRow(ids.queue, row);
        counts.text_rows++;
      }
    }
  }

  // Pool accounting for the refill trigger + gate-keeper state.
  const { poolCount } = await import("./poster-core.mjs");
  const allQueue = await getAllRows(ids.queue);
  await setStateMany(ids, {
    postable_pool_count: poolCount(allQueue),
    last_queue_sync_at: now.toISOString(),
    last_queue_sync_counts: JSON.stringify(counts),
  });
  return { status: "done", data: counts };
}

async function desktopSsh(args, timeoutMs = 120000) {
  const { stdout } = await run(PATHS.desktopSsh, args, { timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 });
  return stdout;
}

async function execMediaPost(ids, job, payload) {
  const itemId = payload.item_id;
  const queue = await getAllRows(ids.queue);
  const item = queue.find((r) => r.item_id === itemId);
  if (!item) return { status: "failed", error_code: "ITEM_NOT_FOUND", data: { item_id: itemId } };
  // Video items flow through this same job shape (media_type is on
  // the payload and the queue row), but no video posting workflow
  // exists yet — Jesse's explicit-video track is scoped separately.
  // Refuse named, never attempt an image post with video bytes.
  const mediaType = resolveMediaType(item, payload);
  if (mediaType === "video") {
    return { status: "failed", error_code: "VIDEO_ROUTE_NOT_ENABLED", data: { item_id: itemId, note: "video item type accepted by the pipeline shape; posting awaits the separate video track workflow" } };
  }
  // Last-moment gate re-verification (US-CGR-005): the exact bytes
  // are re-checked at post time, not only at queue time.
  const gate = await runGateChecker(item.image_path);
  if (gate.gate_status !== "pass") {
    return { status: "failed", error_code: "GATE_BLOCKED", data: { item_id: itemId, gate_reason: gate.gate_reason } };
  }
  const imageBase64 = fs.readFileSync(item.image_path).toString("base64");
  const imageName = path.basename(item.image_path);
  const mime = imageName.toLowerCase().endsWith(".jpg") || imageName.toLowerCase().endsWith(".jpeg") ? "image/jpeg" : "image/png";
  const script = buildMediaPosterScript({ caption: item.caption, imageBase64, imageName, mime });
  const tmpScript = path.join(os.tmpdir(), `coug-media-${crypto.randomUUID()}.js`);
  fs.writeFileSync(tmpScript, script, "utf8");
  try {
    // Stage the script on the desktop and run it on the home tab.
    await desktopSsh(["powershell", "-NoProfile", "-Command", `New-Item -ItemType Directory -Force C:\\Users\\stay\\Documents\\Claude\\cdp\\pipeline | Out-Null`], 60000);
    await run("scp", ["-o", "ProxyCommand=nc -X connect -x " + proxySpec() + " %h %p", "-i", path.join(HOME, ".ssh/desktop_jesse_ed25519"), tmpScript, "stay@100.92.127.117:C:/Users/stay/Documents/Claude/cdp/pipeline/poster.js"], { timeout: 60000 });
    await desktopSsh(["powershell", "-NoProfile", "-Command", "cd C:\\Users\\stay\\Documents\\Claude\\cdp; node cdp.mjs nav x.com https://x.com/home"], 90000);
    const out = await desktopSsh(["powershell", "-NoProfile", "-Command", "cd C:\\Users\\stay\\Documents\\Claude\\cdp; node cdp.mjs evalfile x.com pipeline/poster.js"], 180000);
    const result = JSON.parse(out.trim().split("\n").pop());
    const parsed = JSON.parse(result);
    if (parsed.err === "wrong_account") return { status: "failed", error_code: "WRONG_ACCOUNT", data: { who: parsed.who } };
    if (parsed.err === "SAFETY_STOP") return { status: "failed", error_code: "SAFETY_STOP", data: { why: parsed.why } };
    if (parsed.err) return { status: "failed", error_code: String(parsed.err).toUpperCase(), data: parsed };
    if (!parsed.posted) return { status: "failed", error_code: "POST_UNCONFIRMED", data: parsed };
    // Read-back verification on the profile.
    await desktopSsh(["powershell", "-NoProfile", "-Command", "cd C:\\Users\\stay\\Documents\\Claude\\cdp; node cdp.mjs nav x.com https://x.com/cougars"], 90000);
    const vScript = path.join(os.tmpdir(), `coug-verify-${crypto.randomUUID()}.js`);
    fs.writeFileSync(vScript, buildProfileVerifyScript(), "utf8");
    await run("scp", ["-o", "ProxyCommand=nc -X connect -x " + proxySpec() + " %h %p", "-i", path.join(HOME, ".ssh/desktop_jesse_ed25519"), vScript, "stay@100.92.127.117:C:/Users/stay/Documents/Claude/cdp/pipeline/verify.js"], { timeout: 60000 });
    const vOut = await desktopSsh(["powershell", "-NoProfile", "-Command", "cd C:\\Users\\stay\\Documents\\Claude\\cdp; node cdp.mjs evalfile cougars pipeline/verify.js"], 120000);
    const vParsed = JSON.parse(JSON.parse(vOut.trim().split("\n").pop()));
    fs.rmSync(vScript, { force: true });
    const captionHead = item.caption.replace(/\s+/g, " ").slice(0, 40);
    const verified = Boolean(vParsed.post_id) && (vParsed.text || "").replace(/\s+/g, " ").includes(captionHead.slice(0, 25));
    if (!verified) return { status: "failed", error_code: "VERIFY_FAILED", data: { profile_read: vParsed } };
    return { status: "done", data: { item_id: itemId, post_id: vParsed.post_id, post_url: vParsed.url, verified: true } };
  } catch (e) {
    return { status: "failed", error_code: "DESKTOP_TRANSPORT", data: { item_id: itemId, error: String(e.message || e).slice(0, 300) } };
  } finally {
    fs.rmSync(tmpScript, { force: true });
  }
}

function proxySpec() {
  const hp = (process.env.HTTPS_PROXY || "").replace(/^[^:]+:\/\//, "").replace(/^.*@/, "");
  return `${hp.split(":")[0]}:3130`;
}

const SCENE_TEMPLATES = [
  { character: "Vivian", seed: 5801, scene: "laughing over coffee on a sunlit cafe patio, sunglasses pushed up on her head, candid moment" },
  { character: "Brooke", seed: 4505, scene: "standing by a lake dock at golden hour holding a fishing rod, relaxed smile, wind in her hair" },
  { character: "Dana", seed: 4402, scene: "browsing a farmers market stall of flowers, holding a paper bag of peaches, mid-laugh" },
  { character: "Kayla", seed: 3303, scene: "leaning on a vintage truck at a desert overlook, denim jacket, looking out at the view" },
  { character: "Vivian", seed: 5801, scene: "toasting with a wine glass at an outdoor dinner table with friends cropped out of frame, evening light" },
  { character: "Brooke", seed: 4505, scene: "walking a sandy trail in hiking boots and a flannel shirt, backpack on one shoulder, candid stride" },
];
const GATE_STYLE_BLOCK =
  "candid smartphone photo, shot on a phone camera, natural skin texture with visible pores and minor imperfections, slightly imperfect natural lighting, photographic grain, no beauty filter, no airbrushing, unposed documentary feel";

// THE generation route (Jesse, Dec 8, 2026, 22:54): the local FLUX
// route is the single standard for ALL @cougars images — desktop
// ComfyUI serving FLUX.1-schnell GGUF Q4, driven by
// gen_batch_comfy.py, finished with finish_photo.py. No alternate
// generator (no SD1.5/SDXL gen_batch*.py, no cloud route) may be
// called from any workflow path; if this route is down the job
// fails with the reason, it never falls back.
export const GENERATION_ROUTE = {
  id: "flux-comfyui-local",
  engine: "FLUX.1-schnell GGUF Q4 under ComfyUI (desktop, port 8188)",
  driver: "gen_batch_comfy.py",
  python: "C:\\Users\\stay\\freegen\\comfy-venv\\Scripts\\python.exe",
  width: 768,
  height: 768,
  steps: 4,
  finish: { downscale_to: 384, grain: 0.03, tool: "finish_photo.py" },
};

export function buildFluxJobs({ blocks, batchSize, rotation, stamp }) {
  // Pure: the gen_batch_comfy.py jobs array for one batch. Job outs
  // are the RAW renders (<name>-raw.png); the finish pass produces
  // the judged files (<name>.png) via buildFinishScript.
  const jobs = [];
  for (let i = 0; i < batchSize; i++) {
    const t = SCENE_TEMPLATES[(rotation + i) % SCENE_TEMPLATES.length];
    const block = blocks[t.character];
    if (!block) return { error: "CHARACTERS_PARSE", missing: t.character };
    jobs.push({
      prompt: `${block} ${t.scene}. ${GATE_STYLE_BLOCK}`,
      seed: t.seed + rotation * 7 + i,
      width: GENERATION_ROUTE.width,
      height: GENERATION_ROUTE.height,
      steps: GENERATION_ROUTE.steps,
      out: `C:\\Users\\stay\\freegen\\out\\pipeline-${stamp}-${i}-raw.png`,
    });
  }
  return { jobs };
}

export function buildFinishScript(jobs) {
  // Pure: the desktop finish pass, mirroring the proven finish_flux*
  // pattern — downscale the raw render, then finish_photo.py grain.
  const pairs = jobs.map((j) => {
    const raw = j.out;
    const fin = raw.replace(/-raw\.png$/i, ".png");
    const small = raw.replace(/-raw\.png$/i, "-small.png");
    return { raw, small, fin, seed: j.seed };
  });
  const lines = [
    "import subprocess",
    "from PIL import Image",
    `py = r"${GENERATION_ROUTE.python}"`,
    'base = r"C:\\Users\\stay\\freegen"',
    `pairs = ${JSON.stringify(pairs)}`,
    "for p in pairs:",
    "    im = Image.open(p['raw']).convert('RGB')",
    `    im.resize((${GENERATION_ROUTE.finish.downscale_to}, ${GENERATION_ROUTE.finish.downscale_to}), Image.LANCZOS).save(p['small'])`,
    `    r = subprocess.run([py, base + r"\\finish_photo.py", p['small'], p['fin'], "${GENERATION_ROUTE.finish.grain}", str(p['seed'])], capture_output=True, text=True)`,
    "    print(p['fin'], r.stdout.strip(), r.stderr.strip()[-200:])",
    'print("DONE")',
  ];
  return lines.join("\n");
}

export function resolveMediaType(item, payload) {
  // The media executor's view of an item's media: the dispatch
  // payload wins, then the queue row. Video is a first-class value
  // here so the future video item type flows through the same job
  // shape; execMediaPost refuses it with a named error until the
  // video track's own workflow exists (Jesse, Dec 8, 2026: video
  // testing is a separate track, not part of this build).
  if (payload && payload.media_type) return payload.media_type;
  if (item && item.media_type) return item.media_type;
  if (item && item.kind === "episode_image") return "image";
  if (item && (item.kind === "video" || item.kind === "episode_video")) return "video";
  return "";
}

async function execGenerationBatch(ids, job, payload) {
  const batchSize = Math.min(Number(payload.batch_size || 4), 6);
  const rotation = Number(payload.rotation || 0);
  // Locked character blocks come from the desktop's characters.md —
  // the same source the production job uses verbatim. If it cannot be
  // read or parsed, the job fails with the reason; nothing is
  // generated from invented descriptions.
  let charactersMd;
  try {
    const dest = path.join(os.tmpdir(), `coug-characters-${crypto.randomUUID()}.md`);
    await run("scp", ["-o", "ProxyCommand=nc -X connect -x " + proxySpec() + " %h %p", "-i", path.join(HOME, ".ssh/desktop_jesse_ed25519"), "stay@100.92.127.117:C:/Users/stay/freegen/characters.md", dest], { timeout: 60000 });
    charactersMd = fs.readFileSync(dest, "utf8");
    fs.rmSync(dest, { force: true });
  } catch (e) {
    return { status: "failed", error_code: "CHARACTERS_UNREADABLE", data: { error: String(e.message || e).slice(0, 200) } };
  }
  const blocks = {};
  for (const name of ["Vivian", "Brooke", "Dana", "Kayla"]) {
    const re = new RegExp(`##?\\s*${name}[^\\n]*\\n([\\s\\S]*?)(?=\\n##?\\s*\\w|$)`);
    const m = charactersMd.match(re);
    if (m) blocks[name] = m[1].trim().split("\n").slice(0, 6).join(" ");
  }
  const stamp = String(Date.now());
  const built = buildFluxJobs({ blocks, batchSize, rotation, stamp });
  if (built.error) return { status: "failed", error_code: built.error, data: { missing: built.missing } };
  const jobs = built.jobs;
  const jobsFile = path.join(os.tmpdir(), `coug-jobs-${crypto.randomUUID()}.json`);
  fs.writeFileSync(jobsFile, JSON.stringify(jobs, null, 2), "utf8"); // no BOM: the driver loads with plain json.load
  const finishFile = path.join(os.tmpdir(), `coug-finish-${crypto.randomUUID()}.py`);
  fs.writeFileSync(finishFile, buildFinishScript(jobs), "utf8");
  const scpArgs = (local, remote) => ["-o", "ProxyCommand=nc -X connect -x " + proxySpec() + " %h %p", "-i", path.join(HOME, ".ssh/desktop_jesse_ed25519"), local, `stay@100.92.127.117:${remote}`];
  try {
    await run("scp", scpArgs(jobsFile, "C:/Users/stay/freegen/jobs_pipeline_flux.json"), { timeout: 60000 });
    await run("scp", scpArgs(finishFile, "C:/Users/stay/freegen/finish_pipeline.py"), { timeout: 60000 });
    // The FLUX route needs the ComfyUI server on 8188. If it is down,
    // start it detached (desktop-run pattern: never an SSH-held
    // process) and wait for it; if it never answers, fail named —
    // there is no fallback generator.
    const health = `try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 http://127.0.0.1:8188/system_stats).StatusCode } catch { 'down' }`;
    let up = await desktopSsh(["powershell", "-NoProfile", "-Command", health], 30000).catch(() => "down");
    if (!up.includes("200")) {
      const start = `Start-Process -FilePath C:\\Users\\stay\\freegen\\comfy-venv\\Scripts\\python.exe -ArgumentList "C:\\Users\\stay\\freegen\\ComfyUI\\main.py --port 8188" -WorkingDirectory C:\\Users\\stay\\freegen\\ComfyUI -RedirectStandardOutput C:\\Users\\stay\\freegen\\logs\\comfy-pipeline.log -RedirectStandardError C:\\Users\\stay\\freegen\\logs\\comfy-pipeline.err -WindowStyle Hidden; 'started'`;
      await desktopSsh(["powershell", "-NoProfile", "-Command", start], 60000);
      const startDeadline = Date.now() + 3 * 60000;
      while (Date.now() < startDeadline) {
        await new Promise((r) => setTimeout(r, 20000));
        up = await desktopSsh(["powershell", "-NoProfile", "-Command", health], 30000).catch(() => "down");
        if (up.includes("200")) break;
      }
    }
    if (!up.includes("200")) {
      return { status: "failed", error_code: "COMFY_UNAVAILABLE", data: { route: GENERATION_ROUTE.id, note: "ComfyUI did not answer on 8188; no fallback generator exists by design" } };
    }
    // Launch the FLUX batch detached and poll the out folder with
    // short calls; never hold the desktop agent on a long job.
    const launch = `Start-Process -FilePath ${GENERATION_ROUTE.python} -ArgumentList "gen_batch_comfy.py --jobs jobs_pipeline_flux.json" -WorkingDirectory C:\\Users\\stay\\freegen -RedirectStandardOutput C:\\Users\\stay\\freegen\\logs\\pipeline-flux.log -RedirectStandardError C:\\Users\\stay\\freegen\\logs\\pipeline-flux.err -WindowStyle Hidden; 'launched gen_batch_comfy.py'`;
    await desktopSsh(["powershell", "-NoProfile", "-Command", launch], 60000);
    const expectedRaw = jobs.map((j) => path.basename(j.out));
    const deadline = Date.now() + 45 * 60000;
    let foundRaw = [];
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 60000));
      const listing = await desktopSsh(["powershell", "-NoProfile", "-Command", "Get-ChildItem C:\\Users\\stay\\freegen\\out -Filter pipeline-*-raw.png | Select-Object -ExpandProperty Name"], 60000).catch(() => "");
      foundRaw = expectedRaw.filter((n) => listing.includes(n));
      if (foundRaw.length === expectedRaw.length) break;
    }
    if (!foundRaw.length) return { status: "failed", error_code: "GENERATION_NO_OUTPUT", data: { route: GENERATION_ROUTE.id, expected: expectedRaw } };
    // Finish pass (downscale + finish_photo.py grain) — runs only
    // over the raw files that actually landed.
    const landed = jobs.filter((j) => foundRaw.includes(path.basename(j.out)));
    fs.writeFileSync(finishFile, buildFinishScript(landed), "utf8");
    await run("scp", scpArgs(finishFile, "C:/Users/stay/freegen/finish_pipeline.py"), { timeout: 60000 });
    await desktopSsh(["powershell", "-NoProfile", "-Command", `${GENERATION_ROUTE.python} C:\\Users\\stay\\freegen\\finish_pipeline.py`], 300000);
    const expectedFin = landed.map((j) => path.basename(j.out).replace(/-raw\.png$/i, ".png"));
    const finListing = await desktopSsh(["powershell", "-NoProfile", "-Command", "Get-ChildItem C:\\Users\\stay\\freegen\\out -Filter pipeline-*.png | Select-Object -ExpandProperty Name"], 60000).catch(() => "");
    const found = expectedFin.filter((n) => finListing.includes(n));
    if (!found.length) return { status: "failed", error_code: "FINISH_NO_OUTPUT", data: { route: GENERATION_ROUTE.id, expected: expectedFin } };
    const today = denverParts(new Date()).date;
    const inbox = path.join(PATHS.inboxDir, today);
    fs.mkdirSync(inbox, { recursive: true });
    for (const name of found) {
      await run("scp", ["-o", "ProxyCommand=nc -X connect -x " + proxySpec() + " %h %p", "-i", path.join(HOME, ".ssh/desktop_jesse_ed25519"), `stay@100.92.127.117:C:/Users/stay/freegen/out/${name}`, path.join(inbox, name)], { timeout: 60000 });
    }
    return { status: "done", data: { route: GENERATION_ROUTE.id, generated: found.length, inbox, files: found, note: "FLUX route only (ComfyUI FLUX.1-schnell GGUF + finish_photo.py); outputs land in the review queue at the next queue_sync; nothing is postable until a recorded review passes the gate" } };
  } catch (e) {
    return { status: "failed", error_code: "DESKTOP_TRANSPORT", data: { error: String(e.message || e).slice(0, 300) } };
  } finally {
    fs.rmSync(jobsFile, { force: true });
    fs.rmSync(finishFile, { force: true });
  }
}

async function execAppendFollowerLog(ids, job, payload) {
  const text = fs.existsSync(PATHS.followerLog) ? fs.readFileSync(PATHS.followerLog, "utf8") : "";
  const r = followerLogAppend(text, {
    date: payload.date,
    followers: payload.followers,
    following: payload.following,
    source: payload.source || "live profile read via desktop Brave (n8n pipeline x_profile_read)",
  });
  if (r.changed) fs.writeFileSync(PATHS.followerLog, r.text, "utf8");
  return { status: "done", data: { appended: r.changed, date: payload.date, followers: payload.followers } };
}

async function execRecordPost(ids, job, payload) {
  const queue = await getAllRows(ids.queue);
  const item = queue.find((r) => r.item_id === payload.item_id);
  if (!item) return { status: "failed", error_code: "ITEM_NOT_FOUND", data: payload };
  const at = item.posted_at ? item.posted_at.slice(0, 16).replace("T", " ") : "";
  let ledger = "skipped (no posted_at)";
  if (at) {
    try {
      await run("python3", [PATHS.slots, "record", "--surface", "x:@cougars", "--at", at, "--label", `cougars pipeline ${item.item_id}`], { timeout: 30000 });
      ledger = "recorded";
    } catch (e) {
      ledger = `failed: ${String(e.message || e).slice(0, 120)}`;
    }
  }
  const line = `- ${new Date().toISOString()} — posted ${item.item_id} (${item.kind}) ${item.posted_url || ""} via n8n pipeline; slot ledger: ${ledger}.\n`;
  fs.appendFileSync(PATHS.pipelineLog, line, "utf8");
  return { status: "done", data: { item_id: item.item_id, ledger } };
}

async function execRenderReviewQueue(ids) {
  const rows = (await getAllRows(ids.review)).sort((a, b) => String(a.landed_at).localeCompare(String(b.landed_at)));
  const awaiting = rows.filter((r) => r.status === "awaiting_review");
  const recorded = rows.filter((r) => r.status === "recorded");
  const lines = [
    "# @cougars — image review queue (rendered by the n8n pipeline)",
    "",
    "Reviewers: view each awaiting image at full size, score anatomy / faces / realism",
    "against files/cougars-launch/16-image-quality-gate.md, and append the entry to",
    "files/cougars-image-registry.yaml. The pipeline copies verdicts FROM the registry",
    "at the next queue_sync — it never writes them. Jesse's glance test outranks any",
    "agent pass; his per-image overrule is his alone.",
    "",
    `## Awaiting review (${awaiting.length})`,
    "",
    ...awaiting.map((r) => `- [ ] ${r.file} — hash ${String(r.hash).slice(0, 12)}… landed ${r.landed_at}`),
    "",
    `## Recorded (${recorded.length})`,
    "",
    ...recorded.map((r) => `- ${r.file} — ${r.verdict} (anatomy ${r.anatomy} / faces ${r.faces} / realism ${r.realism}) by ${r.reviewer} on ${r.reviewed_at}`),
    "",
  ];
  fs.writeFileSync(PATHS.reviewFile, lines.join("\n"), "utf8");
  return { status: "done", data: { awaiting: awaiting.length, recorded: recorded.length } };
}

const EXECUTORS = {
  queue_sync: execQueueSync,
  media_post: execMediaPost,
  generation_batch: execGenerationBatch,
  append_follower_log: execAppendFollowerLog,
  record_post: execRecordPost,
  render_review_queue: execRenderReviewQueue,
};

// ------------------------------------------------------------------
// Main loop
// ------------------------------------------------------------------

async function processOne(ids) {
  const jobs = await getAllRows(ids.vmJobs);
  const now = new Date();
  // Reclaim stale claims (extension-jobs-reclaim shape, 10 minutes).
  for (const j of jobs) {
    if (isStaleClaim(j, now)) {
      await updateRow(ids.vmJobs, j.id, { status: "queued", claimed_at: "", notes: "reclaimed after stale claim" });
      j.status = "queued";
    }
  }
  const job = claimNext(jobs);
  if (!job) return false;
  await updateRow(ids.vmJobs, job.id, { status: "claimed", claimed_at: now.toISOString(), attempts: Number(job.attempts || 0) + 1 });
  let payload = {};
  try {
    payload = JSON.parse(job.payload_json || "{}");
  } catch (e) {
    /* payload stays empty */
  }
  const exec = EXECUTORS[job.type];
  let result;
  if (!exec) {
    result = { status: "failed", error_code: "UNKNOWN_JOB_TYPE", data: { type: job.type } };
  } else {
    try {
      result = await exec(ids, job, payload);
    } catch (e) {
      result = { status: "failed", error_code: "EXECUTOR_ERROR", data: { error: String(e.message || e).slice(0, 400) } };
    }
  }
  await updateRow(ids.vmJobs, job.id, {
    status: result.status === "done" ? "done" : "failed",
    finished_at: new Date().toISOString(),
    result_json: JSON.stringify({ job_id: job.job_id, status: result.status, data: result.data || {}, error_code: result.error_code || "" }),
    error_code: result.error_code || "",
  });
  console.log(`[vm-worker] ${job.type} ${job.job_id} -> ${result.status}${result.error_code ? " (" + result.error_code + ")" : ""}`);
  return true;
}

async function main() {
  const args = process.argv.slice(2);
  await ensureTunnel();
  const ids = loadTableIds();
  if (args.includes("--status")) {
    const jobs = await getAllRows(ids.vmJobs);
    console.log(JSON.stringify({ tables: ids, pending: jobs.filter((j) => j.status === "queued").length, claimed: jobs.filter((j) => j.status === "claimed").length }, null, 2));
    return;
  }
  if (args.includes("--watch")) {
    console.log("[vm-worker] watch mode, polling every 30s");
    for (;;) {
      try {
        while (await processOne(ids)) {
          /* drain the queue one at a time */
        }
      } catch (e) {
        console.error("[vm-worker] cycle error:", String(e.message || e).slice(0, 200));
      }
      await new Promise((r) => setTimeout(r, 30000));
    }
  } else {
    const did = await processOne(ids);
    console.log(did ? "[vm-worker] one job processed" : "[vm-worker] no queued jobs");
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error("[vm-worker] fatal:", e.message);
    process.exit(1);
  });
}
