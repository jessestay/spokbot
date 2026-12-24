// US-FW-204 (TDD) — opt-in LIVE proof against Jesse's real Postiz instance.
//
// Acceptance criterion 13. This suite is SKIPPED unless POSTIZ_LOCAL_TOKEN
// is present in the environment — the locally-issued instance token lives
// in Spokbot's secret store, and a bare checkout (or any environment
// without the secret) has nothing to prove live with. When the token is
// present it runs the standing proof THROUGH THE TOOL's client:
//
//   1. read the channel list (the Bluesky channel must be among them);
//   2. create a NON-PUBLIC draft on the Bluesky channel;
//   3. read the draft list back and find the draft present;
//   4. delete it and confirm it is gone from the read-back.
//
// Nothing public is ever posted: the only write is a draft, and it is
// deleted in the same run. Run explicitly, never as part of the default
// suite:
//   POSTIZ_LOCAL_TOKEN=… node --test hands/servers/postiz-local/tests/postizLive.test.js
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { PostizClient } = require(path.join(__dirname, '..', 'src', 'postizClient'));

const HAS_TOKEN = Boolean(process.env.POSTIZ_LOCAL_TOKEN);

function groupsOf(listing) {
  const items = Array.isArray(listing)
    ? listing
    : listing?.posts || listing?.data || [];
  return new Set(items.map((p) => p.group).filter(Boolean));
}

test('AC13: live round-trip — channels read, Bluesky draft create/read-back/delete', {
  skip: HAS_TOKEN ? false : 'POSTIZ_LOCAL_TOKEN not present — live proof is opt-in',
}, async () => {
  const client = new PostizClient({}); // token + base URL from the environment

  const channels = await client.listChannels();
  const list = Array.isArray(channels) ? channels : channels?.integrations || [];
  assert.ok(list.length > 0, 'channel list is not empty');
  const bluesky = list.find((c) => c.identifier === 'bluesky');
  assert.ok(bluesky, 'a Bluesky channel exists on the instance');

  const created = await client.createPost({
    type: 'draft',
    date: new Date().toISOString(),
    integrationId: bluesky.id,
    content: 'postiz-local live verification draft — not public, deleted by the same test',
  });
  const group = created?.group || (Array.isArray(created) ? created[0]?.group : undefined);
  assert.ok(group, 'create returned a group id');

  const before = await client.listPosts({ state: 'draft', page: 0, limit: 100 });
  assert.ok(groupsOf(before).has(group), 'draft is present on read-back');

  await client.deletePost(group);

  const after = await client.listPosts({ state: 'draft', page: 0, limit: 100 });
  assert.ok(!groupsOf(after).has(group), 'draft is confirmed gone after delete');
});
