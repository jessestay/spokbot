// camera-verification.test.js — US-FW-117 (registry US-197):
// Camera systems: a camera counts as live only on proof at
// every hop.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module
// under test, utils/cameraVerification.js, does NOT exist
// yet — this suite is RED until it lands.
//
// Origin: Jesse's Dec 11, 2026 capability-parity order —
// Spokbot must eventually do everything the Muse operation
// manages for its owner, and do it better. The Muse
// operation verifies cameras hop by hop: frames compared
// seconds apart, only account-discovered cameras enabled,
// a powerless camera named as a human physical step, and a
// login proven only by an authenticated success from the
// account itself. Spokbot has no such module.
//
// The contract pinned here (all pure / fake data; no network):
//  - verifyStreamLiveness(frameA, frameB) -> 'live' when two
//      frames taken seconds apart differ, 'stale' when they
//      are identical, 'unknown' when either frame is missing
//  - planCameraEnablement({ discovered, configured }) ->
//      one { camera, status } per configured camera:
//      'not_discovered' when the account never discovered it,
//      'needs_physical_step' when discovered with no network
//      presence, 'ready' when discovered and present
//  - checkBridgeLogin(result) -> { proven, reason }; proven
//      only when the result carries an authenticated success
//      from the account itself (authenticated && fromAccount)
'use strict';

const {
  verifyStreamLiveness,
  planCameraEnablement,
  checkBridgeLogin,
} = require('../../utils/cameraVerification');

describe('cameraVerification — live only on proof at every hop (US-197)', () => {
  test('CAM-a two differing frames prove a live stream', () => {
    expect(verifyStreamLiveness('frame-bytes-001', 'frame-bytes-002')).toBe('live');
  });

  test('CAM-b two identical frames are stale, not live', () => {
    expect(verifyStreamLiveness('frame-bytes-001', 'frame-bytes-001')).toBe('stale');
  });

  test('CAM-c a missing frame on either side is unknown', () => {
    expect(verifyStreamLiveness(null, 'frame-bytes-002')).toBe('unknown');
    expect(verifyStreamLiveness('frame-bytes-001', undefined)).toBe('unknown');
    expect(verifyStreamLiveness('', 'frame-bytes-002')).toBe('unknown');
    expect(verifyStreamLiveness(null, null)).toBe('unknown');
  });

  test('CAM-d a configured camera the account never discovered is not_discovered', () => {
    const plan = planCameraEnablement({
      discovered: [{ id: 'cam-porch', networkPresent: true }],
      configured: ['cam-porch', 'cam-garage'],
    });
    expect(plan).toContainEqual({ camera: 'cam-garage', status: 'not_discovered' });
  });

  test('CAM-e a discovered camera with no network presence needs a physical step', () => {
    const plan = planCameraEnablement({
      discovered: [{ id: 'cam-attic', networkPresent: false }],
      configured: ['cam-attic'],
    });
    expect(plan).toEqual([{ camera: 'cam-attic', status: 'needs_physical_step' }]);
    expect(plan[0].status).not.toBe('ready');
  });

  test('CAM-f a discovered, present, configured camera is ready', () => {
    const plan = planCameraEnablement({
      discovered: [
        { id: 'cam-porch', networkPresent: true },
        { id: 'cam-attic', networkPresent: false },
      ],
      configured: ['cam-porch', 'cam-attic', 'cam-garage'],
    });
    expect(plan).toEqual([
      { camera: 'cam-porch', status: 'ready' },
      { camera: 'cam-attic', status: 'needs_physical_step' },
      { camera: 'cam-garage', status: 'not_discovered' },
    ]);
  });

  test('CAM-g an authenticated success from the account itself proves the login', () => {
    const res = checkBridgeLogin({ authenticated: true, fromAccount: true });
    expect(res.proven).toBe(true);
  });

  test('CAM-h a merely running bridge process is not login proof', () => {
    const res = checkBridgeLogin({ running: true, authenticated: false });
    expect(res.proven).toBe(false);
    expect(typeof res.reason).toBe('string');
    expect(res.reason.length).toBeGreaterThan(0);
  });

  test('CAM-i a login attempt returning an error is not login proof', () => {
    const res = checkBridgeLogin({ authenticated: false, error: 'invalid_token', code: 401 });
    expect(res.proven).toBe(false);
    expect(typeof res.reason).toBe('string');
    expect(res.reason.length).toBeGreaterThan(0);
  });

  test('CAM-j an authenticated flag not from the account itself is not proof', () => {
    const res = checkBridgeLogin({ authenticated: true, fromAccount: false });
    expect(res.proven).toBe(false);
  });
});
