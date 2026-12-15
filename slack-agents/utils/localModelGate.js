'use strict';
// utils/localModelGate.js — US-FW-083 / US-163 local model concurrency gate.
//
// The local engine (Ollama / llama-server) serves ONE parallel slot
// (-np 1). The poller runs delegations concurrently, each making
// multi-step model calls, so without admission control every call
// queues inside the engine itself: calls hit the 300s local-attempt
// cap, trip the empty-streak breaker, and surface as empty responses
// (Gate 3 diagnosis, 2026-12-06). This gate moves the queue into the
// process, where it is fair (FIFO), observable (stats), and bounded
// (a queued caller fails with local_gate_timeout instead of waiting
// unboundedly). A call's own attempt timeout only starts once it is
// admitted, because the gated function is what makes the request.
//
// Both local legs (macf-local-smart, macf-local) and macf-cheap are
// served by the same single-slot engine, so they share ONE gate —
// model alternation does not create parallel capacity. Cloud names
// never consume a slot.

const LOCAL_MODELS = new Set(['macf-local', 'macf-local-smart', 'macf-cheap']);

function isLocalModel(modelName) {
  if (typeof modelName !== 'string' || !modelName) return false;
  if (LOCAL_MODELS.has(modelName)) return true;
  return modelName.startsWith('ollama_chat/') || modelName.startsWith('ollama/');
}

const DEFAULT_QUEUE_TIMEOUT_MS = 600000; // 10 min: bounded, but long enough for a fair queue of multi-step delegations

function createLocalModelGate(opts = {}) {
  const limit = Number.isInteger(opts.limit) && opts.limit > 0 ? opts.limit : 1;
  const queueTimeoutMs = Number.isInteger(opts.queueTimeoutMs) && opts.queueTimeoutMs > 0
    ? opts.queueTimeoutMs
    : DEFAULT_QUEUE_TIMEOUT_MS;
  let active = 0;
  let admitted = 0;
  let timedOut = 0;
  const queue = []; // FIFO of { resolve, reject, timer, settled }

  function admitNext() {
    while (active < limit && queue.length > 0) {
      const waiter = queue.shift();
      if (waiter.settled) continue;
      waiter.settled = true;
      clearTimeout(waiter.timer);
      active++;
      admitted++;
      waiter.resolve();
    }
  }

  function acquire() {
    if (active < limit && queue.length === 0) {
      active++;
      admitted++;
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const waiter = { resolve, reject, settled: false, timer: null };
      waiter.timer = setTimeout(() => {
        if (waiter.settled) return;
        waiter.settled = true;
        const idx = queue.indexOf(waiter);
        if (idx >= 0) queue.splice(idx, 1);
        timedOut++;
        const err = new Error(`local_gate_timeout: local model gate queue wait exceeded ${queueTimeoutMs}ms (limit ${limit}, active ${active}, queued ${queue.length})`);
        err.code = 'local_gate_timeout';
        reject(err);
      }, queueTimeoutMs);
      if (typeof waiter.timer.unref === 'function') waiter.timer.unref();
      queue.push(waiter);
    });
  }

  function release() {
    active = Math.max(0, active - 1);
    admitNext();
  }

  async function run(fn, runOpts = {}) {
    // Non-local calls never consume a slot (criterion 4).
    if (runOpts && typeof runOpts.modelName === 'string' && !isLocalModel(runOpts.modelName)) {
      return fn();
    }
    await acquire();
    try {
      return await fn();
    } finally {
      release();
    }
  }

  function stats() {
    return { limit, queueTimeoutMs, active, queued: queue.length, admitted, timedOut };
  }

  return { run, stats };
}

// Process-wide gate for the litellm client: every local call in this
// process shares the one engine, so the gate must be shared too.
// Limit / queue timeout are per-install config via env, for engines
// that genuinely serve more than one parallel slot.
function envGate() {
  const limit = parseInt(process.env.SPOKBOT_LOCAL_MODEL_GATE_LIMIT || '', 10);
  const queueTimeoutMs = parseInt(process.env.SPOKBOT_LOCAL_MODEL_GATE_QUEUE_TIMEOUT_MS || '', 10);
  return createLocalModelGate({
    ...(Number.isInteger(limit) && limit > 0 ? { limit } : {}),
    ...(Number.isInteger(queueTimeoutMs) && queueTimeoutMs > 0 ? { queueTimeoutMs } : {}),
  });
}
const sharedGate = envGate();

module.exports = { createLocalModelGate, isLocalModel, sharedGate, DEFAULT_QUEUE_TIMEOUT_MS, LOCAL_MODELS };
