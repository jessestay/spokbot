// build-cougars-n8n.mjs — creates the @cougars pipeline's n8n side:
// four Data Tables, the seeded pipeline state, and the five workflows
// (stories US-CGR-001..004). Follows the house builder pattern
// (~/workspace/browser-extension/n8n/build-n8n.mjs +
// build-workflows.mjs): objects are found by name and reused;
// workflows with the same names are deleted and recreated, so the
// script is safe to re-run while iterating.
//
// The workflow Code nodes run src/poster-core.mjs verbatim (exports
// stripped) — the same source the test suite pins.
//
// Usage: node n8n/build-cougars-n8n.mjs [--activate]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..");
const envFile = fs.readFileSync("/home/hatch/workspace/macf/slack-agents/.env", "utf8");
const API_KEY = envFile.match(/^N8N_MCP_API_KEY=(.*)$/m)[1].trim().replace(/^[\"']|[\"']$/g, "");
const BASE = "http://127.0.0.1:15678/api/v1";
const ACTIVATE = process.argv.includes("--activate");
const EXT_JOBS_TABLE = "oV7dA57RC4IEr7Xh"; // extension_jobs (US-EXT-011/012)

async function api(method, p, body) {
  const res = await fetch(BASE + p, {
    method,
    headers: { "X-N8N-API-KEY": API_KEY, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch (e) {
    /* keep null */
  }
  if (!res.ok) throw new Error(method + " " + p + " -> " + res.status + ": " + text.slice(0, 500));
  return json;
}

// ---------- data tables ----------
const S = (name) => ({ name, type: "string" });
const N = (name) => ({ name, type: "number" });

async function ensureTable(name, columns) {
  const tables = await api("GET", "/data-tables?limit=100");
  const found = (tables.data || []).find((t) => t.name === name);
  if (found) {
    console.log("table exists:", name, found.id);
    return found.id;
  }
  const created = await api("POST", "/data-tables", { name, columns });
  const id = created.id || created.data?.id;
  console.log("table created:", name, id);
  return id;
}

const queueId = await ensureTable("cougars_content_queue", [
  S("item_id"), S("kind"), S("media_type"), S("day"), S("episode"), S("beat"), S("caption"),
  S("image_path"), S("image_hash"), S("gate_status"), S("gate_reason"),
  S("caption_status"), S("caption_reason"), S("status"), N("priority"),
  S("posted_url"), S("posted_at"), S("ext_job_id"), S("notes"),
  S("created_at"), S("updated_at"),
]);
const stateId = await ensureTable("cougars_pipeline_state", [S("key"), S("value"), S("updated_at")]);
const reviewId = await ensureTable("cougars_review_queue", [
  S("hash"), S("file"), S("surface"), S("landed_at"), S("status"), S("verdict"),
  S("anatomy"), S("faces"), S("realism"), S("reviewer"), S("reviewed_at"),
  S("notes"), S("created_at"), S("updated_at"),
]);
const vmJobsId = await ensureTable("cougars_vm_jobs", [
  S("job_id"), S("idempotency_key"), S("type"), S("payload_json"), S("status"),
  N("attempts"), S("created_at"), S("created_by"), S("claimed_at"),
  S("finished_at"), S("result_json"), S("error_code"), S("notes"), S("updated_at"),
]);

const tableIds = { queue: queueId, state: stateId, review: reviewId, vmJobs: vmJobsId, extJobs: EXT_JOBS_TABLE };
fs.writeFileSync(path.join(HERE, "cougars-tables.json"), JSON.stringify(tableIds, null, 2));
console.log("table ids written to n8n/cougars-tables.json");

// ---------- seed pipeline state (insert-if-absent) ----------
async function getAllRows(tableId) {
  const rows = [];
  let cursor = null;
  for (let page = 0; page < 60; page++) {
    const out = await api("GET", `/data-tables/${tableId}/rows?limit=250` + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""));
    rows.push(...(out.data || []));
    cursor = out.nextCursor || null;
    if (!cursor) break;
  }
  return rows;
}

const SEED = {
  poster_mode: "shadow", // flipped to live when the LLM drip cron stands down
  safety_stop: "false",
  safety_reason: "",
  posts_today: "0",
  posts_date: "",
  posts_today_fixture: "0",
  last_post_at: "",
  daily_target: "9", // Jesse's Dec 8, 2026 ramp order: 8-10 posts/day
  min_spacing_minutes: "45",
  postable_pool_count: "0",
  refill_enabled: "false", // flipped when the parent arms desktop generation
  refill_last_trigger_at: "",
  next_text_day: "29",
  last_follower_date: "",
  last_follower_count: "",
  pending_follower_job: "",
  last_queue_sync_at: "",
  last_queue_sync_counts: "",
};
{
  const existing = await getAllRows(stateId);
  const have = new Set(existing.map((r) => r.key));
  const now = new Date().toISOString();
  for (const [key, value] of Object.entries(SEED)) {
    if (!have.has(key)) {
      await api("POST", `/data-tables/${stateId}/rows`, { data: [{ key, value, updated_at: now }] });
      console.log("seeded state:", key, "=", value);
    }
  }
}

// ---------- node helpers (build-workflows.mjs pattern) ----------
const dtRef = (id, name) => ({ __rl: true, mode: "id", value: id, cachedResultName: name });

function schemaFor(cols) {
  return cols.map((c) => ({
    id: c, displayName: c, required: false, defaultMatch: false,
    canBeUsedToMatch: true, type: "string", display: true, removed: false,
  }));
}
function columnsParam(valueMap) {
  return {
    mappingMode: "defineBelow",
    value: valueMap,
    matchingColumns: [],
    schema: schemaFor(Object.keys(valueMap)),
    attemptToConvertTypes: false,
    convertFieldsToString: false,
  };
}
let nodeSeq = 0;
function node(name, type, parameters, position, typeVersion = 1) {
  return {
    parameters,
    id: "node-" + name.replace(/[^a-z0-9]/gi, "-").toLowerCase() + "-" + ++nodeSeq,
    name,
    type,
    typeVersion,
    position,
  };
}
function dtGet(name, tableId, tableName, conditions, position) {
  return node(name, "n8n-nodes-base.dataTable", {
    resource: "row",
    operation: "get",
    dataTableId: dtRef(tableId, tableName),
    matchType: "allConditions",
    filters: { conditions: conditions || [] },
    options: {},
  }, position, 1.1);
}
function dtInsert(name, tableId, tableName, valueMap, position) {
  return node(name, "n8n-nodes-base.dataTable", {
    resource: "row",
    operation: "insert",
    dataTableId: dtRef(tableId, tableName),
    columns: columnsParam(valueMap),
    options: {},
  }, position, 1.1);
}
function dtUpdate(name, tableId, tableName, conditions, valueMap, position) {
  return node(name, "n8n-nodes-base.dataTable", {
    resource: "row",
    operation: "update",
    dataTableId: dtRef(tableId, tableName),
    matchType: "allConditions",
    filters: { conditions: conditions || [] },
    columns: columnsParam(valueMap),
    options: {},
  }, position, 1.1);
}
function cond(field, value) {
  // IF-node condition shape (n8n IF v2.2, copied from the live
  // extension-jobs-next workflow).
  return {
    id: "c-" + field,
    leftValue: `={{ $json.${field} }}`,
    rightValue: value,
    operator: { type: "string", operation: "equals" },
  };
}
function dtCond(keyName, keyValue) {
  // Data Table filter condition shape (copied from the live
  // extension-jobs-reclaim workflow).
  return { keyName, condition: "eq", keyValue };
}
function ifNode(name, conditions, position) {
  return node(name, "n8n-nodes-base.if", {
    options: { caseSensitive: true, looseTypeConversion: true, typeValidation: "loose" },
    conditions: [conditions],
    combinator: "and",
  }, position, 2.2);
}
function codeNode(name, jsCode, position) {
  return node(name, "n8n-nodes-base.code", { mode: "runOnceForAllItems", jsCode }, position, 2);
}
function scheduleNode(name, rule, position) {
  return node(name, "n8n-nodes-base.scheduleTrigger", { rule }, position, 1.2);
}

// The tested decision logic, inlined verbatim into Code nodes.
const CORE = fs
  .readFileSync(path.join(ROOT, "src/poster-core.mjs"), "utf8")
  .replace(/^export\s+/gm, "")
  .replace(/^\/\/.*$/gm, "");

function stateMapGlue() {
  return `
function rowsOf(nodeName) { try { return $(nodeName).all().map(i => i.json); } catch (e) { return []; } }
function toState(rows) { const s = {}; for (const r of rows) s[r.key] = r.value; return s; }
`;
}

async function upsertWorkflow(name, nodes, connections) {
  const existing = await api("GET", "/workflows?limit=200");
  for (const w of existing.data || []) {
    if (w.name === name) {
      if (w.active) await api("POST", `/workflows/${w.id}/deactivate`);
      await api("DELETE", `/workflows/${w.id}`);
      console.log("deleted stale workflow:", name, w.id);
    }
  }
  const created = await api("POST", "/workflows", {
    name,
    nodes,
    connections,
    settings: { timezone: "America/Denver", saveDataErrorExecution: "all", saveDataSuccessExecution: "all" },
  });
  console.log("workflow created:", name, created.id);
  if (ACTIVATE) {
    await api("POST", `/workflows/${created.id}/activate`);
    console.log("workflow activated:", name);
  }
  return created.id;
}

function stampCode(extra = "") {
  return `
function stamp() {
  const now = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return now.getFullYear().toString() + p(now.getMonth() + 1) + p(now.getDate()) + "_" + p(now.getHours()) + p(now.getMinutes()) + p(now.getSeconds()) + String(Math.floor(Math.random() * 900) + 100);
}
${extra}`;
}

// ---------- connection helper ----------
function link(connections, from, to, outputIndex = 0) {
  connections[from] = connections[from] || { main: [] };
  while (connections[from].main.length <= outputIndex) connections[from].main.push([]);
  connections[from].main[outputIndex].push({ node: to, type: "main", index: 0 });
}
const X = (n) => `={{ $json.${n} }}`;

// ============================================================
// Workflow 1 — COUGARS — Content Poster (US-CGR-001)
// ============================================================
{
  const nodes = [];
  const connections = {};
  nodes.push(scheduleNode("Every 20 Minutes", { rule: { interval: [{ field: "minutes", minutesInterval: 20 }] } }, [240, 300]));
  nodes.push(dtGet("Get State", stateId, "cougars_pipeline_state", [], [440, 220]));
  nodes.push(dtGet("Get Queue", queueId, "cougars_content_queue", [], [440, 380]));
  nodes.push(codeNode("Decide", CORE + stateMapGlue() + `
const state = toState(rowsOf('Get State'));
const items = rowsOf('Get Queue');
const d = decidePoster(state, items, new Date());
return [{ json: {
  action: d.action, reason: d.reason || '', route: d.route || '',
  item_id: d.item ? d.item.item_id : '', item: d.item || null,
  retry_after_min: d.retry_after_min || 0,
  denver_date: denverParts(new Date()).date,
  decided_at: new Date().toISOString(),
} }];`, [660, 300]));

  // block branch
  nodes.push(ifNode("Is Block", cond("action", "block"), [880, 140]));
  nodes.push(codeNode("Shape Block", `
const i = $input.first().json;
const status = i.reason === 'gate' ? 'blocked_gate' : 'blocked_caption';
const item = i.item || {};
return [{ json: {
  item_id: i.item_id, status,
  notes: (item.gate_reason || item.caption_reason || i.reason || 'blocked') + ' — blocked by COUGARS — Content Poster at ' + i.decided_at,
  updated_at: new Date().toISOString(),
} }];`, [1100, 140]));
  nodes.push(dtUpdate("Mark Blocked", queueId, "cougars_content_queue",
    [dtCond("item_id", "={{ $json.item_id }}")],
    { status: X("status"), notes: X("notes"), updated_at: X("updated_at") }, [1320, 140]));

  // shadow branch
  nodes.push(ifNode("Is Shadow", cond("action", "shadow"), [880, 300]));
  nodes.push(codeNode("Shape Shadow", `
const i = $input.first().json;
return [{ json: {
  item_id: i.item_id, status: 'shadow_dispatch',
  notes: 'shadow mode: would dispatch via ' + i.route + ' at ' + i.decided_at + ' (no job inserted)',
  updated_at: new Date().toISOString(),
} }];`, [1100, 300]));
  nodes.push(dtUpdate("Mark Shadow", queueId, "cougars_content_queue",
    [dtCond("item_id", "={{ $json.item_id }}")],
    { item_id: X("item_id"), status: X("status"), notes: X("notes"), updated_at: X("updated_at") }, [1320, 300]));
  // (schema for the update columns is derived from the value map)

  // dispatch branch
  nodes.push(ifNode("Is Dispatch", cond("action", "dispatch"), [880, 460]));
  nodes.push(ifNode("Route Ext", cond("route", "ext"), [1100, 380]));
  nodes.push(codeNode("Build Ext Job", stampCode() + `
const i = $input.first().json;
const item = i.item || {};
const nowIso = new Date().toISOString();
const jobId = 'job_' + stamp();
let type, payload;
if (item.kind === 'feature_repost') {
  type = 'x_repost_post';
  const m = String(item.posted_url || '').match(/status\\/(\\d+)/);
  payload = { url: item.posted_url, post_id: m ? m[1] : '', expect_handle: 'cougars' };
} else {
  type = 'x_post_text';
  payload = { text: item.caption, expect_handle: 'cougars' };
}
return [{ json: {
  job_id: jobId,
  idempotency_key: 'cougars-pipeline:' + i.denver_date + ':' + item.item_id,
  type,
  payload_json: JSON.stringify(payload),
  approval_json: JSON.stringify({ required: true, approved_by: 'Jesse — standing direction Dec 5, 2026 (browser-primary @cougars automation); n8n pipeline Dec 8, 2026', approved_at: nowIso }),
  constraints_json: JSON.stringify({ domains: ['x.com'], timeout_seconds: 180, max_attempts: 1 }),
  status: 'queued', attempts: 0,
  created_at: nowIso, created_by: 'n8n:cougars-content-poster',
  claimed_at: '', finished_at: '', result_json: '', error_code: '', notes: '',
  item_id: item.item_id,
} }];`, [1320, 380]));
  nodes.push(dtInsert("Insert Ext Job", EXT_JOBS_TABLE, "extension_jobs", {
    job_id: X("job_id"), idempotency_key: X("idempotency_key"), type: X("type"),
    payload_json: X("payload_json"), approval_json: X("approval_json"),
    constraints_json: X("constraints_json"), status: X("status"), attempts: X("attempts"),
    created_at: X("created_at"), created_by: X("created_by"), claimed_at: X("claimed_at"),
    finished_at: X("finished_at"), result_json: X("result_json"), error_code: X("error_code"), notes: X("notes"),
  }, [1540, 380]));
  nodes.push(codeNode("Shape Dispatched Ext", `
const i = $input.first().json;
return [{ json: { item_id: i.item_id, ext_job_id: i.job_id, status: 'dispatching', updated_at: new Date().toISOString() } }];`, [1760, 380]));
  nodes.push(dtUpdate("Mark Dispatching Ext", queueId, "cougars_content_queue",
    [dtCond("item_id", "={{ $json.item_id }}")],
    { item_id: X("item_id"), ext_job_id: X("ext_job_id"), status: X("status"), updated_at: X("updated_at") }, [1980, 380]));
  // (schema derived from the value map)

  nodes.push(ifNode("Route VM", cond("route", "vm"), [1100, 560]));
  nodes.push(codeNode("Build VM Job", stampCode() + `
const i = $input.first().json;
const item = i.item || {};
const nowIso = new Date().toISOString();
return [{ json: {
  job_id: 'cvm_' + stamp(),
  idempotency_key: 'cougars-pipeline:' + i.denver_date + ':' + item.item_id,
  type: 'media_post',
  payload_json: JSON.stringify({ item_id: item.item_id, media_type: mediaTypeFor(item) }),
  status: 'queued', attempts: 0,
  created_at: nowIso, created_by: 'n8n:cougars-content-poster',
  claimed_at: '', finished_at: '', result_json: '', error_code: '', notes: '', updated_at: nowIso,
  item_id: item.item_id,
} }];`, [1320, 560]));
  nodes.push(dtInsert("Insert VM Job", vmJobsId, "cougars_vm_jobs", {
    job_id: X("job_id"), idempotency_key: X("idempotency_key"), type: X("type"),
    payload_json: X("payload_json"), status: X("status"), attempts: X("attempts"),
    created_at: X("created_at"), created_by: X("created_by"), claimed_at: X("claimed_at"),
    finished_at: X("finished_at"), result_json: X("result_json"), error_code: X("error_code"),
    notes: X("notes"), updated_at: X("updated_at"),
  }, [1540, 560]));
  nodes.push(codeNode("Shape Dispatched VM", `
const i = $input.first().json;
return [{ json: { item_id: i.item_id, ext_job_id: i.job_id, status: 'dispatching', updated_at: new Date().toISOString() } }];`, [1760, 560]));
  nodes.push(dtUpdate("Mark Dispatching VM", queueId, "cougars_content_queue",
    [dtCond("item_id", "={{ $json.item_id }}")],
    { item_id: X("item_id"), ext_job_id: X("ext_job_id"), status: X("status"), updated_at: X("updated_at") }, [1980, 560]));
  // (schema derived from the value map)

  link(connections, "Every 20 Minutes", "Get State");
  link(connections, "Every 20 Minutes", "Get Queue");
  link(connections, "Get State", "Decide");
  link(connections, "Get Queue", "Decide");
  link(connections, "Decide", "Is Block");
  link(connections, "Decide", "Is Shadow");
  link(connections, "Decide", "Is Dispatch");
  link(connections, "Is Block", "Shape Block");
  link(connections, "Shape Block", "Mark Blocked");
  link(connections, "Is Shadow", "Shape Shadow");
  link(connections, "Shape Shadow", "Mark Shadow");
  link(connections, "Is Dispatch", "Route Ext");
  link(connections, "Is Dispatch", "Route VM");
  link(connections, "Route Ext", "Build Ext Job");
  link(connections, "Build Ext Job", "Insert Ext Job");
  link(connections, "Insert Ext Job", "Shape Dispatched Ext");
  link(connections, "Shape Dispatched Ext", "Mark Dispatching Ext");
  link(connections, "Route VM", "Build VM Job");
  link(connections, "Build VM Job", "Insert VM Job");
  link(connections, "Insert VM Job", "Shape Dispatched VM");
  link(connections, "Shape Dispatched VM", "Mark Dispatching VM");

  await upsertWorkflow("COUGARS — Content Poster", nodes, connections);
}

// ============================================================
// Workflow 2 — COUGARS — Result Verifier (US-CGR-001 / US-CGR-004)
// ============================================================
{
  const nodes = [];
  const connections = {};
  nodes.push(scheduleNode("Every 5 Minutes", { rule: { interval: [{ field: "minutes", minutesInterval: 5 }] } }, [240, 300]));
  nodes.push(dtGet("Get Queue", queueId, "cougars_content_queue", [], [440, 160]));
  nodes.push(dtGet("Get Ext Jobs", EXT_JOBS_TABLE, "extension_jobs", [], [440, 300]));
  nodes.push(dtGet("Get VM Jobs", vmJobsId, "cougars_vm_jobs", [], [440, 440]));
  nodes.push(dtGet("Get State", stateId, "cougars_pipeline_state", [], [440, 580]));
  nodes.push(codeNode("Verify", CORE + stateMapGlue() + `
const state = toState(rowsOf('Get State'));
const items = rowsOf('Get Queue');
const extJobs = rowsOf('Get Ext Jobs');
const vmJobs = rowsOf('Get VM Jobs');
const now = new Date();
const nowIso = now.toISOString();
const out = [];
let stateUpdate = null;
const mergedState = () => (stateUpdate ? stateUpdate : { ...state });

for (const item of items.filter(i => i.status === 'dispatching')) {
  const isVm = String(item.ext_job_id || '').startsWith('cvm_');
  const job = (isVm ? vmJobs : extJobs).find(j => j.job_id === item.ext_job_id);
  if (!job || !['done', 'failed', 'dead'].includes(job.status)) continue;
  const r = applyJobResult(mergedState(), item, job, now);
  stateUpdate = r.state_update;
  out.push({ json: { kind: 'item_update', item_id: item.item_id,
    status: r.item_update.status, posted_url: r.item_update.posted_url || '',
    posted_at: r.item_update.posted_at || '', notes: r.item_update.notes || '',
    updated_at: nowIso } });
  for (const f of r.followups) out.push({ json: { kind: 'vm_insert', type: f.type, item_id: f.item_id, updated_at: nowIso } });
}

if (state.pending_follower_job) {
  const job = extJobs.find(j => j.job_id === state.pending_follower_job);
  if (job && ['done', 'failed', 'dead'].includes(job.status)) {
    const merged = mergedState();
    const counts = job.status === 'done' ? parseProfileRead(job.result_json) : null;
    const today = denverParts(now).date;
    if (counts) {
      merged.last_follower_date = today;
      merged.last_follower_count = String(counts.followers);
      merged.pending_follower_job = '';
      out.push({ json: { kind: 'vm_insert', type: 'append_follower_log',
        payload_json: JSON.stringify({ date: today, followers: counts.followers, following: counts.following }),
        updated_at: nowIso } });
    } else {
      merged.pending_follower_job = '';
      merged.last_follower_miss = nowIso + ' ' + (job.error_code || job.status);
      const parsed = parseJobResult(job.result_json);
      if (parsed.error_code === 'SIGNIN_REQUIRED') merged.last_follower_date = today;
    }
    stateUpdate = merged;
  }
}

if (stateUpdate) {
  for (const [k, v] of Object.entries(stateUpdate)) {
    if (String(state[k] ?? '') !== String(v)) {
      out.push({ json: { kind: 'state_write', key: k, value: String(v), updated_at: nowIso } });
    }
  }
}
return out;`, [700, 360]));

  nodes.push(ifNode("Is Item Update", cond("kind", "item_update"), [940, 160]));
  nodes.push(dtUpdate("Apply Item Update", queueId, "cougars_content_queue",
    [dtCond("item_id", "={{ $json.item_id }}")],
    { status: X("status"), posted_url: X("posted_url"), posted_at: X("posted_at"), notes: X("notes"), updated_at: X("updated_at") }, [1180, 160]));

  nodes.push(ifNode("Is State Write", cond("kind", "state_write"), [940, 360]));
  nodes.push(dtUpdate("Apply State Write", stateId, "cougars_pipeline_state",
    [dtCond("key", "={{ $json.key }}")],
    { value: X("value"), updated_at: X("updated_at") }, [1180, 360]));

  nodes.push(ifNode("Is VM Insert", cond("kind", "vm_insert"), [940, 560]));
  nodes.push(codeNode("Build VM Row", stampCode() + `
const i = $input.first().json;
const nowIso = new Date().toISOString();
return [{ json: {
  job_id: 'cvm_' + stamp(),
  idempotency_key: 'cougars-pipeline:verify:' + i.type + ':' + (i.item_id || 'followers'),
  type: i.type,
  payload_json: i.payload_json || JSON.stringify({ item_id: i.item_id }),
  status: 'queued', attempts: 0,
  created_at: nowIso, created_by: 'n8n:cougars-result-verifier',
  claimed_at: '', finished_at: '', result_json: '', error_code: '', notes: '', updated_at: nowIso,
} }];`, [1180, 560]));
  nodes.push(dtInsert("Insert VM Job (Verify)", vmJobsId, "cougars_vm_jobs", {
    job_id: X("job_id"), idempotency_key: X("idempotency_key"), type: X("type"),
    payload_json: X("payload_json"), status: X("status"), attempts: X("attempts"),
    created_at: X("created_at"), created_by: X("created_by"), claimed_at: X("claimed_at"),
    finished_at: X("finished_at"), result_json: X("result_json"), error_code: X("error_code"),
    notes: X("notes"), updated_at: X("updated_at"),
  }, [1420, 560]));

  link(connections, "Every 5 Minutes", "Get Queue");
  link(connections, "Every 5 Minutes", "Get Ext Jobs");
  link(connections, "Every 5 Minutes", "Get VM Jobs");
  link(connections, "Every 5 Minutes", "Get State");
  link(connections, "Get Queue", "Verify");
  link(connections, "Get Ext Jobs", "Verify");
  link(connections, "Get VM Jobs", "Verify");
  link(connections, "Get State", "Verify");
  link(connections, "Verify", "Is Item Update");
  link(connections, "Verify", "Is State Write");
  link(connections, "Verify", "Is VM Insert");
  link(connections, "Is Item Update", "Apply Item Update");
  link(connections, "Is State Write", "Apply State Write");
  link(connections, "Is VM Insert", "Build VM Row");
  link(connections, "Build VM Row", "Insert VM Job (Verify)");

  await upsertWorkflow("COUGARS — Result Verifier", nodes, connections);
}

// ============================================================
// Workflow 3 — COUGARS — Gate Keeper (US-CGR-002)
// ============================================================
{
  const nodes = [];
  const connections = {};
  nodes.push(scheduleNode("Hourly", { rule: { interval: [{ field: "hours", hoursInterval: 1 }] } }, [240, 300]));
  nodes.push(dtGet("Get VM Jobs", vmJobsId, "cougars_vm_jobs", [], [440, 300]));
  nodes.push(codeNode("Decide Sync", `
const jobs = $input.all().map(i => i.json);
const now = Date.now();
const recent = (t) => jobs.some(j => j.type === t && ['queued', 'claimed'].includes(j.status) && (now - new Date(j.created_at).getTime()) < 70 * 60000);
return [{ json: {
  insert_sync: !recent('queue_sync'),
  insert_render: !recent('render_review_queue'),
  decided_at: new Date().toISOString(),
} }];`, [660, 300]));
  nodes.push(ifNode("Need Sync", {
    id: "c-sync", leftValue: "={{ $json.insert_sync }}", rightValue: true,
    operator: { type: "boolean", operation: "true" },
  }, [880, 200]));
  nodes.push(codeNode("Build Sync Job", stampCode() + `
const nowIso = new Date().toISOString();
return [{ json: {
  job_id: 'cvm_' + stamp(),
  idempotency_key: 'cougars-pipeline:queue-sync:' + nowIso.slice(0, 13),
  type: 'queue_sync', payload_json: '{}',
  status: 'queued', attempts: 0, created_at: nowIso, created_by: 'n8n:cougars-gate-keeper',
  claimed_at: '', finished_at: '', result_json: '', error_code: '', notes: '', updated_at: nowIso,
} }];`, [1100, 200]));
  nodes.push(dtInsert("Insert Sync Job", vmJobsId, "cougars_vm_jobs", {
    job_id: X("job_id"), idempotency_key: X("idempotency_key"), type: X("type"),
    payload_json: X("payload_json"), status: X("status"), attempts: X("attempts"),
    created_at: X("created_at"), created_by: X("created_by"), claimed_at: X("claimed_at"),
    finished_at: X("finished_at"), result_json: X("result_json"), error_code: X("error_code"),
    notes: X("notes"), updated_at: X("updated_at"),
  }, [1320, 200]));
  nodes.push(ifNode("Need Render", {
    id: "c-render", leftValue: "={{ $json.insert_render }}", rightValue: true,
    operator: { type: "boolean", operation: "true" },
  }, [880, 420]));
  nodes.push(codeNode("Build Render Job", stampCode() + `
const nowIso = new Date().toISOString();
return [{ json: {
  job_id: 'cvm_' + stamp(),
  idempotency_key: 'cougars-pipeline:render-review:' + nowIso.slice(0, 13),
  type: 'render_review_queue', payload_json: '{}',
  status: 'queued', attempts: 0, created_at: nowIso, created_by: 'n8n:cougars-gate-keeper',
  claimed_at: '', finished_at: '', result_json: '', error_code: '', notes: '', updated_at: nowIso,
} }];`, [1100, 420]));
  nodes.push(dtInsert("Insert Render Job", vmJobsId, "cougars_vm_jobs", {
    job_id: X("job_id"), idempotency_key: X("idempotency_key"), type: X("type"),
    payload_json: X("payload_json"), status: X("status"), attempts: X("attempts"),
    created_at: X("created_at"), created_by: X("created_by"), claimed_at: X("claimed_at"),
    finished_at: X("finished_at"), result_json: X("result_json"), error_code: X("error_code"),
    notes: X("notes"), updated_at: X("updated_at"),
  }, [1320, 420]));

  link(connections, "Hourly", "Get VM Jobs");
  link(connections, "Get VM Jobs", "Decide Sync");
  link(connections, "Decide Sync", "Need Sync");
  link(connections, "Decide Sync", "Need Render");
  link(connections, "Need Sync", "Build Sync Job");
  link(connections, "Build Sync Job", "Insert Sync Job");
  link(connections, "Need Render", "Build Render Job");
  link(connections, "Build Render Job", "Insert Render Job");

  await upsertWorkflow("COUGARS — Gate Keeper", nodes, connections);
}

// ============================================================
// Workflow 4 — COUGARS — Refill Trigger (US-CGR-003)
// ============================================================
{
  const nodes = [];
  const connections = {};
  nodes.push(scheduleNode("Hourly", { rule: { interval: [{ field: "hours", hoursInterval: 1 }] } }, [240, 300]));
  nodes.push(dtGet("Get State", stateId, "cougars_pipeline_state", [], [440, 220]));
  nodes.push(dtGet("Get VM Jobs", vmJobsId, "cougars_vm_jobs", [], [440, 380]));
  nodes.push(codeNode("Decide Refill", CORE + stateMapGlue() + `
const state = toState(rowsOf('Get State'));
const genJobs = rowsOf('Get VM Jobs').filter(j => j.type === 'generation_batch');
if (String(state.refill_enabled) !== 'true') {
  return [{ json: { trigger: false, reason: 'refill_disabled', pool: Number(state.postable_pool_count || 0), gen_count: genJobs.length } }];
}
const d = decideRefill(state, genJobs, new Date());
return [{ json: { trigger: d.trigger, reason: d.reason, pool: d.pool, gen_count: genJobs.length } }];`, [660, 300]));
  nodes.push(ifNode("Should Refill", {
    id: "c-refill", leftValue: "={{ $json.trigger }}", rightValue: true,
    operator: { type: "boolean", operation: "true" },
  }, [880, 300]));
  nodes.push(codeNode("Build Gen Job", stampCode() + `
const i = $input.first().json;
const nowIso = new Date().toISOString();
return [{ json: {
  job_id: 'cvm_' + stamp(),
  idempotency_key: 'cougars-pipeline:refill:' + nowIso.slice(0, 13),
  type: 'generation_batch',
  payload_json: JSON.stringify({ batch_size: 4, rotation: i.gen_count || 0 }),
  status: 'queued', attempts: 0, created_at: nowIso, created_by: 'n8n:cougars-refill-trigger',
  claimed_at: '', finished_at: '', result_json: '', error_code: '', notes: '', updated_at: nowIso,
  gen_count: i.gen_count || 0,
} }];`, [1100, 300]));
  nodes.push(dtInsert("Insert Gen Job", vmJobsId, "cougars_vm_jobs", {
    job_id: X("job_id"), idempotency_key: X("idempotency_key"), type: X("type"),
    payload_json: X("payload_json"), status: X("status"), attempts: X("attempts"),
    created_at: X("created_at"), created_by: X("created_by"), claimed_at: X("claimed_at"),
    finished_at: X("finished_at"), result_json: X("result_json"), error_code: X("error_code"),
    notes: X("notes"), updated_at: X("updated_at"),
  }, [1320, 300]));
  nodes.push(codeNode("Shape Trigger Mark", `
return [{ json: { key: 'refill_last_trigger_at', value: new Date().toISOString(), updated_at: new Date().toISOString() } }];`, [1540, 300]));
  nodes.push(dtUpdate("Mark Trigger", stateId, "cougars_pipeline_state",
    [dtCond("key", "={{ $json.key }}")],
    { value: X("value"), updated_at: X("updated_at") }, [1760, 300]));

  link(connections, "Hourly", "Get State");
  link(connections, "Hourly", "Get VM Jobs");
  link(connections, "Get State", "Decide Refill");
  link(connections, "Get VM Jobs", "Decide Refill");
  link(connections, "Decide Refill", "Should Refill");
  link(connections, "Should Refill", "Build Gen Job");
  link(connections, "Build Gen Job", "Insert Gen Job");
  link(connections, "Insert Gen Job", "Shape Trigger Mark");
  link(connections, "Shape Trigger Mark", "Mark Trigger");

  await upsertWorkflow("COUGARS — Refill Trigger", nodes, connections);
}

// ============================================================
// Workflow 5 — COUGARS — Follower Read (US-CGR-004)
// ============================================================
{
  const nodes = [];
  const connections = {};
  nodes.push(scheduleNode("Every 30 Minutes", { rule: { interval: [{ field: "minutes", minutesInterval: 30 }] } }, [240, 300]));
  nodes.push(dtGet("Get State", stateId, "cougars_pipeline_state", [], [440, 300]));
  nodes.push(codeNode("Due Check", CORE + stateMapGlue() + `
const state = toState(rowsOf('Get State'));
const d = followerReadDue(state, new Date());
const due = d.due && !state.pending_follower_job;
return [{ json: { due, date: d.date, reason: d.reason || '' } }];`, [660, 300]));
  nodes.push(ifNode("Is Due", {
    id: "c-due", leftValue: "={{ $json.due }}", rightValue: true,
    operator: { type: "boolean", operation: "true" },
  }, [880, 300]));
  nodes.push(codeNode("Build Profile Job", stampCode() + `
const i = $input.first().json;
const nowIso = new Date().toISOString();
const jobId = 'job_' + stamp();
return [{ json: {
  job_id: jobId,
  idempotency_key: 'cougars-followers:' + i.date,
  type: 'x_profile_read',
  payload_json: JSON.stringify({ url: 'https://x.com/cougars', expect_handle: 'cougars' }),
  approval_json: JSON.stringify({ required: false, approved_by: null, approved_at: null }),
  constraints_json: JSON.stringify({ domains: ['x.com'], timeout_seconds: 180, max_attempts: 2 }),
  status: 'queued', attempts: 0,
  created_at: nowIso, created_by: 'n8n:cougars-follower-read',
  claimed_at: '', finished_at: '', result_json: '', error_code: '', notes: '',
  pending_job: jobId,
} }];`, [1100, 300]));
  nodes.push(dtInsert("Insert Profile Job", EXT_JOBS_TABLE, "extension_jobs", {
    job_id: X("job_id"), idempotency_key: X("idempotency_key"), type: X("type"),
    payload_json: X("payload_json"), approval_json: X("approval_json"),
    constraints_json: X("constraints_json"), status: X("status"), attempts: X("attempts"),
    created_at: X("created_at"), created_by: X("created_by"), claimed_at: X("claimed_at"),
    finished_at: X("finished_at"), result_json: X("result_json"), error_code: X("error_code"), notes: X("notes"),
  }, [1320, 300]));
  nodes.push(codeNode("Shape Pending", `
const i = $input.first().json;
return [{ json: { key: 'pending_follower_job', value: i.pending_job, updated_at: new Date().toISOString() } }];`, [1540, 300]));
  nodes.push(dtUpdate("Mark Pending", stateId, "cougars_pipeline_state",
    [dtCond("key", "={{ $json.key }}")],
    { value: X("value"), updated_at: X("updated_at") }, [1760, 300]));

  link(connections, "Every 30 Minutes", "Get State");
  link(connections, "Get State", "Due Check");
  link(connections, "Due Check", "Is Due");
  link(connections, "Is Due", "Build Profile Job");
  link(connections, "Build Profile Job", "Insert Profile Job");
  link(connections, "Insert Profile Job", "Shape Pending");
  link(connections, "Shape Pending", "Mark Pending");

  await upsertWorkflow("COUGARS — Follower Read", nodes, connections);
}

console.log("done. tables:", JSON.stringify(tableIds));
