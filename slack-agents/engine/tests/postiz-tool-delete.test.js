// postiz-tool-delete.test.js — US-FW-047 (registry US-127): the
// bundled Postiz tool's platform delete, Facebook first.
//
// Written tests-first (Jesse's Nov 20 BDD/TDD rule). The module under
// test, utils/postizTool.js, does NOT exist yet — this suite is RED
// until it lands, and the delete build does not proceed past these
// red tests.
//
// The contract pinned here (Postiz gap plan, item A1; GOAL.md
// "Backlog — Postiz tool"):
//  - The tool is configured per install (Postiz base URL + API key);
//    no install-specific value lives in code. All transports are
//    injected, so this suite makes no network calls. The lookup
//    payload shape below is the seam the build pins against the
//    real /public/v1 responses when it starts.
//  - deletePublishedPost(postizPostId): look the post up through
//    the Postiz public API -> issue the platform delete (Facebook:
//    Graph DELETE /{page-id}_{post-id} with the Page token the
//    channel already holds) -> VERIFY the platform post is gone ->
//    only then mark the Postiz record deleted via the public API.
//  - Fail-closed throughout (Jesse's post-publication verification
//    rule): the delete call's success response is never the proof;
//    if the platform post still reads live, the tool throws and the
//    Postiz record is left untouched. An unresolvable post ID
//    deletes nothing anywhere.
//  - The live acceptance test is separate and is NOT this suite:
//    the Gate 4 duplicate drill against a real Postiz instance
//    (launch driver, TOOL-INTEGRATION TEST ROSTER). A mock-only
//    pass does not count.
'use strict';

const { createPostizTool } = require('../../utils/postizTool');

const BASE = 'https://postiz.example.test';
const KEY = 'postiz-api-key-never-print-me';

function makeTool({ lookup, platformState }) {
  const calls = [];
  const http = async (req) => {
    calls.push(`postiz ${req.method} ${req.url}`);
    if (req.method === 'GET' && req.url === `${BASE}/public/v1/posts/p1`) {
      if (lookup === 'missing') return { status: 404, json: { error: 'not found' } };
      return {
        status: 200,
        json: {
          id: 'p1',
          platform: 'facebook',
          pageId: '6816644117',
          platformPostId: '1663310348480204',
          channelToken: 'page-token',
        },
      };
    }
    if (req.method === 'DELETE' && req.url === `${BASE}/public/v1/posts/p1`) {
      return { status: 200, json: { ok: true } };
    }
    throw new Error(`unexpected postiz call ${req.method} ${req.url}`);
  };
  const platform = {
    graphDelete: async (objectId, token) => {
      calls.push(`graph DELETE ${objectId} token:${token === 'page-token' ? 'page' : 'WRONG'}`);
      return { success: true };
    },
    fetchPostState: async () => {
      calls.push('graph READ post-state');
      return platformState; // 'gone' | 'live'
    },
  };
  const tool = createPostizTool({ baseUrl: BASE, apiKey: KEY, http, platform });
  return { tool, calls };
}

describe('postizTool.deletePublishedPost — the verified delete path (US-127)', () => {
  test('lookup -> platform delete -> verify gone -> mark Postiz record deleted, in that order', async () => {
    const { tool, calls } = makeTool({ lookup: 'found', platformState: 'gone' });
    await tool.deletePublishedPost('p1');
    expect(calls).toEqual([
      `postiz GET ${BASE}/public/v1/posts/p1`,
      'graph DELETE 6816644117_1663310348480204 token:page',
      'graph READ post-state',
      `postiz DELETE ${BASE}/public/v1/posts/p1`,
    ]);
  });

  test('the Postiz API key is sent on public-API calls', async () => {
    const seen = [];
    const http = async (req) => {
      seen.push(req);
      if (req.method === 'GET') {
        return { status: 200, json: { id: 'p1', platform: 'facebook', pageId: '1', platformPostId: '2', channelToken: 't' } };
      }
      return { status: 200, json: { ok: true } };
    };
    const platform = { graphDelete: async () => ({ success: true }), fetchPostState: async () => 'gone' };
    const tool = createPostizTool({ baseUrl: BASE, apiKey: KEY, http, platform });
    await tool.deletePublishedPost('p1');
    expect(seen.length).toBeGreaterThan(0);
    for (const req of seen) {
      expect(String(req.headers.authorization || req.headers.Authorization || '')).toContain(KEY);
    }
  });
});

describe('postizTool.deletePublishedPost — fail-closed (US-127)', () => {
  test('platform post still live after the delete call: throw, and the Postiz record is NOT marked deleted', async () => {
    const { tool, calls } = makeTool({ lookup: 'found', platformState: 'live' });
    await expect(tool.deletePublishedPost('p1')).rejects.toThrow();
    expect(calls).not.toContain(`postiz DELETE ${BASE}/public/v1/posts/p1`);
  });

  test('an unresolvable post ID deletes nothing anywhere', async () => {
    const { tool, calls } = makeTool({ lookup: 'missing', platformState: 'gone' });
    await expect(tool.deletePublishedPost('p1')).rejects.toThrow();
    expect(calls.some((c) => c.startsWith('graph DELETE'))).toBe(false);
    expect(calls.some((c) => c.startsWith('postiz DELETE'))).toBe(false);
  });
});

describe('postizTool — per-install config (US-127)', () => {
  test('construction without a base URL or API key throws', () => {
    const http = async () => ({ status: 200, json: {} });
    const platform = { graphDelete: async () => ({}), fetchPostState: async () => 'gone' };
    expect(() => createPostizTool({ apiKey: KEY, http, platform })).toThrow();
    expect(() => createPostizTool({ baseUrl: BASE, http, platform })).toThrow();
  });
});
