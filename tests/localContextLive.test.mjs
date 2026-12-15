// Phase 1 slice 1 / A1 (live half) — the directive-payload regression.
//
// Diagnosis (your_files/spokbot-directive-diagnosis-2026-11-21.md, sec.2):
// with the real directive shape (system prompt + FULL tools schema +
// user text) sent to Ollama 0.40.8 at its default 4096 context, the
// backend evaluated only 2,050 of ~4,457 tokens sent — the tools block
// did not survive, native tool calls were impossible, and every soak
// directive dead-lettered. This test is the regression: against a live
// Ollama, the SAME payload sent with the framework-configured num_ctx
// (read from gateway/litellm_config.yaml, never hard-coded here) must
// evaluate >= 98% of the tokens sent.
//
// "Tokens sent" is measured the diagnosis's way, with Ollama itself as
// the tokenizer: prompt_eval_count(system+user, no tools) +
// prompt_eval_count(tools JSON as text). Template overhead makes this
// an approximation of the intended total, which is why the bar is 98%
// and not 100%.
//
// Payload fixture: tests/fixtures/directive-payload.json, generated
// from this tree's own modules (slack-agents/config.js AGENTS.cto
// system prompt, utils/agentTools.js TOOLS serialized by
// utils/anthropic.js openAiToolDefs, user text = the generateWithTools
// native-context wrapper around a one-line directive). Regenerate after
// changing the CTO prompt or the native tool set:
//   cd slack-agents && node -e "const c=require('./config.js');const{T}=
//   require('./utils/agentTools.js');const{openAiToolDefs}=require(
//   './utils/anthropic.js');require('fs').writeFileSync('../tests/
//   fixtures/directive-payload.json', JSON.stringify({system:
//   c.AGENTS.cto.systemPrompt, user: 'Task: <directive>\n\n<wrapper>',
//   tools: openAiToolDefs(T)}))"   (wrapper text: see utils/anthropic.js)
//
// Gating: runs only when MACF_OLLAMA_BASE_URL names a reachable Ollama
// (e.g. http://127.0.0.1:11434 on a staging host). Without it the test
// skips — CI carries no model backend. MACF_OLLAMA_MODEL overrides the
// model (default llama3.2:3b, the soak's macf-local leg; the diagnosis
// measured the identical truncation on qwen3:8b, the macf-local-smart
// leg). Expect several minutes per run on CPU inference: prompt eval
// of the full payload is ~36 tok/s on llama3.2:3b, ~16 tok/s on
// qwen3:8b (diagnosis sec.3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const saRequire = createRequire(path.join(ROOT, 'slack-agents', 'package.json'));
const yaml = saRequire('js-yaml');

const BASE = process.env.MACF_OLLAMA_BASE_URL;
const MODEL = process.env.MACF_OLLAMA_MODEL || 'llama3.2:3b';
const payload = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'directive-payload.json'), 'utf8'));

function configuredNumCtx() {
  const gw = yaml.load(fs.readFileSync(path.join(ROOT, 'gateway', 'litellm_config.yaml'), 'utf8'));
  const vals = new Set(
    gw.model_list
      .filter((d) => String(d.litellm_params?.model || '').startsWith('ollama/'))
      .map((d) => Number(d.litellm_params?.num_ctx))
  );
  assert.equal(vals.size, 1, 'gateway Ollama deployments must agree on one num_ctx');
  const [n] = [...vals];
  assert.ok(Number.isInteger(n) && n > 4096, `configured num_ctx must exceed the 4096 default; got ${n}`);
  return n;
}

async function chat(body) {
  // Transport is load-bearing, not cosmetic (learned in the slice-1
  // probe, Nov 21, 2026): undici's default headers timeout (~300s)
  // kills a slow CPU-inference request before Ollama answers — even
  // streamed, Ollama sends no headers until the model is loaded and
  // generating, and a cold 8B load + queue wait can exceed 300s (the
  // probe's qwen3:8b variant died at 301s with HeadersTimeoutError
  // while the server was still working). node:http has no such
  // default timeout, so the request lives as long as the backend
  // takes. Streaming still applies: the final chunk carries
  // prompt_eval_count.
  const url = new URL(BASE.replace(/\/$/, '') + '/api/chat');
  const data = JSON.stringify({ stream: true, ...body });
  const j = await new Promise((resolve, reject) => {
    const req = http.request({
      hostname: url.hostname, port: url.port, path: url.pathname, method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) },
    }, (res) => {
      assert.ok(res.statusCode >= 200 && res.statusCode < 300, `Ollama /api/chat -> HTTP ${res.statusCode}`);
      let last = null;
      let buf = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        buf += chunk;
        let idx;
        while ((idx = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (!line) continue;
          const parsed = JSON.parse(line);
          if (parsed.done) last = parsed;
        }
      });
      res.on('end', () => (last ? resolve(last) : reject(new Error('stream ended without a done chunk'))));
      res.on('error', reject);
    });
    req.setTimeout(1500000, () => req.destroy(new Error('socket timeout 1500s')));
    req.on('error', reject);
    req.end(data);
  });
  return j;
}

test('directive payload with tools evaluates >= 98% of tokens sent at the configured num_ctx',
  { skip: !BASE && 'MACF_OLLAMA_BASE_URL not set — no live Ollama to probe', timeout: 3600000 },
  async (t) => {
    const numCtx = configuredNumCtx();
    const sysUser = [
      { role: 'system', content: payload.system },
      { role: 'user', content: payload.user },
    ];
    const a = await chat({ model: MODEL, messages: sysUser, options: { num_predict: 1, temperature: 0 } });
    const b = await chat({ model: MODEL, messages: [{ role: 'user', content: JSON.stringify(payload.tools) }], options: { num_predict: 1, temperature: 0 } });
    const tokensSent = a.prompt_eval_count + b.prompt_eval_count;
    assert.ok(tokensSent > 4096,
      `fixture sanity: intended payload (${tokensSent} tok) must exceed the old 4096 context to exercise the defect`);

    // Diagnostic control: backend default context (no num_ctx option).
    const control = await chat({ model: MODEL, messages: sysUser, tools: payload.tools, options: { num_predict: 1, temperature: 0 } });
    t.diagnostic(`default ctx: evaluated ${control.prompt_eval_count} of ${tokensSent} tokens sent`);

    const fixed = await chat({ model: MODEL, messages: sysUser, tools: payload.tools, options: { num_predict: 1, temperature: 0, num_ctx: numCtx } });
    t.diagnostic(`num_ctx=${numCtx}: evaluated ${fixed.prompt_eval_count} of ${tokensSent} tokens sent`);
    assert.ok(fixed.prompt_eval_count >= 0.98 * tokensSent,
      `with tools attached at num_ctx=${numCtx}, backend evaluated ${fixed.prompt_eval_count} of ${tokensSent} tokens sent (< 98%) — the prompt (or its tool definitions) is still being truncated`);
  });
