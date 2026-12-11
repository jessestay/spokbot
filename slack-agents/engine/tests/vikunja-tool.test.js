// vikunja-tool.test.js — US-FW-049 (registry US-129): Vikunja
// ships as a default bundled tool in the Spokbot install.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module under
// test, utils/vikunjaTool.js, does NOT exist yet — this suite is RED
// until it lands, and the Vikunja tool build does not proceed past
// these red tests.
//
// The contract pinned here (GOAL.md "Backlog — Vikunja tool";
// architect decision Nov 28, 2026):
//  - The tool is a per-install-configured client against the Vikunja
//    API (base URL + API token); no fork of Vikunja core and no
//    install-specific value in code. All transports are injected, so
//    this suite makes no network calls. The endpoint and payload
//    shapes below are the seam the build pins against the real
//    Vikunja /api/v1 responses when it starts.
//  - listTasks(projectId): GET the project's tasks with the token
//    sent as a bearer credential.
//  - createTask(projectId, { title }): create through the API, then
//    READ THE PROJECT BACK and return the task only when the
//    read-back contains it with the same title and state.
//  - updateTask(taskId, patch): apply the update, then RE-READ the
//    task and return it only when the re-read shows the new state.
//  - Fail-closed throughout (Jesse's verification rule): a write
//    call's success response is never the proof; if the read-back
//    does not show the write, the tool throws. A rejected token
//    (401) surfaces as a Vikunja failure and the token value never
//    appears in an error message. An unreachable instance is a
//    Vikunja failure — never a fallback to a local shadow queue.
//  - The live acceptance tests are separate and are NOT this suite:
//    the Gate 4 round-trip against a real Vikunja instance (launch
//    driver, TOOL-INTEGRATION TEST ROSTER) and the pre-launch sync
//    gate against Jesse's live Vikunja. A mock-only pass does not
//    count.
'use strict';

const { createVikunjaTool } = require('../../utils/vikunjaTool');

const BASE = 'https://vikunja.example.test';
const TOKEN = 'vikunja-api-token-never-print-me';

function makeTool({ auth = 'ok', writesLand = true } = {}) {
  const calls = [];
  const tasks = [
    { id: 41, title: 'Existing task', done: false, project_id: 7 },
  ];
  let nextId = 42;
  const http = async (req) => {
    calls.push(`${req.method} ${req.url}`);
    if (auth === 'bad') return { status: 401, json: { message: 'unauthorized' } };
    if (req.method === 'GET' && req.url === `${BASE}/api/v1/projects/7/tasks`) {
      return { status: 200, json: tasks.map((t) => ({ ...t })) };
    }
    if (req.method === 'POST' && req.url === `${BASE}/api/v1/projects/7/tasks`) {
      const task = { id: nextId++, title: req.body.title, done: false, project_id: 7 };
      if (writesLand) tasks.push(task);
      return { status: 201, json: { ...task } };
    }
    const taskMatch = req.url.match(new RegExp(`^${BASE.replace(/\./g, '\\.')}/api/v1/tasks/(\\d+)$`));
    if (taskMatch && req.method === 'GET') {
      const task = tasks.find((t) => t.id === Number(taskMatch[1]));
      if (!task) return { status: 404, json: { message: 'not found' } };
      return { status: 200, json: { ...task } };
    }
    if (taskMatch && req.method === 'POST') {
      const task = tasks.find((t) => t.id === Number(taskMatch[1]));
      if (!task) return { status: 404, json: { message: 'not found' } };
      if (writesLand) Object.assign(task, req.body);
      return { status: 200, json: { ...task } };
    }
    throw new Error(`unexpected vikunja call ${req.method} ${req.url}`);
  };
  const tool = createVikunjaTool({ baseUrl: BASE, apiToken: TOKEN, http });
  return { tool, calls };
}

describe('vikunjaTool — read path (US-129)', () => {
  test('listTasks returns the project tasks from the configured instance', async () => {
    const { tool, calls } = makeTool();
    const tasks = await tool.listTasks(7);
    expect(tasks).toEqual([{ id: 41, title: 'Existing task', done: false, project_id: 7 }]);
    expect(calls).toEqual([`GET ${BASE}/api/v1/projects/7/tasks`]);
  });

  test('the API token is sent as a bearer credential on API calls', async () => {
    const seen = [];
    const http = async (req) => {
      seen.push(req);
      return { status: 200, json: [] };
    };
    const tool = createVikunjaTool({ baseUrl: BASE, apiToken: TOKEN, http });
    await tool.listTasks(7);
    expect(seen.length).toBeGreaterThan(0);
    for (const req of seen) {
      expect(String(req.headers.authorization || req.headers.Authorization || '')).toBe(`Bearer ${TOKEN}`);
    }
  });
});

describe('vikunjaTool — verified write paths (US-129)', () => {
  test('createTask creates, then proves the task by read-back before returning it', async () => {
    const { tool, calls } = makeTool();
    const task = await tool.createTask(7, { title: 'New task' });
    expect(task.title).toBe('New task');
    expect(task.done).toBe(false);
    expect(calls).toEqual([
      `POST ${BASE}/api/v1/projects/7/tasks`,
      `GET ${BASE}/api/v1/projects/7/tasks`,
    ]);
  });

  test('updateTask applies the patch, then proves the new state by re-reading the task', async () => {
    const { tool, calls } = makeTool();
    const task = await tool.updateTask(41, { done: true });
    expect(task.done).toBe(true);
    expect(calls).toEqual([
      `POST ${BASE}/api/v1/tasks/41`,
      `GET ${BASE}/api/v1/tasks/41`,
    ]);
  });
});

describe('vikunjaTool — fail-closed (US-129)', () => {
  test('create response claims success but the read-back lacks the task: throw', async () => {
    const { tool } = makeTool({ writesLand: false });
    await expect(tool.createTask(7, { title: 'Ghost task' })).rejects.toThrow();
  });

  test('update response claims success but the re-read shows the old state: throw', async () => {
    const { tool } = makeTool({ writesLand: false });
    await expect(tool.updateTask(41, { done: true })).rejects.toThrow();
  });

  test('a rejected token fails the call and the token value appears in no error message', async () => {
    const { tool } = makeTool({ auth: 'bad' });
    let err = null;
    try {
      await tool.listTasks(7);
    } catch (e) {
      err = e;
    }
    expect(err).not.toBeNull();
    expect(String(err && err.message)).not.toContain(TOKEN);
  });

  test('an unreachable instance surfaces as a failure, not a local fallback', async () => {
    const http = async () => { throw new Error('connect ECONNREFUSED'); };
    const tool = createVikunjaTool({ baseUrl: BASE, apiToken: TOKEN, http });
    await expect(tool.listTasks(7)).rejects.toThrow();
  });
});

describe('vikunjaTool — per-install config (US-129)', () => {
  test('construction without a base URL or API token throws', () => {
    const http = async () => ({ status: 200, json: [] });
    expect(() => createVikunjaTool({ apiToken: TOKEN, http })).toThrow();
    expect(() => createVikunjaTool({ baseUrl: BASE, http })).toThrow();
  });
});
