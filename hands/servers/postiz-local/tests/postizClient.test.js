// US-FW-204 (TDD) — postizClient unit tests against a mocked instance.
//
// Written tests-first from the acceptance criteria in
// stories/US-FW-204-postiz-local-crew-tool.md. The client is driven with a
// scripted fetch double: every test pins the request the tool WOULD send to
// Jesse's self-hosted instance (publisher.staynalive.com) — method, path,
// the `auth` header, and body shape — and the failure behavior around the
// locally-issued token. No test touches the network.
//
// Run: node --test hands/servers/postiz-local/tests/postizClient.test.js
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const {
  PostizClient,
  PostizAuthError,
  PostizApiError,
} = require(path.join(__dirname, '..', 'src', 'postizClient'));

const TOKEN = 'locally-issued-token-value';
const BASE = 'https://instance.example/api';

// A scripted fetch double. handler(call) returns { status, body } where body
// is a string; the double records every call for shape assertions.
function fakeFetch(handler) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const call = { url, init };
    calls.push(call);
    const { status, body } = handler(call);
    return {
      status,
      ok: status >= 200 && status < 300,
      text: async () => (body == null ? '' : String(body)),
    };
  };
  return { fetchImpl, calls };
}

function clientWith(handler, overrides = {}) {
  const { fetchImpl, calls } = fakeFetch(handler);
  const client = new PostizClient({
    baseUrl: BASE,
    token: TOKEN,
    fetchImpl,
    ...overrides,
  });
  return { client, calls };
}

const okJson = (obj) => ({ status: 200, body: JSON.stringify(obj) });

// ─── AC1/AC2: the token seam ────────────────────────────────────────────────

test('AC2: missing token fails closed before any network call', async () => {
  const { fetchImpl, calls } = fakeFetch(() => okJson([]));
  const client = new PostizClient({ baseUrl: BASE, token: '', fetchImpl });
  await assert.rejects(
    () => client.listChannels(),
    (err) => {
      assert.ok(err instanceof PostizAuthError, 'auth error type');
      assert.match(err.message, /POSTIZ_LOCAL_TOKEN/);
      assert.match(err.message, /not set|missing/i);
      return true;
    },
  );
  assert.equal(calls.length, 0, 'no network call was made');
});

test('AC2: token defaults to the POSTIZ_LOCAL_TOKEN environment variable', async () => {
  const saved = process.env.POSTIZ_LOCAL_TOKEN;
  process.env.POSTIZ_LOCAL_TOKEN = TOKEN;
  try {
    const { fetchImpl, calls } = fakeFetch(() => okJson([]));
    const client = new PostizClient({ baseUrl: BASE, fetchImpl });
    await client.listChannels();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].init.headers.auth, TOKEN);
  } finally {
    if (saved === undefined) delete process.env.POSTIZ_LOCAL_TOKEN;
    else process.env.POSTIZ_LOCAL_TOKEN = saved;
  }
});

test('AC1: every request carries the token in the auth header', async () => {
  const { client, calls } = clientWith(() => okJson([]));
  await client.listChannels();
  assert.equal(calls[0].init.headers.auth, TOKEN);
});

test('AC1: the token value never appears in error messages', async () => {
  const { client } = clientWith(() => ({ status: 500, body: 'boom' }));
  await assert.rejects(
    () => client.listChannels(),
    (err) => {
      assert.ok(!String(err.message).includes(TOKEN), 'token not in error');
      return true;
    },
  );
});

// ─── AC3: 401 fails closed, one attempt, no login fallback ─────────────────

test('AC3: a 401 fails closed naming the token, exactly one attempt, no login call', async () => {
  const { client, calls } = clientWith(() => ({ status: 401, body: 'unauthorized' }));
  await assert.rejects(
    () => client.listChannels(),
    (err) => {
      assert.ok(err instanceof PostizAuthError, 'auth error type');
      assert.match(err.message, /expired|revoked/i);
      assert.ok(!err.message.includes(TOKEN), 'token not in error');
      return true;
    },
  );
  assert.equal(calls.length, 1, 'exactly one attempt — no retry');
  assert.ok(
    !calls.some((c) => c.url.includes('/auth/login')),
    'no password-login fallback was attempted',
  );
});

