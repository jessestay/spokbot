// legal-specialist-role.test.js — US-FW-060 (registry US-140):
// the EXISTING Lawyer role (agents/lawyer.js, role id 'lawyer')
// runs on its own configured LLM chosen for legal work; legal
// directives route to it, non-legal directives never do, it
// ships with a curated best-fit default assignment (US-FW-062),
// and a finished legal task returns the document or analysis
// plus its sources or citations. No duplicate legal role is
// created — this suite pins the existing role's contracts.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The modules
// under test, utils/legalSpecialistRole.js and utils/roleModel.js,
// do NOT exist yet — this suite is RED until they land.
//
// The contract pinned here (all pure; no network):
//  - LEGAL_SPECIALIST_ROLE_ID is 'lawyer' (the existing role)
//  - isLegalDirective(directive) is true for a declared legal
//    work type with operation review | analyze | draft, and
//    false for any other work type
//  - selectRoleForDirective(directive, roster) returns 'lawyer'
//    for a legal directive when the roster includes the Lawyer,
//    never returns it for a non-legal directive, and never
//    returns it when the roster has no Lawyer (null = follow
//    normal routing)
//  - the Lawyer's model resolves through the same per-role
//    configuration as every role (US-133): its own override,
//    independent of other roles and of the crew default
//  - with no operator override, the Lawyer resolves to its
//    SHIPPED best-fit default (config.shippedDefaults), source
//    'shipped-default' (US-142); an operator override replaces
//    it (source 'role') and removing the override restores it
//  - validateLegalDeliverable(result) -> { complete, missing }:
//    complete only with both the document or analysis and its
//    sources or citations; missing names what is absent
//    ('document' / 'citations')
'use strict';

const {
  LEGAL_SPECIALIST_ROLE_ID,
  isLegalDirective,
  selectRoleForDirective,
  validateLegalDeliverable,
} = require('../../utils/legalSpecialistRole');
const { resolveRoleModel } = require('../../utils/roleModel');

const ROSTER = [
  { id: 'cto', specialties: ['code', 'systems'] },
  { id: 'cmo', specialties: ['marketing'] },
  { id: 'lawyer', specialties: ['legal'] },
];
const ROSTER_NO_SPECIALIST = ROSTER.filter((r) => r.id !== 'lawyer');

describe('legalSpecialistRole — the Lawyer on its own LLM (US-140)', () => {
  test('LS-a the legal specialist is the existing lawyer role', () => {
    expect(LEGAL_SPECIALIST_ROLE_ID).toBe('lawyer');
  });

  test('LS-b a contract-review directive is recognized and routed to the Lawyer', () => {
    const d = { workType: 'legal', operation: 'review' };
    expect(isLegalDirective(d)).toBe(true);
    expect(selectRoleForDirective(d, ROSTER)).toBe('lawyer');
  });

  test('LS-c analyze and draft directives route to the Lawyer', () => {
    expect(selectRoleForDirective({ workType: 'legal', operation: 'analyze' }, ROSTER)).toBe('lawyer');
    expect(selectRoleForDirective({ workType: 'legal', operation: 'draft' }, ROSTER)).toBe('lawyer');
  });

  test('LS-d a non-legal directive never routes to the Lawyer', () => {
    for (const workType of ['research', 'code', 'copy', 'image', 'accounting']) {
      const d = { workType, operation: 'review' };
      expect(isLegalDirective(d)).toBe(false);
      expect(selectRoleForDirective(d, ROSTER)).not.toBe('lawyer');
    }
  });

  test('LS-e with no Lawyer on the roster, a legal directive names no Lawyer', () => {
    const d = { workType: 'legal', operation: 'review' };
    expect(selectRoleForDirective(d, ROSTER_NO_SPECIALIST)).not.toBe('lawyer');
    expect(selectRoleForDirective(d, ROSTER_NO_SPECIALIST)).toBeNull();
  });

  test('LS-f the Lawyer\'s model assignment is independent of other roles', () => {
    const config = {
      defaultModel: 'local-default-llm',
      roleModels: { cto: 'strong-reasoner', lawyer: 'legal-tuned-llm' },
      availableModels: ['local-default-llm', 'strong-reasoner', 'legal-tuned-llm'],
    };
    const r = resolveRoleModel(LEGAL_SPECIALIST_ROLE_ID, config);
    expect(r.model).toBe('legal-tuned-llm');
    expect(r.source).toBe('role');
    expect(resolveRoleModel('cto', config).model).toBe('strong-reasoner');
    expect(resolveRoleModel('cmo', config).model).toBe('local-default-llm');
  });

  test('LS-g with no operator configuration, the Lawyer resolves to its shipped default', () => {
    const config = {
      defaultModel: 'local-default-llm',
      roleModels: {},
      shippedDefaults: { lawyer: 'legal-tuned-llm' },
      availableModels: ['local-default-llm', 'legal-tuned-llm'],
    };
    const r = resolveRoleModel(LEGAL_SPECIALIST_ROLE_ID, config);
    expect(r.model).toBe('legal-tuned-llm');
    expect(r.source).toBe('shipped-default');
  });

  test('LS-h an operator override replaces the shipped default; removing it restores the shipped default', () => {
    const base = {
      defaultModel: 'local-default-llm',
      shippedDefaults: { lawyer: 'legal-tuned-llm' },
      availableModels: ['local-default-llm', 'legal-tuned-llm', 'operator-pick'],
    };
    const overridden = resolveRoleModel(LEGAL_SPECIALIST_ROLE_ID, { ...base, roleModels: { lawyer: 'operator-pick' } });
    expect(overridden.model).toBe('operator-pick');
    expect(overridden.source).toBe('role');
    const restored = resolveRoleModel(LEGAL_SPECIALIST_ROLE_ID, { ...base, roleModels: {} });
    expect(restored.model).toBe('legal-tuned-llm');
    expect(restored.source).toBe('shipped-default');
  });

  test('LS-i a deliverable with document and citations is complete', () => {
    const v = validateLegalDeliverable({
      document: 'legal/vendor-msa-review-2026-11-30.md',
      citations: ['MSA §8.2 (indemnity cap)', 'Utah Code §13-11-4 (unfair practices)'],
    });
    expect(v.complete).toBe(true);
    expect(v.missing).toEqual([]);
  });

  test('LS-j a deliverable missing its document is incomplete, naming the document', () => {
    const v = validateLegalDeliverable({
      citations: ['MSA §8.2 (indemnity cap)'],
    });
    expect(v.complete).toBe(false);
    expect(v.missing).toContain('document');
  });

  test('LS-k a deliverable missing its citations is incomplete, naming them', () => {
    const v = validateLegalDeliverable({ document: 'legal/vendor-msa-review-2026-11-30.md' });
    expect(v.complete).toBe(false);
    expect(v.missing).toContain('citations');
  });
});
