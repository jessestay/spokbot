// engine/directiveLane.js — Phase 1 slice 2: the directive lane.
//
// A priority-aware concurrency limiter for the poller process's
// LLM-executing work. Diagnosis (spokbot-directive-diagnosis-2026-11-21
// sec.6): during the Nov 19-20 soak, route attempts stacked to 8 in
// flight against a single-slot Ollama (-np 1 per model) on a 4-core
// CPU-only box; every concurrent attempt multiplied every other
// attempt's latency until legs died at their budgets. This lane is the
// single choke point that prevents that stacking:
//
//   - At most `cap` executions run at once, across all work classes.
//   - Two classes: 'directive' (CEO/agent directives — the work the
//     lane exists for) and 'board' (everything else the poller process
//     executes: roadblock routing, periodic generation). Any unknown
//     class is treated as 'board'.
//   - When a slot frees, a waiting directive is admitted before any
//     waiting board work; FIFO within a class. Running work is never
//     preempted — priority governs admission, not interruption.
//   - A failing execution releases its slot and propagates its error
//     to its caller unchanged.
//
// The lane is process-local by design: it governs the poller's own
// executions. Cross-process contention (the standalone board engine
// sharing the same Ollama) is Phase 3 territory (gateway/Ollama-side
// limits + CPU guardrails), not something a semaphore in one process
// can honestly claim to fix.
'use strict';

const DIRECTIVE = 'directive';
const BOARD = 'board';

function createDirectiveLane({ cap = 2 } = {}) {
  const limit = Number.isFinite(cap) && cap >= 1 ? Math.floor(cap) : 2;
  let running = 0;
  const queue = []; // { cls, fn, resolve, reject }

  function pump() {
    while (running < limit && queue.length) {
      // Highest priority waiter first: the first queued directive, if
      // any; otherwise the head of the queue (FIFO within board).
      let idx = queue.findIndex(w => w.cls === DIRECTIVE);
      if (idx === -1) idx = 0;
      const [w] = queue.splice(idx, 1);
      running++;
      (async () => {
        try {
          w.resolve(await w.fn());
        } catch (e) {
          w.reject(e);
        } finally {
          running--;
          pump();
        }
      })();
    }
  }

  // Run fn through the lane. cls: 'directive' | 'board' (default board).
  // Returns fn's result (or propagates its rejection) once admitted.
  function run(cls, fn) {
    const klass = cls === DIRECTIVE ? DIRECTIVE : BOARD;
    return new Promise((resolve, reject) => {
      queue.push({ cls: klass, fn, resolve, reject });
      pump();
    });
  }

  function stats() {
    return {
      cap: limit,
      running,
      queued: queue.length,
      queuedDirectives: queue.filter(w => w.cls === DIRECTIVE).length,
      queuedBoard: queue.filter(w => w.cls === BOARD).length,
    };
  }

  return { run, stats };
}

module.exports = { createDirectiveLane };
