// file-find.test.js — Phase 4 (US-FW-042): search before guessing.
//
// Battery C (Phase 3 slice 1) burned 3 of its 4 model rounds
// hunting for context files by guessing names — fileRead
// ("status.txt"), fileRead("task_status.txt"), both failing —
// while the real artifacts sat in the sandbox under other names.
//
// The contract pinned here:
//  - The assembled native tool-loop context (buildNativeContext
//    in utils/anthropic.js) carries the discipline: a missed
//    first lookup is followed by a fileList/fileFind search,
//    never a second guessed name.
//  - fileFind (utils/agentTools.js, via executeTool so it
//    receipts like every native tool) finds sandbox files by
//    name substring, recursively, returns sandbox-relative
//    paths, respects its result cap, and refuses traversal
//    exactly like its sibling file tools.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'macf-filefind-'));
process.env.MACF_STATE_DIR = TMP;
process.env.MACF_RECEIPTS_FILE = path.join(TMP, '.receipts.jsonl');

function impl(rel, name) {
  try { return require(rel); }
  catch (e) { throw new Error(`missing implementation ${name}: ${e.message}`); }
}

const { executeTool, SANDBOX } = impl('../../utils/agentTools', 'utils/agentTools.js');
const anthropic = impl('../../utils/anthropic', 'utils/anthropic.js');

const RUN = `filefind-test-${Date.now().toString(36)}`;
const ROOT = path.join(SANDBOX, RUN);

beforeAll(() => {
  fs.mkdirSync(path.join(ROOT, 'nested', 'deep'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'battery-a.txt'), 'a');
  fs.writeFileSync(path.join(ROOT, 'nested', 'deep', 'battery-b.txt'), 'b');
  fs.mkdirSync(path.join(ROOT, 'cap'), { recursive: true });
  for (let i = 0; i < 60; i++) {
    fs.writeFileSync(path.join(ROOT, 'cap', `capfind-${String(i).padStart(2, '0')}.txt`), 'x');
  }
});
afterAll(() => {
  try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch { /* ignore */ }
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ }
});

describe('fileFind — the search tool', () => {
  test('finds a file by name substring and returns sandbox-relative paths', async () => {
    const res = await executeTool('fileFind', { query: 'battery-a' }, { agentId: 'cto' });
    expect(res.ok).toBe(true);
    expect(res.matches.some(m => m.endsWith(path.join(RUN, 'battery-a.txt')))).toBe(true);
    expect(res.matches.every(m => !path.isAbsolute(m))).toBe(true);
  });

  test('searches recursively into nested directories', async () => {
    const res = await executeTool('fileFind', { query: 'battery-b' }, { agentId: 'cto' });
    expect(res.ok).toBe(true);
    expect(res.matches.some(m => m.endsWith(path.join('nested', 'deep', 'battery-b.txt')))).toBe(true);
  });

  test('respects the result cap and reports truncation', async () => {
    const res = await executeTool('fileFind', { query: 'capfind' }, { agentId: 'cto' });
    expect(res.ok).toBe(true);
    expect(res.matches.length).toBeLessThanOrEqual(50);
    expect(res.truncated).toBe(true);
  });

  test('refuses traversal and empty queries like its sibling tools', async () => {
    const trav = await executeTool('fileFind', { query: '../secret' }, { agentId: 'cto' });
    expect(trav.ok).toBe(false);
    const empty = await executeTool('fileFind', { query: '' }, { agentId: 'cto' });
    expect(empty.ok).toBe(false);
  });

  test('a miss is an honest empty result, not an error', async () => {
    const res = await executeTool('fileFind', { query: 'no-such-file-zzz' }, { agentId: 'cto' });
    expect(res.ok).toBe(true);
    expect(res.matches).toEqual([]);
  });
});

describe('the directive context — search-before-guessing discipline', () => {
  test('the assembled native context names fileList/fileFind and forbids blind guessing', () => {
    expect(typeof anthropic.buildNativeContext).toBe('function');
    const ctx = anthropic.buildNativeContext('write the memo');
    expect(ctx).toContain('Task: write the memo');
    expect(ctx).toContain('fileList');
    expect(ctx).toContain('fileFind');
    expect(ctx.toLowerCase()).toContain('never guess');
  });
});