test('AC3: a 403 is treated the same as a 401', async () => {
  const { client, calls } = clientWith(() => ({ status: 403, body: 'forbidden' }));
  await assert.rejects(() => client.listPosts(), PostizAuthError);
  assert.equal(calls.length, 1);
});

test('AC3: a non-auth failure is an API error, not an auth error', async () => {
  const { client } = clientWith(() => ({ status: 500, body: 'internal' }));
  await assert.rejects(
    () => client.listChannels(),
    (err) => {
      assert.ok(err instanceof PostizApiError, 'api error type');
      assert.equal(err.status, 500);
      return true;
    },
  );
});

// ─── AC4–AC6: reads ─────────────────────────────────────────────────────────

test('AC4: listChannels issues GET /integrations/list and returns the list', async () => {
  const payload = [{ id: 'int-1', identifier: 'bluesky', name: 'Bluesky' }];
  const { client, calls } = clientWith(() => okJson(payload));
  const out = await client.listChannels();
  assert.deepEqual(out, payload);
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].url, `${BASE}/integrations/list`);
});

test('AC5: listGroups issues GET /integrations/customers', async () => {
  const payload = [{ id: 'grp-1', name: 'Default' }];
  const { client, calls } = clientWith(() => okJson(payload));
  const out = await client.listGroups();
  assert.deepEqual(out, payload);
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].url, `${BASE}/integrations/customers`);
});

test('AC6: listPosts passes page/limit/state through as query parameters', async () => {
  const { client, calls } = clientWith(() => okJson({ posts: [] }));
  await client.listPosts({ page: 2, limit: 25, state: 'draft' });
  const url = new URL(calls[0].url);
  assert.equal(url.pathname, '/api/posts/list');
  assert.equal(url.searchParams.get('page'), '2');
  assert.equal(url.searchParams.get('limit'), '25');
  assert.equal(url.searchParams.get('state'), 'draft');
});

test('AC6: listPosts defaults to page 0, limit 100, state all', async () => {
  const { client, calls } = clientWith(() => okJson({ posts: [] }));
  await client.listPosts();
  const url = new URL(calls[0].url);
  assert.equal(url.searchParams.get('page'), '0');
  assert.equal(url.searchParams.get('limit'), '100');
  assert.equal(url.searchParams.get('state'), 'all');
});

// ─── AC7/AC8: creates ───────────────────────────────────────────────────────

test('AC7: createPost with type draft posts the composer body shape', async () => {
  const created = { group: 'grp-9', state: 'draft' };
  const { client, calls } = clientWith(() => okJson(created));
  const out = await client.createPost({
    type: 'draft',
    date: '2026-12-24T15:00:00.000Z',
    integrationId: 'int-1',
    content: 'hello from the crew',
  });
  assert.deepEqual(out, created);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].url, `${BASE}/posts/`);
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.type, 'draft');
  assert.equal(body.date, '2026-12-24T15:00:00.000Z');
  assert.equal(body.posts.length, 1);
  assert.deepEqual(body.posts[0].integration, { id: 'int-1' });
  assert.deepEqual(body.posts[0].value, [{ content: 'hello from the crew', image: [] }]);
  assert.deepEqual(body.posts[0].settings, {});
});

test('AC7: createPost passes supplied media into the value image array', async () => {
  const { client, calls } = clientWith(() => okJson({ group: 'g' }));
  const image = [{ id: 'media-1', path: '/uploads/pic.png' }];
  await client.createPost({
    type: 'draft',
    date: '2026-12-24T15:00:00.000Z',
    integrationId: 'int-1',
    content: 'with image',
    images: image,
  });
  const body = JSON.parse(calls[0].init.body);
  assert.deepEqual(body.posts[0].value[0].image, image);
});

test('AC8: createPost with type schedule carries the schedule date', async () => {
  const { client, calls } = clientWith(() => okJson({ group: 'g' }));
  await client.createPost({
    type: 'schedule',
    date: '2026-12-25T15:00:00.000Z',
    integrationId: 'int-1',
    content: 'scheduled',
  });
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.type, 'schedule');
  assert.equal(body.date, '2026-12-25T15:00:00.000Z');
});

