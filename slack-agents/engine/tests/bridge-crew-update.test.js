// bridge-crew-update.test.js — US-FW-046 (registry US-126): the
// staging Bridge crew-update contract as a tested framework module.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module under
// test, utils/bridgeCrew.js, does NOT exist yet — this suite is RED
// until it lands. The launch driver performs this contract by hand
// (curl over SSH) today; this suite is what lets the driver and any
// crew agent call it as code instead.
//
// The contract pinned here (staging app API.md; driver standing rule):
//  - postCrewUpdate({type, actor, title, detail}) posts to
//    /api/crew-update with the Bearer crew token. Types: log,
//    mission_status, decision_add.
//  - A 200 from the POST alone is NOT proof: the verify path re-reads
//    GET /api/state and succeeds only when the posted entry is found
//    in the returned state.
//  - Crew updates go to the STAGING Bridge only. The live board's
//    URL is refused at construction, before any network call, and a
//    staging failure never falls back to the live board.
'use strict';

const { createBridgeCrew } = require('../../utils/bridgeCrew');

const STAGING = 'http://127.0.0.1:4012';
const LIVE = 'https://bridge.staynalive.com';
const TOKEN = 'crew-token-never-print-me';

function fakeHttp(handler) {
  const calls = [];
  const http = async (req) => {
    calls.push(req);
    return handler(req);
  };
  return { http, calls };
}

const UPDATE = { type: 'log', actor: 'launch-driver', title: 'Run item X', detail: 'Did X; verified by Y.' };

describe('bridgeCrew — posting (US-126)', () => {
  test('postCrewUpdate posts to /api/crew-update with the Bearer crew token', async () => {
    const { http, calls } = fakeHttp(async () => ({ status: 200, json: { ok: true } }));
    const crew = createBridgeCrew({ stagingBaseUrl: STAGING, token: TOKEN, http });
    await crew.postCrewUpdate(UPDATE);
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe('POST');
    expect(calls[0].url).toBe(`${STAGING}/api/crew-update`);
    expect(calls[0].headers.authorization).toBe(`Bearer ${TOKEN}`);
    expect(calls[0].body).toMatchObject(UPDATE);
  });

  test('an unknown update type is rejected before any network call', async () => {
    const { http, calls } = fakeHttp(async () => ({ status: 200, json: { ok: true } }));
    const crew = createBridgeCrew({ stagingBaseUrl: STAGING, token: TOKEN, http });
    await expect(crew.postCrewUpdate({ ...UPDATE, type: 'announcement' })).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });
});

describe('bridgeCrew — verify after post (US-126)', () => {
  test('verify succeeds only when the entry is found in the re-read state', async () => {
    const { http, calls } = fakeHttp(async (req) => {
      if (req.url.endsWith('/api/crew-update')) return { status: 200, json: { ok: true } };
      if (req.url.endsWith('/api/state')) {
        return { status: 200, json: { log: [{ actor: 'launch-driver', title: 'Run item X', detail: 'Did X; verified by Y.' }] } };
      }
      throw new Error(`unexpected ${req.url}`);
    });
    const crew = createBridgeCrew({ stagingBaseUrl: STAGING, token: TOKEN, http });
    await expect(crew.postCrewUpdateAndVerify(UPDATE)).resolves.toBe(true);
    expect(calls.map((c) => c.url)).toEqual([`${STAGING}/api/crew-update`, `${STAGING}/api/state`]);
  });

  test('a 200 whose entry is missing from state is a failure, never a pass', async () => {
    const { http } = fakeHttp(async (req) => {
      if (req.url.endsWith('/api/crew-update')) return { status: 200, json: { ok: true } };
      if (req.url.endsWith('/api/state')) return { status: 200, json: { log: [] } };
      throw new Error(`unexpected ${req.url}`);
    });
    const crew = createBridgeCrew({ stagingBaseUrl: STAGING, token: TOKEN, http });
    await expect(crew.postCrewUpdateAndVerify(UPDATE)).rejects.toThrow();
  });
});

describe('bridgeCrew — staging only, never the live board (US-126)', () => {
  test('the live Bridge URL is refused at construction, before any network call', () => {
    const { http, calls } = fakeHttp(async () => ({ status: 200, json: {} }));
    expect(() => createBridgeCrew({ stagingBaseUrl: LIVE, token: TOKEN, http })).toThrow();
    expect(calls).toHaveLength(0);
  });

  test('a staging failure names the staging target and posts nothing anywhere else', async () => {
    const { http, calls } = fakeHttp(async () => { throw new Error('ECONNREFUSED'); });
    const crew = createBridgeCrew({ stagingBaseUrl: STAGING, token: TOKEN, http });
    let err;
    try {
      await crew.postCrewUpdate(UPDATE);
    } catch (e) {
      err = e;
    }
    expect(err).toBeDefined();
    expect(String(err && err.message)).toContain(STAGING);
    expect(calls.every((c) => c.url.startsWith(STAGING))).toBe(true);
  });
});
