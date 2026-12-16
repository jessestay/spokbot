// utils/vikunjaTool.js — US-FW-049 (registry US-129): Vikunja
// ships as a default bundled tool in the Spokbot install.
//
// A per-install-configured client against the Vikunja API (base
// URL + API token per install, supplied at construction); no fork
// of Vikunja core and no install-specific value in code. The
// transport is injected (`http`), so the unit suite makes no
// network calls; without an injected transport the tool uses the
// runtime's global fetch.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule): the contract
// was pinned by engine/tests/vikunja-tool.test.js before this
// module landed on Dec 15, 2026.
//
// Fail-closed throughout (Jesse's post-publication verification
// rule, applied to tasks): a write call's success response is
// never the proof. createTask returns the task only when a
// read-back of the project contains it with the same title and
// state; updateTask returns the task only when a re-read shows
// the new state. A rejected token surfaces as a Vikunja failure
// and the token value appears in no error message or log line.
// An unreachable instance is a Vikunja failure — the tool never
// falls back to a local shadow queue.
'use strict';

// Default transport over global fetch (Node >= 20), shaped to the
// same { status, json } envelope the injected transports return.
async function defaultHttp(req) {
  const res = await fetch(req.url, {
    method: req.method,
    headers: req.headers,
    body: req.body ? JSON.stringify(req.body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json };
}

// createVikunjaTool({ baseUrl, apiToken, http }) -> tool.
// Construction without a base URL or an API token throws: the
// tool is configured per install, and an unconfigured tool must
// fail at wiring time, not mid-task.
function createVikunjaTool(config) {
  const { baseUrl, apiToken, http } = config || {};
  if (!baseUrl || typeof baseUrl !== 'string') {
    throw new Error('createVikunjaTool: a Vikunja base URL is required (per-install config)');
  }
  if (!apiToken || typeof apiToken !== 'string') {
    throw new Error('createVikunjaTool: a Vikunja API token is required (per-install config)');
  }
  const base = baseUrl.replace(/\/+$/, '');
  const transport = typeof http === 'function' ? http : defaultHttp;

  // One API call. Any failure — transport error, malformed
  // envelope, non-2xx status — throws a Vikunja failure. Error
  // messages carry the method, path, and status only; the token
  // is never interpolated anywhere.
  async function request(method, path, body) {
    let res;
    try {
      res = await transport({
        method,
        url: `${base}${path}`,
        headers: {
          authorization: `Bearer ${apiToken}`,
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        body,
      });
    } catch (e) {
      const detail = e && e.message ? e.message : 'transport error';
      throw new Error(`Vikunja request failed (${method} ${path}): ${detail}`);
    }
    if (!res || typeof res.status !== 'number') {
      throw new Error(`Vikunja request failed (${method} ${path}): malformed response`);
    }
    if (res.status < 200 || res.status >= 300) {
      const detail = res.json && res.json.message ? `: ${res.json.message}` : '';
      throw new Error(`Vikunja request failed (${method} ${path}) with status ${res.status}${detail}`);
    }
    return res.json;
  }

  // listTasks(projectId): the project's tasks from the configured
  // instance, with the per-install token sent as a bearer
  // credential.
  async function listTasks(projectId) {
    const tasks = await request('GET', `/api/v1/projects/${projectId}/tasks`);
    return Array.isArray(tasks) ? tasks : [];
  }

  // createTask(projectId, { title }): create through the API,
  // then read the project back and return the task only when the
  // read-back contains it with the same title and state. The
  // create response alone is never the proof.
  async function createTask(projectId, { title } = {}) {
    const created = await request('POST', `/api/v1/projects/${projectId}/tasks`, { title });
    const tasks = await listTasks(projectId);
    const found = tasks.find((t) => t && created && created.id != null && t.id === created.id)
      || tasks.find((t) => t && t.title === title);
    if (!found) {
      throw new Error(`Vikunja create could not be verified: task "${title}" is not present in project ${projectId} on read-back`);
    }
    if (found.title !== title || (created && created.done !== undefined && found.done !== created.done)) {
      throw new Error(`Vikunja create could not be verified: read-back of project ${projectId} does not show task "${title}" with the created state`);
    }
    return found;
  }

  // updateTask(taskId, patch): apply the update, then re-read the
  // task and return it only when the re-read shows every patched
  // field at its new value.
  async function updateTask(taskId, patch) {
    const fields = patch || {};
    await request('POST', `/api/v1/tasks/${taskId}`, fields);
    const task = await request('GET', `/api/v1/tasks/${taskId}`);
    for (const [key, value] of Object.entries(fields)) {
      if (!task || task[key] !== value) {
        throw new Error(`Vikunja update could not be verified: task ${taskId} does not show ${key} as ${JSON.stringify(value)} on re-read`);
      }
    }
    return task;
  }

  return { listTasks, createTask, updateTask };
}

module.exports = { createVikunjaTool };
