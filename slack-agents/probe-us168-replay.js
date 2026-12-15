'use strict';
// US-168 verification probe (Gate 3, 2026-12-07 driver run).
// Seeds a SCRATCH durable checkpoint store with a copy of re-run 12's
// REAL execPM terminal checkpoint (evidence-free, toolResults []) under
// a synthetic probe run ID, then drives generateWithTools the way the
// poller does — inside runWithRunContext with evidenceRequired: true —
// for up to 3 attempts (the poller's retry shape).
//   PASS-TOOLS        = an attempt recorded >= 1 tool execution.
//   PASS-HONEST-FAIL  = every attempt failed honestly (no_result)
//                       without writing a new evidence-free 'done'.
//   FAIL-EVIDENCE-FREE-DONE = an attempt returned ok with a 'done'
//                       checkpoint and zero tool executions — the
//                       re-run 12 defect, still present.
require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const fs = require('fs');
const path = require('path');
const { createDurableCheckpointStore } = require('./utils/checkpointAdapters');
const { runWithRunContext } = require('./engine/runContext');
const { generateWithTools } = require('./utils/anthropic');

const SRC = '/home/ubuntu/spokbot-staging/state/checkpoints/checkpoint%3Adirective%3AC0CKARA4JSH%3A1796696824.541109%3AexecPM.json';
const SCRATCH = path.join(__dirname, 'probe-us168-state');
const RUN_ID = `probe:us168:${Date.now()}`;
const TASK = [
  'Task: Delegation request from execPM: "Write the US-168 probe status note and confirm it."',
  'Use the fileWrite tool to write a short note to reports/us168-probe.txt saying the probe ran, then confirm in your reply what you wrote and where.',
].join('\n');

(async () => {
  fs.mkdirSync(SCRATCH, { recursive: true });
  const store = createDurableCheckpointStore({ dir: SCRATCH });
  const seed = JSON.parse(fs.readFileSync(SRC, 'utf8'));
  await store.saveCheckpoint(RUN_ID, {
    status: seed.status, stepIndex: seed.stepIndex, messages: seed.messages,
    toolResults: seed.toolResults, tokens: seed.tokens, response: seed.response,
  });
  const seeded = await store.loadCheckpoint(RUN_ID);
  console.log(`SEEDED run=${RUN_ID} status=${seeded.status} stepIndex=${seeded.stepIndex} msgs=${seeded.messages.length} toolResults=${seeded.toolResults.length}`);

  let verdict = 'FAIL';
  for (let attempt = 1; attempt <= 3; attempt++) {
    const r = await runWithRunContext(
      { runId: RUN_ID, checkpointStore: store, evidenceRequired: true },
      () => generateWithTools({
        agentId: 'cco',
        systemPrompt: 'You are CCO, a crew agent. Complete the task using your tools and report what you did with verifiable detail.',
        context: TASK,
        memoryRecordCount: 1,
        maxTokens: 2000,
      })
    );
    const cp = await store.loadCheckpoint(RUN_ID);
    const tools = r && Array.isArray(r.toolResults) ? r.toolResults.length : 0;
    console.log(`ATTEMPT ${attempt}: ok=${r && r.ok} errorClass=${r && r.errorClass} toolsThisCall=${tools} toolsUsed=${r && r.toolsUsed} cpStatus=${cp && cp.status} cpToolResults=${cp ? cp.toolResults.length : 'n/a'} response=${JSON.stringify((r && r.response) || '').slice(0, 140)}`);
    if (tools > 0 || (cp && cp.toolResults.length > 0)) { verdict = 'PASS-TOOLS'; break; }
    if (r && r.ok && cp && cp.status === 'done' && cp.toolResults.length === 0) { verdict = 'FAIL-EVIDENCE-FREE-DONE'; break; }
    if (attempt === 3) verdict = 'PASS-HONEST-FAIL';
  }
  console.log(`RESULT ${verdict}`);
  process.exit(0);
})().catch((e) => { console.log('RESULT FATAL', e && e.message); process.exit(1); });
