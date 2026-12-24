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
  const { client, calls } = clientWith(() => okJson({ id: 'post-1' }));
  await client.deletePost('grp/with space');
  assert.equal(calls[0].init.method, 'DELETE');
  assert.equal(calls[0].url, `${BASE}/posts/grp%2Fwith%20space`);
});

// ─── Regression (Dec 23, 2026, follow-up): response/list shapes ────────────
// Escape: the client was written against ASSUMED response shapes. The live
// proof (AC13) then showed the instance's real contract, read from the
// instance's own source (apps/backend + libraries/nestjs-libraries) and
// confirmed against captured live responses:
//
//  - POST /posts/ returns an ARRAY of {postId, integration} — there is NO
//    group id in the create response (posts.service.ts createPost pushes
//    {postId: posts[0].id, integration}). The group is learned from
//    GET /posts/:id, whose editor shape carries `group` at the top level.
//  - GET /posts/list returns MINIFIED keys (libraries/helpers
//    posts.list.minify.ts): envelope p/t/pg/l/hm; item i/c/d/u/ri/s/g/tg/n;
//    integration i/pi/n/p; tag wrapper {t:{i/n/c/o/ca/ua/da}}. The client
//    expands them back to full names, exactly as the instance's own
//    frontend expandPostsList does.
//  - The list repository hides every non-published post whose publishDate
//    is in the past (posts.repository.ts getPostsList: publishDate >= now
//    unless state=published) — so a draft created "now" never appears in
//    the list. GET /posts/:id and GET /posts/group/:group carry no such
//    filter, and the calendar route GET /posts/?startDate&endDate lists
//    drafts of any date inside the range.
//  - DELETE /posts/:group answers HTTP 200 with {error: true} when the
//    group matched nothing (posts.service.ts deletePost) — a silent
//    success the old client returned as-is, which is how deletes were
//    "confirmed" while the draft stayed on the instance.
//
// The fixtures below are modeled on responses captured live from the
// instance on Dec 23, 2026 (ids/content trimmed, shapes byte-faithful).

const LIST_PAGE_MINIFIED = {
  p: [
    {
      i: 'cmx4fcfyd000nob8brjb96qo2',
      c: 'a queued post',
      d: '2026-12-29T20:15:00.000Z',
      u: null,
      ri: null,
      s: 'QUEUE',
      iv: null,
      g: '61b2eae9-06bd-4dcc-93bd-59ed1396d834',
      cm: 'API',
      tg: [{ t: { i: 'tag-1', n: 'launch', c: '#ff0000', o: 'org-1', ca: '2026-01-01T00:00:00.000Z', ua: '2026-01-01T00:00:00.000Z', da: null } }],
      n: { i: 'int-ig', pi: 'instagram', n: 'Insta', p: 'https://img.example/p.webp' },
    },
  ],
  t: 1,
  pg: 0,
  l: 100,
  hm: false,
};

test('REG2: listPosts expands the minified list page to full key names', async () => {
  const { client } = clientWith(() => okJson(LIST_PAGE_MINIFIED));
  const out = await client.listPosts({ page: 0, limit: 100, state: 'all' });
  assert.equal(out.total, 1);
  assert.equal(out.page, 0);
  assert.equal(out.limit, 100);
  assert.equal(out.hasMore, false);
  assert.equal(out.posts.length, 1);
  const item = out.posts[0];
  assert.equal(item.id, 'cmx4fcfyd000nob8brjb96qo2');
  assert.equal(item.content, 'a queued post');
  assert.equal(item.publishDate, '2026-12-29T20:15:00.000Z');
  assert.equal(item.releaseURL, null);
  assert.equal(item.releaseId, null);
  assert.equal(item.state, 'QUEUE');
  assert.equal(item.intervalInDays, null);
  assert.equal(item.group, '61b2eae9-06bd-4dcc-93bd-59ed1396d834');
  assert.equal(item.creationMethod, 'API');
  assert.deepEqual(item.integration, {
    id: 'int-ig',
    providerIdentifier: 'instagram',
    name: 'Insta',
    picture: 'https://img.example/p.webp',
  });
  assert.deepEqual(item.tags, [
    {
      tag: {
        id: 'tag-1',
        name: 'launch',
        color: '#ff0000',
        orgId: 'org-1',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        deletedAt: null,
      },
    },
  ]);
});

