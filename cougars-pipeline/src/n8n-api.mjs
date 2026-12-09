// n8n-api.mjs — a small client for the n8n public API over the SSH
// tunnel, modeled on ~/workspace/browser-extension/tools/ext-job.mjs
// (same base URL, same key file, same tunnel restart). The API key is
// read from ~/workspace/macf/hands/.n8n-api-key and never printed.
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";

export const BASE = "http://127.0.0.1:15678/api/v1";
const KEY_PATH = path.join(os.homedir(), "workspace/macf/hands/.n8n-api-key");

export function apiKey() {
  return readFileSync(KEY_PATH, "utf8").trim();
}

export async function api(method, p, body) {
  const res = await fetch(BASE + p, {
    method,
    headers: { "X-N8N-API-KEY": apiKey(), "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch (e) {
    /* leave null */
  }
  if (!res.ok) {
    throw new Error(`n8n API ${method} ${p} -> HTTP ${res.status}: ${text.slice(0, 300)}`);
  }
  return json;
}

async function tunnelAlive() {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 6000);
    const res = await fetch(BASE + "/workflows?limit=1", {
      headers: { "X-N8N-API-KEY": apiKey() },
      signal: ctl.signal,
    });
    clearTimeout(t);
    return res.ok;
  } catch (e) {
    return false;
  }
}

function startTunnel() {
  return new Promise((resolve) => {
    const args = [
      "-i", path.join(os.homedir(), ".ssh/id_ed25519"),
      "-o", "StrictHostKeyChecking=accept-new",
      "-o", "UserKnownHostsFile=" + path.join(os.homedir(), ".ssh/known_hosts"),
      "-o", "ConnectTimeout=25",
      "-o", "ServerAliveInterval=30",
      "-o", "ExitOnForwardFailure=yes",
      "-o", "ProxyCommand=nc -X connect -x hatch-egress-proxy:3128 %h %p",
      "-N", "-L", "15678:127.0.0.1:5678",
      "ubuntu@129.146.109.49",
    ];
    const child = spawn("ssh", args, { detached: true, stdio: "ignore" });
    child.on("error", () => resolve(false));
    child.unref();
    setTimeout(() => resolve(true), 4000);
  });
}

export async function ensureTunnel() {
  if (await tunnelAlive()) return;
  await startTunnel();
  if (await tunnelAlive()) return;
  throw new Error("The n8n tunnel at 127.0.0.1:15678 is down and could not be restarted.");
}

export async function getAllRows(tableId) {
  const rows = [];
  let cursor = null;
  for (let page = 0; page < 60; page++) {
    const qs = `/data-tables/${tableId}/rows?limit=250` + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : "");
    const out = await api("GET", qs);
    rows.push(...(out.data || []));
    cursor = out.nextCursor || null;
    if (!cursor) break;
  }
  return rows;
}

export async function insertRow(tableId, row) {
  // US-EXT-012 contract: rows travel under a top-level "data" array.
  return api("POST", `/data-tables/${tableId}/rows`, { data: [row] });
}

export async function updateRow(tableId, rowId, fields) {
  // Live-verified contract (Dec 8, 2026, probe row on
  // cougars_pipeline_state): PATCH /rows/update with a filter object
  // in the body — PATCH /rows itself is 405 on this n8n version.
  return api("PATCH", `/data-tables/${tableId}/rows/update`, {
    filter: { type: "and", filters: [{ columnName: "id", condition: "eq", value: rowId }] },
    data: fields,
  });
}

export async function deleteRow(tableId, rowId) {
  // Live-verified contract (Dec 8, 2026): the filter travels as a
  // query parameter on DELETE /rows/delete.
  const filter = encodeURIComponent(
    JSON.stringify({ type: "and", filters: [{ columnName: "id", condition: "eq", value: rowId }] })
  );
  return api("DELETE", `/data-tables/${tableId}/rows/delete?filter=${filter}`);
}
