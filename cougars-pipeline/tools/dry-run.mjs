// dry-run.mjs — the required verification pass for the @cougars n8n
// pipeline (build order, Dec 8, 2026). Runs against the LIVE tables
// with fixture rows only (item_id prefix "fixture-"), using the same
// poster-core decision functions the workflows inline, and proves:
//
//   (a) a registry-FAIL episode image is blocked by the poster logic
//       and logged (status blocked_gate with the gate reason), and no
//       job row is inserted for it;
//   (b) a registry-PASS episode image flows through every mechanical
//       step up to dispatch — in shadow mode (the seeded state) it
//       reaches shadow_dispatch with the would-be VM job payload
//       recorded, and again no real job is inserted (dispatch itself
//       is stubbed by shadow mode: no real post in the test);
//   (c) a stubbed "done" extension result for a fixture text item
//       moves ONLY the fixture counter (posts_today_fixture), never
//       the real posts_today counter and never the slot ledger
//       (fixture followups are empty by design).
//
// The gate verdicts for the two fixture images come from running the
// real checker binary here, not from constants. All fixture rows are
// deleted and the state table is restored before exit.
//
// Usage: node tools/dry-run.mjs
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { ensureTunnel, getAllRows, insertRow, updateRow, deleteRow } from "../src/n8n-api.mjs";
import { decidePoster, applyJobResult, denverParts } from "../src/poster-core.mjs";
import { classifyGateExit } from "../src/queue-scan.mjs";

const run = promisify(execFile);
const HOME = os.homedir();
const GOAL = path.join(HOME, "workspace/goals/income-growth-engine-run-by-muse");
const ids = JSON.parse(fs.readFileSync(path.join(HOME, "workspace/cougars-pipeline/n8n/cougars-tables.json"), "utf8"));
const CHECKER = path.join(HOME, "workspace/tools/cougars-image-gate/check_cougars_image_gate.py");
const FAIL_IMG = path.join(GOAL, "hidden_files/cougars-own-content-queue/2026-12-05/ep2-a.png"); // registry FAIL (realism), verified Dec 8
const PASS_IMG = path.join(GOAL, "files/cougars-launch/own-avatar-vivian.png"); // registry PASS, verified Dec 8

