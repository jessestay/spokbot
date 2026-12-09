// Pins src/vm-worker.mjs helpers against US-CGR-005 / US-CGR-004.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  claimNext,
  isStaleClaim,
  followerLogAppend,
  buildMediaPosterScript,
  buildProfileVerifyScript,
  GENERATION_ROUTE,
  buildFluxJobs,
  buildFinishScript,
  resolveMediaType,
} from "../src/vm-worker.mjs";

const job = (id, status, created) => ({ job_id: id, status, created_at: created });

test("US-CGR-005: claim takes the oldest queued job only", () => {
  const jobs = [job("b", "queued", "2026-12-09T02:00:00Z"), job("a", "queued", "2026-12-09T01:00:00Z"), job("c", "claimed", "2026-12-09T00:00:00Z")];
  assert.equal(claimNext(jobs).job_id, "a");
  assert.equal(claimNext([job("c", "claimed", "2026-12-09T00:00:00Z")]), null);
  assert.equal(claimNext([]), null);
});

test("US-CGR-005: stale claims are reclaimable after 10 minutes", () => {
  const now = new Date("2026-12-09T12:00:00Z");
  assert.equal(isStaleClaim({ status: "claimed", claimed_at: "2026-12-09T11:49:00Z" }, now), true);
  assert.equal(isStaleClaim({ status: "claimed", claimed_at: "2026-12-09T11:55:00Z" }, now), false);
  assert.equal(isStaleClaim({ status: "queued", claimed_at: "" }, now), false);
});

test("US-CGR-004: follower log appends once per date, first writer wins", () => {
  const log = "# log\n\n| Date (America/Denver) | Followers | Following | Source |\n|---|---|---|---|\n| 2026-12-08 00:40 | 477 | 27 | live read |\n";
  const r1 = followerLogAppend(log, { date: "2026-12-09", followers: 481, following: 28, source: "n8n pipeline x_profile_read" });
  assert.equal(r1.changed, true);
  assert.match(r1.text, /\| 2026-12-09 \| 481 \| 28 \|/);
  const r2 = followerLogAppend(r1.text, { date: "2026-12-09", followers: 999, following: 1, source: "dup" });
  assert.equal(r2.changed, false);
  assert.equal(r2.text, r1.text);
});

test("US-CGR-005: media poster script enforces account, thumbnail, caption", () => {
  const js = buildMediaPosterScript({ caption: "Ep. 9 caption text", imageBase64: "QUJD", imageName: "ep9-a.png", mime: "image/png" });
  assert.match(js, /@cougars/);
  assert.match(js, /wrong_account/);
  assert.match(js, /DataTransfer/);
  assert.match(js, /thumbnail_missing/);
  assert.match(js, /Ep\. 9 caption text/);
  assert.match(js, /tweetButton/);
});

test("US-CGR-003: the generation route is the local FLUX route only", () => {
  // Jesse, Dec 8, 2026, 22:54: FLUX route is the single standard.
  assert.equal(GENERATION_ROUTE.id, "flux-comfyui-local");
  assert.equal(GENERATION_ROUTE.driver, "gen_batch_comfy.py");
  assert.match(GENERATION_ROUTE.engine, /FLUX\.1-schnell GGUF/);
  assert.equal(GENERATION_ROUTE.steps, 4);
  assert.equal(GENERATION_ROUTE.width, 768);
  assert.equal(GENERATION_ROUTE.finish.tool, "finish_photo.py");
});

test("US-CGR-003: flux jobs carry locked seeds, FLUX sizing, raw outs", () => {
  const blocks = { Vivian: "VIVIAN BLOCK", Brooke: "BROOKE BLOCK", Dana: "DANA BLOCK", Kayla: "KAYLA BLOCK" };
  const { jobs, error } = buildFluxJobs({ blocks, batchSize: 2, rotation: 0, stamp: "999" });
  assert.equal(error, undefined);
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].seed, 5801); // Vivian's locked seed
  assert.equal(jobs[0].width, 768);
  assert.equal(jobs[0].height, 768);
  assert.equal(jobs[0].steps, 4);
  assert.match(jobs[0].out, /-raw\.png$/);
  assert.match(jobs[0].prompt, /VIVIAN BLOCK/);
  assert.equal(jobs[0].negative, undefined); // FLUX schnell: negative is inert, none sent
  const missing = buildFluxJobs({ blocks: { Vivian: "x" }, batchSize: 6, rotation: 0, stamp: "1" });
  assert.equal(missing.error, "CHARACTERS_PARSE");
});

test("US-CGR-003: finish script downscales and runs finish_photo.py per job", () => {
  const blocks = { Vivian: "V", Brooke: "B", Dana: "D", Kayla: "K" };
  const { jobs } = buildFluxJobs({ blocks, batchSize: 1, rotation: 0, stamp: "7" });
  const py = buildFinishScript(jobs);
  assert.match(py, /finish_photo\.py/);
  assert.match(py, /384, 384/);
  assert.match(py, /0\.03/);
  assert.match(py, /pipeline-7-0\.png/);
  assert.doesNotMatch(py, /gen_batch\.py|gen_batch_tiled|sd15|sdxl/i);
});

test("US-CGR-005: media type resolves from payload, then row, then kind", () => {
  assert.equal(resolveMediaType({ kind: "episode_image" }, {}), "image");
  assert.equal(resolveMediaType({ kind: "video" }, {}), "video");
  assert.equal(resolveMediaType({ kind: "episode_image" }, { media_type: "video" }), "video");
  assert.equal(resolveMediaType({ media_type: "video", kind: "text" }, {}), "video");
  assert.equal(resolveMediaType({ kind: "text" }, {}), "");
});

test("US-CGR-005: profile verify script reads the newest post link", () => {
  const js = buildProfileVerifyScript();
  assert.match(js, /\/status\//);
  assert.match(js, /@cougars/);
});