test('REG2: listPostsInRange issues GET /posts/ with the date range and expands items', async () => {
  const draftItem = {
    i: 'draft-1',
    c: 'postiz-local live verification draft — not public, deleted by the same test',
    d: '2026-12-24T03:51:00.363Z',
    u: null,
    ri: null,
    s: 'DRAFT',
    iv: null,
    g: '8823c932-6163-44f1-889f-c4b2ee9cd3bb',
    cm: 'WEB',
    tg: [],
    n: { i: 'int-bsky', pi: 'bluesky', n: 'Bluesky', p: 'https://img.example/b.webp' },
  };
  const { client, calls } = clientWith(() => okJson({ p: [draftItem] }));
  const out = await client.listPostsInRange({
    startDate: '2026-12-23T00:00:00.000Z',
    endDate: '2026-12-24T12:00:00.000Z',
  });
  const url = new URL(calls[0].url);
  assert.equal(url.pathname, '/api/posts/');
  assert.equal(url.searchParams.get('startDate'), '2026-12-23T00:00:00.000Z');
  assert.equal(url.searchParams.get('endDate'), '2026-12-24T12:00:00.000Z');
  assert.equal(out.posts.length, 1);
  assert.equal(out.posts[0].id, 'draft-1');
  assert.equal(out.posts[0].state, 'DRAFT');
  assert.equal(out.posts[0].group, '8823c932-6163-44f1-889f-c4b2ee9cd3bb');
});

test('REG2: createPost returns the instance array of {postId, integration} — no group id', async () => {
  const created = [{ postId: 'cmy10xyrf0002ob754qrb1f5y', integration: 'int-bsky' }];
  const { client } = clientWith(() => okJson(created));
  const out = await client.createPost({
    type: 'draft',
    date: '2026-12-31T15:00:00.000Z',
    integrationId: 'int-bsky',
    content: 'shape check',
  });
  assert.deepEqual(out, created);
  assert.equal(out[0].group, undefined, 'the create response carries no group id');
});

// Editor shape as captured live from GET /posts/:id (fields trimmed).
const EDITOR_POST = {
  group: '8823c932-6163-44f1-889f-c4b2ee9cd3bb',
  posts: [
    {
      id: 'cmy10xyrf0002ob754qrb1f5y',
      state: 'DRAFT',
      publishDate: '2026-12-24T03:51:00.363Z',
      integrationId: 'int-bsky',
      content: 'postiz-local live verification draft — not public, deleted by the same test',
      group: '8823c932-6163-44f1-889f-c4b2ee9cd3bb',
      settings: '{"__type":"bluesky"}',
      image: [],
      tags: [],
      integration: {
        id: 'int-bsky',
        name: 'Bluesky',
        picture: 'https://img.example/b.webp',
        providerIdentifier: 'bluesky',
        profile: 'stay.bsky.social',
      },
    },
  ],
  integrationPicture: 'https://img.example/b.webp',
  integration: 'int-bsky',
  settings: { __type: 'bluesky' },
};

test('REG2: getPost issues GET /posts/<id> and returns the editor shape carrying the group', async () => {
  const { client, calls } = clientWith(() => okJson(EDITOR_POST));
  const out = await client.getPost('cmy10xyrf0002ob754qrb1f5y');
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].url, `${BASE}/posts/cmy10xyrf0002ob754qrb1f5y`);
  assert.equal(out.group, '8823c932-6163-44f1-889f-c4b2ee9cd3bb');
  assert.equal(out.posts[0].state, 'DRAFT');
});

test('REG2: getPost on a deleted or unknown post surfaces the instance 404', async () => {
  const { client } = clientWith(() => ({ status: 404, body: 'Post not found' }));
  await assert.rejects(
    () => client.getPost('gone'),
    (err) => {
      assert.ok(err instanceof PostizApiError, 'api error type');
      assert.equal(err.status, 404);
      return true;
    },
  );
});

test('REG2: getPostsByGroup issues GET /posts/group/<group>', async () => {
  const payload = { ...EDITOR_POST, siblings: [] };
  const { client, calls } = clientWith(() => okJson(payload));
  const out = await client.getPostsByGroup('8823c932-6163-44f1-889f-c4b2ee9cd3bb');
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].url, `${BASE}/posts/group/8823c932-6163-44f1-889f-c4b2ee9cd3bb`);
  assert.equal(out.group, EDITOR_POST.group);
});

test('REG2: deletePost throws when the instance answers {error: true} (nothing was deleted)', async () => {
  const { client, calls } = clientWith(() => okJson({ error: true }));
  await assert.rejects(
    () => client.deletePost('no-such-group'),
    (err) => {
      assert.ok(err instanceof PostizApiError, 'api error type');
      assert.match(err.message, /no post|nothing/i);
      return true;
    },
  );
  assert.equal(calls.length, 1, 'exactly one delete attempt');
});

test('REG2: deletePostById resolves the group through getPost, then deletes by group', async () => {
  const { client, calls } = clientWith((call) => {
    if (call.init.method === 'GET') return okJson(EDITOR_POST);
    return okJson({ id: 'cmy10xyrf0002ob754qrb1f5y' });
  });
  const out = await client.deletePostById('cmy10xyrf0002ob754qrb1f5y');
  assert.deepEqual(out, { id: 'cmy10xyrf0002ob754qrb1f5y' });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, `${BASE}/posts/cmy10xyrf0002ob754qrb1f5y`);
  assert.equal(calls[1].init.method, 'DELETE');
  assert.equal(calls[1].url, `${BASE}/posts/8823c932-6163-44f1-889f-c4b2ee9cd3bb`);
});