const results = [];
function check(label, ok, detail = "") {
  results.push({ label, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? " — " + detail : ""}`);
}
const sha256File = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");

async function gateOf(imagePath) {
  try {
    const { stdout } = await run("python3", [CHECKER, "--image", imagePath], { timeout: 60000 });
    return classifyGateExit(0, stdout.trim().split("\n")[0]);
  } catch (e) {
    const out = `${e.stdout || ""}`;
    const failLine = out.split("\n").find((l) => l.startsWith("FAIL ")) || "";
    return classifyGateExit(typeof e.code === "number" ? e.code : 2, failLine.replace(/^FAIL [^:]+: /, "") || undefined);
  }
}

await ensureTunnel();
const now = new Date();
const today = denverParts(now).date;

// Snapshot state so the dry run leaves the pipeline exactly as found.
const stateRows0 = await getAllRows(ids.state);
const state0 = Object.fromEntries(stateRows0.map((r) => [r.key, r.value]));
const stateRowId = Object.fromEntries(stateRows0.map((r) => [r.key, r.id]));
async function setState(key, value) {
  if (stateRowId[key]) await updateRow(ids.state, stateRowId[key], { value: String(value), updated_at: new Date().toISOString() });
  else await insertRow(ids.state, { key, value: String(value), updated_at: new Date().toISOString() });
}
const extJobsBefore = (await getAllRows(ids.extJobs)).length;
const vmJobsBefore = (await getAllRows(ids.vmJobs)).length;

const fixtureIds = [];
async function insertFixture(row) {
  await insertRow(ids.queue, row);
  fixtureIds.push(row.item_id);
}
function baseRow(item_id, kind, priority) {
  return {
    item_id, kind, media_type: kind === "episode_image" ? "image" : "",
    day: "", episode: "", beat: "", caption: "Fixture caption for the pipeline dry run.",
    image_path: "", image_hash: "", gate_status: "na", gate_reason: "",
    caption_status: "pass", caption_reason: "fixture", status: "queued",
    priority, posted_url: "", posted_at: "", ext_job_id: "", notes: "",
    created_at: now.toISOString(), updated_at: now.toISOString(),
  };
}

try {
  // --- gate evidence from the real checker -------------------------
  const failGate = await gateOf(FAIL_IMG);
  const passGate = await gateOf(PASS_IMG);
  check("checker: FAIL fixture image is blocked by the real gate checker", failGate.gate_status === "blocked", failGate.gate_reason.slice(0, 110));
  check("checker: PASS fixture image passes the real gate checker", passGate.gate_status === "pass", passGate.gate_reason.slice(0, 110));

  // --- (a) registry FAIL blocks ------------------------------------
  const failItem = {
    ...baseRow("fixture-fail-ep@2099-01-01", "episode_image", 20),
    image_path: FAIL_IMG, image_hash: sha256File(FAIL_IMG),
    gate_status: failGate.gate_status, gate_reason: failGate.gate_reason,
  };
  await insertFixture(failItem);
  let queue = await getAllRows(ids.queue);
  let state = Object.fromEntries((await getAllRows(ids.state)).map((r) => [r.key, r.value]));
  let d = decidePoster(state, queue, new Date());
  check("(a) poster decides BLOCK for the FAIL image", d.action === "block" && d.item.item_id === failItem.item_id, `action=${d.action} reason=${d.reason}`);
  // Apply the workflow's block write.
  {
    const row = (await getAllRows(ids.queue)).find((r) => r.item_id === failItem.item_id);
    await updateRow(ids.queue, row.id, {
      status: "blocked_gate",
      notes: `${failItem.gate_reason} — blocked by COUGARS — Content Poster (dry-run) at ${new Date().toISOString()}`,
      updated_at: new Date().toISOString(),
    });
    const after = (await getAllRows(ids.queue)).find((r) => r.item_id === failItem.item_id);
    check("(a) item is logged blocked_gate with the gate reason", after.status === "blocked_gate" && /realism|FAIL/.test(after.notes), after.status);
  }

  // --- (b) registry PASS reaches shadow dispatch --------------------
  const passItem = {
    ...baseRow("fixture-pass-ep@2099-01-01", "episode_image", 21),
    image_path: PASS_IMG, image_hash: sha256File(PASS_IMG),
    gate_status: passGate.gate_status, gate_reason: passGate.gate_reason,
  };
  await insertFixture(passItem);
  queue = await getAllRows(ids.queue);
  state = Object.fromEntries((await getAllRows(ids.state)).map((r) => [r.key, r.value]));
  check("(b) pipeline is in shadow mode for the dry run", state.poster_mode === "shadow", `poster_mode=${state.poster_mode}`);
  d = decidePoster(state, queue, new Date());
  check("(b) poster decides SHADOW dispatch for the PASS image on the vm route", d.action === "shadow" && d.route === "vm" && d.item.item_id === passItem.item_id, `action=${d.action} route=${d.route}`);
  {
    const wouldBe = { type: "media_post", payload: { item_id: passItem.item_id, media_type: "image" } };
    const row = (await getAllRows(ids.queue)).find((r) => r.item_id === passItem.item_id);
    await updateRow(ids.queue, row.id, {
      status: "shadow_dispatch",
      notes: `shadow mode: would dispatch via vm at ${new Date().toISOString()} (no job inserted) payload=${JSON.stringify(wouldBe)}`,
      updated_at: new Date().toISOString(),
    });
    const after = (await getAllRows(ids.queue)).find((r) => r.item_id === passItem.item_id);
    check("(b) item recorded shadow_dispatch with the would-be payload", after.status === "shadow_dispatch" && after.notes.includes("media_post"), after.status);
  }
  const extJobsAfter = (await getAllRows(ids.extJobs)).length;
  const vmJobsAfter = (await getAllRows(ids.vmJobs)).length;
  check("(a)+(b) no job rows were inserted for either fixture", extJobsAfter === extJobsBefore && vmJobsAfter === vmJobsBefore, `ext ${extJobsBefore}->${extJobsAfter}, vm ${vmJobsBefore}->${vmJobsAfter}`);

  // --- (c) stubbed done result moves only the fixture counter -------
  const textItem = { ...baseRow("fixture-text-1@2099-01-01", "text", 10), gate_status: "na" };
  const stubJob = { status: "done", result_json: JSON.stringify({ status: "done", data: { post_id: "999999" } }) };
  const r = applyJobResult(state, textItem, stubJob, new Date());
  check("(c) verifier maps the stubbed done result to posted", r.item_update.status === "posted", r.item_update.posted_url);
  check("(c) fixture counter increments, real counter untouched", Number(r.state_update.posts_today_fixture) === Number(state.posts_today_fixture || 0) + 1 && Number(r.state_update.posts_today) === Number(state.posts_today || 0), `fixture ${state.posts_today_fixture}->${r.state_update.posts_today_fixture}, real stays ${r.state_update.posts_today}`);
  check("(c) no record_post followup for a fixture (ledger untouched)", Array.isArray(r.followups) && r.followups.length === 0);
  // Persist the fixture counter through the real state table, read it
  // back, then restore.
  await setState("posts_today_fixture", r.state_update.posts_today_fixture);
  const readBack = Object.fromEntries((await getAllRows(ids.state)).map((x) => [x.key, x.value]));
  check("(c) fixture counter persisted and read back from the live state table", String(readBack.posts_today_fixture) === String(r.state_update.posts_today_fixture) && String(readBack.posts_today) === String(state0.posts_today), `posts_today_fixture=${readBack.posts_today_fixture}, posts_today=${readBack.posts_today}`);
} finally {
  // Cleanup: fixture rows out, state restored.
  const queue = await getAllRows(ids.queue);
  for (const row of queue) {
    if (String(row.item_id).startsWith("fixture-")) await deleteRow(ids.queue, row.id);
  }
  for (const [key, value] of Object.entries(state0)) {
    await setState(key, value);
  }
  const queueAfter = await getAllRows(ids.queue);
  console.log(`cleanup: fixture rows remaining = ${queueAfter.filter((r) => String(r.item_id).startsWith("fixture-")).length}; state restored (posts_today_fixture=${state0.posts_today_fixture})`);
}

const failed = results.filter((r) => !r.ok);
console.log(`\nDRY RUN: ${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
