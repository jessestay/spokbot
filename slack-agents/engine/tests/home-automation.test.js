// home-automation.test.js — US-FW-116 (registry US-196):
// Home automation operation: routines live in the home
// platform, verified after every change.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/homeAutomation.js, does NOT exist yet —
// this suite is RED until it lands.
//
// Origin: Jesse's Dec 11, 2026 capability-parity order —
// Spokbot must eventually do everything the Muse operation
// manages for its owner, and do it better. The Muse
// operation migrates routines off legacy automation systems
// into the home platform, verifies device state by read-back
// before calling a change done, and treats certain platform
// configurations as protected. Spokbot has no such module.
//
// The contract pinned here (all pure / fake data; no network):
//  - planRoutineMigration(legacyRoutines, platformAutomations)
//      -> one entry per legacy routine:
//         { routine, action, replacement }; a platform
//         automation names its legacy routine in `replaces`;
//         replaced routines are 'remove_legacy' (never a
//         run-in-parallel action), unreplaced are
//         'legacy_only' with replacement null
//  - verifyDeviceState(expected, actual)
//      -> { results: [{ device, match }], ok }; match only
//         when the read-back equals every expected field; a
//         device missing from the read-back never matches
//  - checkProtectedConfigs(before, after, protectedNames)
//      -> names of protected configs whose content changed
//         or vanished, in protectedNames order; a non-empty
//         return means the whole change run failed
'use strict';

const {
  planRoutineMigration,
  verifyDeviceState,
  checkProtectedConfigs,
} = require('../../utils/homeAutomation');

describe('homeAutomation — routines in the platform, changes verified (US-196)', () => {
  test('HA-a a migrated routine is marked remove_legacy and names its replacement', () => {
    const plan = planRoutineMigration(
      [{ name: 'Morning lights' }, { name: 'Night lockup' }],
      [{ name: 'Platform: Morning lights', replaces: 'Morning lights' }],
    );
    const entry = plan.find(e => e.routine === 'Morning lights');
    expect(entry.action).toBe('remove_legacy');
    expect(entry.replacement).toBe('Platform: Morning lights');
  });

  test('HA-b no plan entry runs a routine in parallel, and every routine appears exactly once', () => {
    const legacy = [
      { name: 'Morning lights' },
      { name: 'Night lockup' },
      { name: 'Away mode' },
    ];
    const plan = planRoutineMigration(legacy, [
      { name: 'Platform: Morning lights', replaces: 'Morning lights' },
      { name: 'Platform: Away mode', replaces: 'Away mode' },
    ]);
    expect(plan).toHaveLength(3);
    expect(plan.map(e => e.routine).sort()).toEqual(
      ['Away mode', 'Morning lights', 'Night lockup'],
    );
    for (const entry of plan) {
      expect(entry.action).not.toMatch(/parallel|dual|both/);
      expect(['remove_legacy', 'legacy_only']).toContain(entry.action);
    }
  });

  test('HA-c a routine with no replacement yet stays legacy_only', () => {
    const plan = planRoutineMigration(
      [{ name: 'Night lockup' }],
      [{ name: 'Platform: Morning lights', replaces: 'Morning lights' }],
    );
    expect(plan).toEqual([
      { routine: 'Night lockup', action: 'legacy_only', replacement: null },
    ]);
  });

  test('HA-d matching read-back verifies every device and the overall result is ok', () => {
    const res = verifyDeviceState(
      {
        'Porch light': { on: true, brightness: 80 },
        'Front lock': { locked: true },
      },
      {
        'Porch light': { on: true, brightness: 80 },
        'Front lock': { locked: true },
      },
    );
    expect(res.ok).toBe(true);
    expect(res.results).toEqual([
      { device: 'Porch light', match: true },
      { device: 'Front lock', match: true },
    ]);
  });

  test('HA-e a differing field or a missing device does not verify', () => {
    const res = verifyDeviceState(
      {
        'Porch light': { on: true, brightness: 80 },
        'Front lock': { locked: true },
      },
      {
        'Porch light': { on: true, brightness: 40 },
      },
    );
    expect(res.ok).toBe(false);
    expect(res.results).toEqual([
      { device: 'Porch light', match: false },
      { device: 'Front lock', match: false },
    ]);
  });

  test('HA-f a changed protected configuration is named, failing the run', () => {
    const changed = checkProtectedConfigs(
      { 'bridge-config': 'v1-bytes', 'scene-config': 'a' },
      { 'bridge-config': 'v2-bytes', 'scene-config': 'a' },
      ['bridge-config'],
    );
    expect(changed).toEqual(['bridge-config']);
  });

  test('HA-g a protected configuration that vanished counts as changed', () => {
    const changed = checkProtectedConfigs(
      { 'bridge-config': 'v1-bytes' },
      {},
      ['bridge-config'],
    );
    expect(changed).toEqual(['bridge-config']);
  });

  test('HA-h changes to unprotected configurations return no names', () => {
    const changed = checkProtectedConfigs(
      { 'bridge-config': 'v1-bytes', 'scene-config': 'a' },
      { 'bridge-config': 'v1-bytes', 'scene-config': 'b' },
      ['bridge-config'],
    );
    expect(changed).toEqual([]);
  });
});
