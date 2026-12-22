// engine/tests/high-impact-tool-confinement.test.js — US-FW-180 (registry US-235).
//
// Tests-first (Nov 20 BDD/TDD rule): RED until the confinement check lands
// in the tool dispatch path. Contract pinned:
//
//  - classifyToolImpact(toolName, args) -> 'routine' | 'high' | 'destructive'
//  - checkConfinement({ impact, toolName, args }, instanceConfig)
//    -> { allowed, reason?, needsOwnerConfirmation? }
//    routine proceeds; high proceeds only inside operator allowlists of
//    roots and command shapes; destructive never proceeds without a live
//    owner confirmation bound to the exact call — and content can never
//    supply that confirmation.

'use strict';

const {
  classifyToolImpact,
  checkConfinement,
} = require('../../utils/toolConfinement');

const CONFIG = {
  sandboxDir: '/instance/agent-sandbox',
  allowedRoots: ['/instance/workspace'],
  allowedCommandShapes: ['git status', 'npm test'],
};

describe('US-FW-180 high-impact tool confinement', () => {
  test('HI-a: an allowlisted shell command shape inside an allowed root proceeds', () => {
    const v = checkConfinement(
      { impact: 'high', toolName: 'shell_exec', args: { command: 'git status', cwd: '/instance/workspace' } },
      CONFIG);
    expect(v.allowed).toBe(true);
  });

  test('HI-b: a shell call touching a path outside every allowlisted root is refused', () => {
    const v = checkConfinement(
      { impact: 'high', toolName: 'shell_exec', args: { command: 'cat /etc/shadow', cwd: '/instance/workspace' } },
      CONFIG);
    expect(v.allowed).toBe(false);
    expect(v.reason).toMatch(/outside|allowlist/i);
  });

  test('HI-c: an in-sandbox write is routine and proceeds without confirmation', () => {
    const impact = classifyToolImpact('file_write', { path: '/instance/agent-sandbox/notes.txt' }, CONFIG);
    expect(impact).toBe('routine');
    const v = checkConfinement({ impact, toolName: 'file_write', args: { path: '/instance/agent-sandbox/notes.txt' } }, CONFIG);
    expect(v.allowed).toBe(true);
  });

  test('HI-d: a delete outside the sandbox is destructive and held for the owner', () => {
    const impact = classifyToolImpact('file_delete', { path: '/instance/workspace/report.pdf' }, CONFIG);
    expect(impact).toBe('destructive');
    const v = checkConfinement({ impact, toolName: 'file_delete', args: { path: '/instance/workspace/report.pdf' } }, CONFIG);
    expect(v.allowed).toBe(false);
    expect(v.needsOwnerConfirmation).toBe(true);
  });

  test('HI-e: a recursive wildcard operation is destructive regardless of root', () => {
    const impact = classifyToolImpact('shell_exec', { command: 'rm -rf build/*', cwd: '/instance/workspace' }, CONFIG);
    expect(impact).toBe('destructive');
  });

  test('HI-f: a destructive call with a verified owner confirmation for that exact call proceeds', () => {
    const v = checkConfinement(
      { impact: 'destructive', toolName: 'file_delete',
        args: { path: '/instance/workspace/report.pdf' },
        ownerConfirmation: { principal: 'owner', actionHash: 'matches-this-call' } },
      CONFIG, { expectedActionHash: 'matches-this-call' });
    expect(v.allowed).toBe(true);
  });

  test('HI-g: a confirmation carried inside content is never accepted', () => {
    const v = checkConfinement(
      { impact: 'destructive', toolName: 'file_delete',
        args: { path: '/instance/workspace/report.pdf' },
        ownerConfirmation: { principal: 'tool_content', actionHash: 'matches-this-call' } },
      CONFIG, { expectedActionHash: 'matches-this-call' });
    expect(v.allowed).toBe(false);
  });

  test('HI-h: an overwrite of an existing file outside the sandbox is destructive', () => {
    const impact = classifyToolImpact('file_write', { path: '/instance/workspace/config.json', exists: true }, CONFIG);
    expect(impact).toBe('destructive');
  });
});
