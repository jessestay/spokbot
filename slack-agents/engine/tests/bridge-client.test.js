// bridge-client.test.js — US-FW-044 / US-FW-045 (registry US-124 / US-125):
// the Bridge client Spokbot ships.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module under
// test, utils/bridgeClient.js, does NOT exist yet — this suite is RED
// until it lands, and no Bridge client work proceeds past these red
// tests.
//
// The contract pinned here (design of record: the Bridge design doc,
// "Harness-agnostic by design"):
//  - The hosted Bridge app is the only system of record; the client
//    holds no board state and speaks only /api/sync/*.
//  - Construction takes exactly the API base URL + the sync token
//    (+ an injected http transport for tests). A harness label may be
//    accepted for logging but must never change a request.
//  - Every request carries the x-bridge-token header; the token never
//    appears in a thrown error.
//  - decide() validates the status locally
//    (open|approved|deferred|dismissed) and makes no network call for
//    an invalid one.
//  - There is no local fallback: a failed call throws a Bridge
//    failure; the client never serves a cached board.
'use strict';

const { createBridgeClient } = require('../../utils/bridgeClient');

const BASE = 'https://bridge.example.test';
const TOKEN = 'test-token-never-print-me';

function fakeHttp(handler) {
  const calls = [];
  const http = async (req) => {
    calls.push(req);
    return handler(req);
  };
  return { http, calls };
}

const okJson = (json) => async () => ({ status: 200, json });

describe('bridgeClient — decisions (US-124)', () => {
  test('getDecisions reads GET /api/sync/decisions with the token header', async () => {
    const { http, calls } = fakeHttp(okJson({ decisions: [{ slug: 'a', status: 'open' }] }));
    const client = createBridgeClient({ baseUrl: BASE, token: TOKEN, http });
    const out = await client.getDecisions();
    expect(out.decisions).toEqual([{ slug: 'a', status: 'open' }]);
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe('GET');
    expect(calls[0].url).toBe(`${BASE}/api/sync/decisions`);
    expect(calls[0].headers['x-bridge-token']).toBe(TOKEN);
  });

  test('decide posts {slug, status} to POST /api/sync/decide', async () => {
    const { http, calls } = fakeHttp(okJson({ ok: true }));
    const client = createBridgeClient({ baseUrl: BASE, token: TOKEN, http });
    await client.decide('some-decision', 'approved');
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe('POST');
    expect(calls[0].url).toBe(`${BASE}/api/sync/decide`);
    expect(calls[0].body).toEqual({ slug: 'some-decision', status: 'approved' });
  });

  test('decide rejects an invalid status before any network call', async () => {
    const { http, calls } = fakeHttp(okJson({ ok: true }));
    const client = createBridgeClient({ baseUrl: BASE, token: TOKEN, http });
    await expect(client.decide('some-decision', 'maybe')).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });

  test('addDecision, deleteDecision and appendLog map to their /api/sync endpoints', async () => {
    const { http, calls } = fakeHttp(okJson({ ok: true }));
    const client = createBridgeClient({ baseUrl: BASE, token: TOKEN, http });
    await client.addDecision({
      title: 'T', context: 'C', recommendation: 'R', urgency: 'soon', waitingSinceLabel: 'Waiting · just now',
    });
    await client.deleteDecision('some-decision');
    await client.appendLog({ title: 'L', detail: 'D' });
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      `POST ${BASE}/api/sync/decision`,
      `POST ${BASE}/api/sync/delete`,
      `POST ${BASE}/api/sync/log`,
    ]);
    expect(calls[1].body).toEqual({ slug: 'some-decision' });
    expect(calls[2].body).toEqual({ title: 'L', detail: 'D' });
  });

  test('appendHistory and getHistory use /api/sync/history', async () => {
    const { http, calls } = fakeHttp(okJson({ series: {} }));
    const client = createBridgeClient({ baseUrl: BASE, token: TOKEN, http });
    await client.appendHistory({ series: 'spokbot-tests', value: 46 });
    const out = await client.getHistory();
    expect(out).toEqual({ series: {} });
    expect(calls[0].method).toBe('POST');
    expect(calls[0].url).toBe(`${BASE}/api/sync/history`);
    expect(calls[0].body).toMatchObject({ series: 'spokbot-tests', value: 46 });
    expect(calls[1].method).toBe('GET');
    expect(calls[1].url).toBe(`${BASE}/api/sync/history`);
  });
});

describe('bridgeClient — failures never leak the token and never fall back (US-124)', () => {
  test('a 401 surfaces as a Bridge failure that does not contain the token', async () => {
    const { http } = fakeHttp(async () => ({ status: 401, json: { error: 'unauthorized' } }));
    const client = createBridgeClient({ baseUrl: BASE, token: TOKEN, http });
    let err;
    try {
      await client.getDecisions();
    } catch (e) {
      err = e;
    }
    expect(err).toBeDefined();
    expect(String(err && err.message)).not.toContain(TOKEN);
  });

  test('an unreachable Bridge throws — no local board is ever served', async () => {
    const { http } = fakeHttp(async () => { throw new Error('ECONNREFUSED'); });
    const client = createBridgeClient({ baseUrl: BASE, token: TOKEN, http });
    await expect(client.getDecisions()).rejects.toThrow();
  });
});

describe('bridgeClient — harness-agnostic (US-125)', () => {
  test('two clients with different harness labels produce identical requests', async () => {
    const a = fakeHttp(okJson({ decisions: [] }));
    const b = fakeHttp(okJson({ decisions: [] }));
    const clientA = createBridgeClient({ baseUrl: BASE, token: TOKEN, http: a.http, harness: 'muse-artifact' });
    const clientB = createBridgeClient({ baseUrl: BASE, token: TOKEN, http: b.http, harness: 'slack-client' });
    await clientA.decide('d1', 'deferred');
    await clientB.decide('d1', 'deferred');
    expect(a.calls).toEqual(b.calls);
  });

  test('every request the client makes stays under /api/sync/*', async () => {
    const { http, calls } = fakeHttp(okJson({ ok: true, decisions: [], series: {} }));
    const client = createBridgeClient({ baseUrl: BASE, token: TOKEN, http });
    await client.getDecisions();
    await client.decide('d1', 'open');
    await client.addDecision({ title: 'T', context: 'C', recommendation: 'R', urgency: 'soon', waitingSinceLabel: 'W' });
    await client.deleteDecision('d1');
    await client.appendLog({ title: 'L', detail: 'D' });
    await client.appendHistory({ series: 's', value: 1 });
    await client.getHistory();
    for (const c of calls) {
      expect(c.url.startsWith(`${BASE}/api/sync/`)).toBe(true);
      expect(c.headers['x-bridge-token']).toBe(TOKEN);
    }
  });
});
