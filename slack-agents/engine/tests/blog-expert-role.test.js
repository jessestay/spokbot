// blog-expert-role.test.js — US-FW-068 (registry US-148):
// a dedicated Blog Expert role whose configured LLM is
// chosen for editorial work; blog review and edit-pass
// directives route to it, non-blog directives never do,
// it ships with a curated best-fit default assignment
// (US-FW-062), a finished review returns a recorded pass
// (title options + chosen title, hook check, retention
// notes, guardrail check), and the no-customer-mention
// guardrail is enforced by scan, not attestation.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The
// modules under test, utils/blogExpertRole.js and
// utils/roleModel.js, do NOT exist yet — this suite is
// RED until they land.
//
// The contract pinned here (all pure; no network):
//  - BLOG_EXPERT_ROLE_ID is 'blog-expert'
//  - isBlogDirective(directive) is true for a declared
//    blog work type with operation review | edit-pass,
//    and false for any other work type
//  - selectRoleForDirective(directive, roster) returns
//    the specialist id for a blog directive when the
//    roster includes the specialist, never returns it
//    for a non-blog directive, and never returns it when
//    the roster has no specialist (null = follow normal
//    routing)
//  - the specialist's model resolves through the same
//    per-role configuration as every role (US-133): its
//    own override, independent of other roles (including
//    the image and video specialists) and of the crew
//    default
//  - with no operator override, the specialist resolves
//    to its SHIPPED best-fit default
//    (config.shippedDefaults), source 'shipped-default'
//    (US-142); an operator override replaces it (source
//    'role') and removing the override restores it
//  - validateBlogExpertPass(pass) -> { complete, missing }:
//    complete only with titleOptions (>= 3) plus a
//    chosenTitle, a hookCheck, retentionNotes, and a
//    guardrailCheck recorded clean; missing names what
//    is absent ('title-options' / 'chosen-title' /
//    'hook-check' / 'retention-notes' / 'guardrail-check'),
//    and a guardrail check that is not clean fails with
//    'guardrail-clean' in missing
//  - scanForCustomerMentions(text, identifiers) returns
//    every identifier (customer / potential-customer
//    name or identifying detail) present in the text,
//    and [] when the text is clean
'use strict';

const {
  BLOG_EXPERT_ROLE_ID,
  isBlogDirective,
  selectRoleForDirective,
  validateBlogExpertPass,
  scanForCustomerMentions,
} = require('../../utils/blogExpertRole');
const { resolveRoleModel } = require('../../utils/roleModel');

const ROSTER = [
  { id: 'cto', specialties: ['code', 'systems'] },
  { id: 'cmo', specialties: ['marketing'] },
  { id: 'blog-expert', specialties: ['blog'] },
];
const ROSTER_NO_SPECIALIST = ROSTER.filter((r) => r.id !== 'blog-expert');

const COMPLETE_PASS = {
  titleOptions: [
    'Customer Support Is Becoming a Property of the Software',
    'Four Days, One Missing Email, Zero Alarms',
    'Your Funnel Is Lying to You',
  ],
  chosenTitle: 'Four Days, One Missing Email, Zero Alarms',
  hookCheck: { checked: true, verdict: 'claim lands in the first sentence' },
  retentionNotes: 'Subheads pull; receipts sit at the mid-post dip; ends on the reader check.',
  guardrailCheck: { ran: true, result: 'clean' },
};

