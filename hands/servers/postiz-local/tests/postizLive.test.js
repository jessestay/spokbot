// US-FW-204 (TDD) — opt-in LIVE proof against Jesse's real Postiz instance.
//
// Acceptance criterion 13. This suite is SKIPPED unless POSTIZ_LOCAL_TOKEN
// is present in the environment — the locally-issued instance token lives
// in Spokbot's secret store, and a bare checkout (or any environment
// without the secret) has nothing to prove live with. When the token is
// present it runs the standing proof THROUGH THE TOOL's client, following
// the instance's real contract (read from the instance's own source and
// confirmed against captured live responses, Dec 23, 2026):
//
//   1. read the channel list (the Bluesky channel must be among them);
//   2. create a NON-PUBLIC draft on the Bluesky channel — the create
//      response is an array of {postId, integration} with NO group id;
//   3. read the draft back by id (GET /posts/:id): the editor shape
//      carries the group id, and the post row reads state DRAFT;
//   4. find the draft in the paginated draft list — the draft is created
//      with a FUTURE date because the instance's list repository hides
//      every non-published post whose publishDate has passed
//      (posts.repository.ts getPostsList), which is also how the
//      instance's own UI drafts behave;
//   5. delete it by group and confirm it is gone: the by-id read now
//      answers 404 and the draft list no longer contains it.
//
// Nothing public is ever posted: the only write is a draft, and it is
// deleted in the same run. Run explicitly, never as part of the default
// suite:
//   POSTIZ_LOCAL_TOKEN=… node --test hands/servers/postiz-local/tests/postizLive.test.js
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const {
  PostizClient,
  PostizApiError,
} = require(path.join(__dirname, '..', 'src', 'postizClient'));

const HAS_TOKEN = Boolean(process.env.POSTIZ_LOCAL_TOKEN);
const MARKER = 'postiz-local live verification draft — not public, deleted by the same test';

test('AC13: live round-trip — channels read, Bluesky draft create/read-back/delete', {
  skip: HAS_TOKEN ? false : 'POSTIZ_LOCAL_TOKEN not present — live proof is opt-in',
}, async () => {
  const client = new PostizClient({}); // token + base URL from the environment

  const channels = await client.listChannels();
  const list = Array.isArray(channels) ? channels : channels?.integrations || [];
  assert.ok(list.length > 0, 'channel list is not empty');
  const bluesky = list.find((c) => c.identifier === 'bluesky');
  assert.ok(bluesky, 'a Bluesky channel exists on the instance');

  // A future date keeps the draft visible in the instance's paginated
  // list (see the header note); +7 days is arbitrary and harmless for a
  // draft that is deleted minutes later.
  const future = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const created = await client.createPost({
    type: 'draft',
    date: future,
    integrationId: bluesky.id,
    content: MARKER,
  });
  assert.ok(Array.isArray(created) && created.length === 1, 'create returned one entry');
  const postId = created[0].postId;
  assert.ok(postId, 'create returned a postId');

  // Read back by id: the editor shape carries the group the delete needs.
  const editor = await client.getPost(postId);
  const group = editor?.group;
  assert.ok(group, 'read-back carries the group id');
  assert.equal(editor.posts[0].state, 'DRAFT', 'the created post is a draft');
  assert.equal(editor.posts[0].content, MARKER, 'the created content reads back');

  // Read back through the paginated draft list (expanded key names).
  const before = await client.listPosts({ state: 'draft', page: 0, limit: 100 });
  const listed = (before.posts || []).find((p) => p.id === postId);
  assert.ok(listed, 'draft is present in the draft list');
  assert.equal(listed.group, group, 'list and read-back agree on the group');

  const deleted = await client.deletePost(group);
  assert.ok(deleted && deleted.id, 'delete returned the deleted post id');

  // Confirmed gone: the by-id read is now the instance's 404…
  await assert.rejects(
    () => client.getPost(postId),
    (err) => {
      assert.ok(err instanceof PostizApiError, 'api error type');
      assert.equal(err.status, 404);
      return true;
    },
  );

  // …and the draft list no longer contains it.
  const after = await client.listPosts({ state: 'draft', page: 0, limit: 100 });
  assert.ok(
    !(after.posts || []).some((p) => p.id === postId),
    'draft is confirmed gone from the draft list',
  );
});
