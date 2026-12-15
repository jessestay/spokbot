'use strict';

// Autonomous-duty gate (Phase 1 slice 2, Nov 21, 2026).
//
// Every agent's init() arms its autonomous duties (cron schedules
// and startup timers that call the LLM and post on their own). That
// is correct in the long-lived host processes (index.js,
// runStandalone) — and wrong in a directive-poll cycle: the poller
// initializes every agent module only to wire the delegation relay,
// so the startup duties fire mid-cycle, exactly while a directive
// is executing, and queue on the same single-slot local model.
// (Live evidence: staging battery A, Nov 21 2026 — the jobcoach
// startup search armed 60s into the poll cycle and the directive's
// first leg timed out behind it.)
//
// Contract: duties arm only when MACF_AUTONOMOUS_DUTIES is not
// 'off'. Host processes never set it. directivePoll sets it to
// 'off' for its cycle process before wiring agents — in the
// poller, directives own the model; board work runs in the engine.
function autonomousDutiesEnabled() {
  return process.env.MACF_AUTONOMOUS_DUTIES !== 'off';
}

module.exports = { autonomousDutiesEnabled };
