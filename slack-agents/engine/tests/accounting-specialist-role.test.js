// accounting-specialist-role.test.js — US-FW-061 (registry
// US-141): the EXISTING CFO role (agents/cfo.js, role id 'cfo')
// runs on its own configured LLM chosen for accounting work;
// accounting directives route to it, non-accounting directives
// never do, it ships with a curated best-fit default assignment
// (US-FW-062), and a finished accounting task returns the
// figures plus the source records they reconcile to. No
// duplicate finance role is created — this suite pins the
// existing role's contracts.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The modules
// under test, utils/accountingSpecialistRole.js and
// utils/roleModel.js, do NOT exist yet — this suite is RED
// until they land.
//
// The contract pinned here (all pure; no network):
//  - ACCOUNTING_SPECIALIST_ROLE_ID is 'cfo' (the existing role)
//  - isAccountingDirective(directive) is true for a declared
//    accounting work type with operation reconcile | report |
//    close, and false for any other work type
//  - selectRoleForDirective(directive, roster) returns 'cfo'
//    for an accounting directive when the roster includes the
//    CFO, never returns it for a non-accounting directive, and
//    never returns it when the roster has no CFO (null = follow
//    normal routing)
//  - the CFO's model resolves through the same per-role
//    configuration as every role (US-133): its own override,
//    independent of other roles and of the crew default
//  - with no operator override, the CFO resolves to its SHIPPED
//    best-fit default (config.shippedDefaults), source
//    'shipped-default' (US-142); an operator override replaces
//    it (source 'role') and removing the override restores it
//  - validateAccountingDeliverable(result) -> { complete,
//    missing }: complete only with both the figures and the
//    source records they reconcile to; missing names what is
//    absent ('figures' / 'sourceRecords')
'use strict';

const {
  ACCOUNTING_SPECIALIST_ROLE_ID,
  isAccountingDirective,
  selectRoleForDirective,
  validateAccountingDeliverable,
} = require('../../utils/accountingSpecialistRole');
const { resolveRoleModel } = require('../../utils/roleModel');

const ROSTER = [
  { id: 'cto', specialties: ['code', 'systems'] },
  { id: 'cmo', specialties: ['marketing'] },
  { id: 'cfo', specialties: ['accounting'] },
];
const ROSTER_NO_SPECIALIST = ROSTER.filter((r) => r.id !== 'cfo');

describe('accountingSpecialistRole — the CFO on its own LLM (US-141)', () => {
  test('AS-a the accounting specialist is the existing cfo role', () => {
    expect(ACCOUNTING_SPECIALIST_ROLE_ID).toBe('cfo');
  });

  test('AS-b a reconciliation directive is recognized and routed to the CFO', () => {
    const d = { workType: 'accounting', operation: 'reconcile' };
    expect(isAccountingDirective(d)).toBe(true);
    expect(selectRoleForDirective(d, ROSTER)).toBe('cfo');
  });

  test('AS-c report and close directives route to the CFO', () => {
    expect(selectRoleForDirective({ workType: 'accounting', operation: 'report' }, ROSTER)).toBe('cfo');
    expect(selectRoleForDirective({ workType: 'accounting', operation: 'close' }, ROSTER)).toBe('cfo');
  });

  test('AS-d a non-accounting directive never routes to the CFO', () => {
    for (const workType of ['research', 'code', 'copy', 'image', 'legal']) {
      const d = { workType, operation: 'reconcile' };
      expect(isAccountingDirective(d)).toBe(false);
      expect(selectRoleForDirective(d, ROSTER)).not.toBe('cfo');
    }
  });

  test('AS-e with no CFO on the roster, an accounting directive names no CFO', () => {
    const d = { workType: 'accounting', operation: 'reconcile' };
    expect(selectRoleForDirective(d, ROSTER_NO_SPECIALIST)).not.toBe('cfo');
    expect(selectRoleForDirective(d, ROSTER_NO_SPECIALIST)).toBeNull();
  });

  test('AS-f the CFO\'s model assignment is independent of other roles', () => {
    const config = {
      defaultModel: 'local-default-llm',
      roleModels: { cto: 'strong-reasoner', cfo: 'numbers-tuned-llm' },
      availableModels: ['local-default-llm', 'strong-reasoner', 'numbers-tuned-llm'],
    };
    const r = resolveRoleModel(ACCOUNTING_SPECIALIST_ROLE_ID, config);
    expect(r.model).toBe('numbers-tuned-llm');
    expect(r.source).toBe('role');
    expect(resolveRoleModel('cto', config).model).toBe('strong-reasoner');
    expect(resolveRoleModel('cmo', config).model).toBe('local-default-llm');
  });

  test('AS-g with no operator configuration, the CFO resolves to its shipped default', () => {
    const config = {
      defaultModel: 'local-default-llm',
      roleModels: {},
      shippedDefaults: { cfo: 'numbers-tuned-llm' },
      availableModels: ['local-default-llm', 'numbers-tuned-llm'],
    };
    const r = resolveRoleModel(ACCOUNTING_SPECIALIST_ROLE_ID, config);
    expect(r.model).toBe('numbers-tuned-llm');
    expect(r.source).toBe('shipped-default');
  });

  test('AS-h an operator override replaces the shipped default; removing it restores the shipped default', () => {
    const base = {
      defaultModel: 'local-default-llm',
      shippedDefaults: { cfo: 'numbers-tuned-llm' },
      availableModels: ['local-default-llm', 'numbers-tuned-llm', 'operator-pick'],
    };
    const overridden = resolveRoleModel(ACCOUNTING_SPECIALIST_ROLE_ID, { ...base, roleModels: { cfo: 'operator-pick' } });
    expect(overridden.model).toBe('operator-pick');
    expect(overridden.source).toBe('role');
    const restored = resolveRoleModel(ACCOUNTING_SPECIALIST_ROLE_ID, { ...base, roleModels: {} });
    expect(restored.model).toBe('numbers-tuned-llm');
    expect(restored.source).toBe('shipped-default');
  });

  test('AS-i a deliverable with figures and source records is complete', () => {
    const v = validateAccountingDeliverable({
      figures: { novemberRevenue: 12840.50, novemberExpenses: 3912.75, net: 8927.75 },
      sourceRecords: ['stripe payouts 2026-11 (31 rows)', 'paypal transactions 2026-11 (export)'],
    });
    expect(v.complete).toBe(true);
    expect(v.missing).toEqual([]);
  });

  test('AS-j a deliverable missing its figures is incomplete, naming the figures', () => {
    const v = validateAccountingDeliverable({
      sourceRecords: ['stripe payouts 2026-11 (31 rows)'],
    });
    expect(v.complete).toBe(false);
    expect(v.missing).toContain('figures');
  });

  test('AS-k a deliverable missing its source records is incomplete, naming them', () => {
    const v = validateAccountingDeliverable({ figures: { net: 8927.75 } });
    expect(v.complete).toBe(false);
    expect(v.missing).toContain('sourceRecords');
  });
});