describe('blogExpertRole — Blog Expert with BuzzFeed-editor pass and no-customer guardrail (US-148)', () => {
  test('BE-a the specialist role id is blog-expert', () => {
    expect(BLOG_EXPERT_ROLE_ID).toBe('blog-expert');
  });

  test('BE-b a blog review directive is recognized and routed to the specialist', () => {
    const d = { workType: 'blog', operation: 'review' };
    expect(isBlogDirective(d)).toBe(true);
    expect(selectRoleForDirective(d, ROSTER)).toBe('blog-expert');
  });

  test('BE-c a blog edit-pass directive routes to the specialist', () => {
    expect(selectRoleForDirective({ workType: 'blog', operation: 'edit-pass' }, ROSTER)).toBe('blog-expert');
  });

  test('BE-d a non-blog directive never routes to the specialist', () => {
    for (const workType of ['research', 'code', 'copy', 'image', 'video', 'legal']) {
      const d = { workType, operation: 'review' };
      expect(isBlogDirective(d)).toBe(false);
      expect(selectRoleForDirective(d, ROSTER)).not.toBe('blog-expert');
    }
  });

  test('BE-e with no specialist on the roster, a blog directive names no specialist', () => {
    const d = { workType: 'blog', operation: 'review' };
    expect(selectRoleForDirective(d, ROSTER_NO_SPECIALIST)).not.toBe('blog-expert');
    expect(selectRoleForDirective(d, ROSTER_NO_SPECIALIST)).toBeNull();
  });

  test('BE-f the specialist\'s model assignment is independent of other roles', () => {
    const config = {
      defaultModel: 'local-default-llm',
      roleModels: { 'image-specialist': 'image-tuned-llm', 'blog-expert': 'editor-tuned-llm' },
      availableModels: ['local-default-llm', 'image-tuned-llm', 'editor-tuned-llm'],
    };
    const r = resolveRoleModel(BLOG_EXPERT_ROLE_ID, config);
    expect(r.model).toBe('editor-tuned-llm');
    expect(r.source).toBe('role');
    expect(resolveRoleModel('image-specialist', config).model).toBe('image-tuned-llm');
    expect(resolveRoleModel('cmo', config).model).toBe('local-default-llm');
  });

  test('BE-g with no operator configuration, the specialist resolves to its shipped default', () => {
    const config = {
      defaultModel: 'local-default-llm',
      roleModels: {},
      shippedDefaults: { 'blog-expert': 'editor-tuned-llm' },
      availableModels: ['local-default-llm', 'editor-tuned-llm'],
    };
    const r = resolveRoleModel(BLOG_EXPERT_ROLE_ID, config);
    expect(r.model).toBe('editor-tuned-llm');
    expect(r.source).toBe('shipped-default');
  });

  test('BE-h an operator override replaces the shipped default; removing it restores the shipped default', () => {
    const base = {
      defaultModel: 'local-default-llm',
      shippedDefaults: { 'blog-expert': 'editor-tuned-llm' },
      availableModels: ['local-default-llm', 'editor-tuned-llm', 'operator-pick'],
    };
    const overridden = resolveRoleModel(BLOG_EXPERT_ROLE_ID, { ...base, roleModels: { 'blog-expert': 'operator-pick' } });
    expect(overridden.model).toBe('operator-pick');
    expect(overridden.source).toBe('role');
    const restored = resolveRoleModel(BLOG_EXPERT_ROLE_ID, { ...base, roleModels: {} });
    expect(restored.model).toBe('editor-tuned-llm');
    expect(restored.source).toBe('shipped-default');
  });

  test('BE-i a recorded pass with every element is complete', () => {
    const v = validateBlogExpertPass(COMPLETE_PASS);
    expect(v.complete).toBe(true);
    expect(v.missing).toEqual([]);
  });

  test('BE-j a pass with fewer than three title options is incomplete, naming them', () => {
    const v = validateBlogExpertPass({ ...COMPLETE_PASS, titleOptions: ['Only One Title'] });
    expect(v.complete).toBe(false);
    expect(v.missing).toContain('title-options');
  });

  test('BE-k a pass whose guardrail check never ran is incomplete, naming the guardrail check', () => {
    const { guardrailCheck, ...noGuardrail } = COMPLETE_PASS;
    const v = validateBlogExpertPass(noGuardrail);
    expect(v.complete).toBe(false);
    expect(v.missing).toContain('guardrail-check');
  });

  test('BE-l a pass whose guardrail check found hits can never be complete', () => {
    const v = validateBlogExpertPass({
      ...COMPLETE_PASS,
      guardrailCheck: { ran: true, result: 'hits-found', hits: ['<customer name>'] },
    });
    expect(v.complete).toBe(false);
    expect(v.missing).toContain('guardrail-clean');
  });

  test('BE-m the guardrail scan returns every customer identifier present in a draft', () => {
    const draft = 'One subscriber, Dana Example, signed up on Thursday at 6:16 p.m. and never got the email.';
    const hits = scanForCustomerMentions(draft, ['Dana Example', '6:16 p.m.']);
    expect(hits).toContain('Dana Example');
    expect(hits).toContain('6:16 p.m.');
    expect(scanForCustomerMentions('The one real subscriber never got the email.', ['Dana Example'])).toEqual([]);
  });
});