test('AC8: createPost with type now publishes immediately', async () => {
  const { client, calls } = clientWith(() => okJson({ group: 'g' }));
  await client.createPost({
    type: 'now',
    date: '2026-12-24T15:00:00.000Z',
    integrationId: 'int-1',
    content: 'publish now',
  });
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.type, 'now');
});

test('AC8: an unknown post type is rejected before any network call', async () => {
  const { client, calls } = clientWith(() => okJson({}));
  await assert.rejects(
    () => client.createPost({
      type: 'later',
      date: '2026-12-24T15:00:00.000Z',
      integrationId: 'int-1',
      content: 'x',
    }),
    /type/i,
  );
  assert.equal(calls.length, 0);
});

// ─── Regression (Dec 23, 2026): create-body required fields ─────────────────
// Escape: the unit suite mocked responses and never validated the OUTGOING
// payload shape against the instance's rules, so this only surfaced in the
// live suite (AC13) once the token existed. The instance validates POST
// /posts/ strictly: top-level `shortLink` (boolean) and `tags` (array) are
// required with no server-side default. The pre-fix client omitted both and
// every live create failed HTTP 400: "shortLink should not be null or
// undefined / shortLink must be a boolean value / tags should not be null
// or undefined / tags must be an array". These tests pin the outgoing body.

test('REG: createPost body carries shortLink (boolean) and tags (array) defaults', async () => {
  const { client, calls } = clientWith(() => okJson({ group: 'g' }));
  await client.createPost({
    type: 'draft',
    date: '2026-12-24T15:00:00.000Z',
    integrationId: 'int-1',
    content: 'shape check',
  });
  const body = JSON.parse(calls[0].init.body);
  assert.equal(typeof body.shortLink, 'boolean', 'shortLink is present and a boolean');
  assert.equal(body.shortLink, false, 'shortLink defaults to false');
  assert.ok(Array.isArray(body.tags), 'tags is present and an array');
  assert.deepEqual(body.tags, [], 'tags defaults to an empty array');
});

test('REG: createPost passes caller-provided shortLink and tags through', async () => {
  const { client, calls } = clientWith(() => okJson({ group: 'g' }));
  const tags = [{ value: 'launch', label: 'launch' }];
  await client.createPost({
    type: 'draft',
    date: '2026-12-24T15:00:00.000Z',
    integrationId: 'int-1',
    content: 'shape check',
    shortLink: true,
    tags,
  });
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.shortLink, true);
  assert.deepEqual(body.tags, tags);
});

test('REG: createPost rejects a non-boolean shortLink or non-array tags before any network call', async () => {
  const { client, calls } = clientWith(() => okJson({}));
  await assert.rejects(
    () => client.createPost({
      type: 'draft',
      integrationId: 'int-1',
      content: 'x',
      shortLink: 'yes',
    }),
    /shortLink/,
  );
  await assert.rejects(
    () => client.createPost({
      type: 'draft',
      integrationId: 'int-1',
      content: 'x',
      tags: 'launch',
    }),
    /tags/,
  );
  assert.equal(calls.length, 0, 'no network call was made');
});

// ─── AC9: upload ────────────────────────────────────────────────────────────

test('AC9: uploadMedia posts multipart form data with the file in the file field', async () => {
  const record = { id: 'media-1', path: '/uploads/pic.png' };
  const { client, calls } = clientWith(() => okJson(record));
  const out = await client.uploadMedia({
    data: Buffer.from('PNG-BYTES'),
    filename: 'pic.png',
    contentType: 'image/png',
  });
  assert.deepEqual(out, record);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].url, `${BASE}/media/upload-server`);
  const body = calls[0].init.body;
  assert.ok(body instanceof FormData, 'body is FormData (multipart)');
  const file = body.get('file');
  assert.ok(file, 'file field present');
  assert.equal(file.name, 'pic.png');
  assert.equal(await file.text(), 'PNG-BYTES');
  assert.equal(calls[0].init.headers.auth, TOKEN);
});

// ─── AC10: delete ───────────────────────────────────────────────────────────

test('AC10: deletePost issues DELETE /posts/<group> with the group URL-escaped', async () => {
  const { client, calls } = clientWith(() => okJson({ deleted: true }));
  await client.deletePost('grp/with space');
  assert.equal(calls[0].init.method, 'DELETE');
  assert.equal(calls[0].url, `${BASE}/posts/grp%2Fwith%20space`);
});
