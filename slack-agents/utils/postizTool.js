// postizTool.js — US-FW-047 (registry US-127): the bundled
// Postiz tool's platform delete, Facebook first.
//
// Postiz's own delete only unlists its record; the platform
// post survives. This tool deletes the post on the platform
// itself and proves it gone before it marks anything
// deleted:
//
//   look the post up via the Postiz public API (/public/v1)
//   -> issue the platform delete (Facebook: Graph API
//      DELETE /{page-id}_{post-id} with the Page token the
//      channel already holds)
//   -> VERIFY the platform post is actually gone (a platform
//      read reports it unavailable)
//   -> only then mark the Postiz record deleted via the
//      public API.
//
// Fail-closed throughout (Jesse's post-publication
// verification rule): the delete call's success response is
// never the proof. If the platform post still reads live,
// the tool throws and the Postiz record is left untouched.
// An unresolvable post ID deletes nothing anywhere.
//
// Configured per install (criterion 5): the Postiz base URL
// and API key arrive in config; no install-specific value
// lives in code. Jesse's install is his SELF-HOSTED instance
// (publisher.staynalive.com) — the base URL comes from the
// install's config, never from a constant here. Strategy is
// sidecars on Postiz's public API; no Postiz fork.
//
// All transports are injected (the unit suite makes no
// network calls); the defaults below are the live seams —
// a node-fetch Postiz transport and a Graph API platform
// transport in the house style of utils/vikunja.js.
'use strict';

const GRAPH_API_BASE = 'https://graph.facebook.com/v21.0';

// ---------------------------------------------------------------------------
// Default transports (live seams; tests inject their own)
// ---------------------------------------------------------------------------

const _fetch = (...args) => import('node-fetch').then((m) => m.default(...args));

// Postiz public-API transport: ({ method, url, headers })
//   -> { status, json }
async function defaultHttp({ method, url, headers }) {
  const res = await _fetch(url, { method, headers });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json };
}

// Facebook Graph transport. fetchPostState distinguishes a
// post that is verifiably unavailable (Graph reports the
// object does not exist) from a read that merely failed —
// a failed read is never treated as proof of deletion.
function defaultPlatform() {
  return {
    async graphDelete(objectId, token) {
      const res = await _fetch(`${GRAPH_API_BASE}/${objectId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || (json && json.error)) {
        const detail = json && json.error ? json.error.message : `HTTP ${res.status}`;
        throw new Error(`postizTool: Graph delete of ${objectId} failed: ${detail}`);
      }
      return json;
    },
    async fetchPostState(objectId, token) {
      const res = await _fetch(`${GRAPH_API_BASE}/${objectId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => null);
      if (json && json.id) return 'live';
      const err = json && json.error;
      // Graph "object does not exist" shapes: code 100 with
      // subcode 33, code 803, or a plain HTTP 404.
      if (
        res.status === 404 ||
        (err && (err.code === 803 || err.error_subcode === 33))
      ) {
        return 'gone';
      }
      const detail = err ? err.message : `HTTP ${res.status}`;
      throw new Error(`postizTool: could not read platform state of ${objectId}: ${detail}`);
    },
  };
}

// ---------------------------------------------------------------------------
// The tool
// ---------------------------------------------------------------------------

function createPostizTool({ baseUrl, apiKey, http, platform } = {}) {
  if (!baseUrl) {
    throw new Error("postizTool: `baseUrl` (the install's Postiz base URL) is required");
  }
  if (!apiKey) {
    throw new Error("postizTool: `apiKey` (the install's Postiz API key) is required");
  }
  const base = String(baseUrl).replace(/\/+$/, '');
  const postizHttp = http || defaultHttp;
  const platformClient = platform || defaultPlatform();

  async function postizRequest(method, postizPostId) {
    return postizHttp({
      method,
      url: `${base}/public/v1/posts/${encodeURIComponent(postizPostId)}`,
      headers: { authorization: apiKey },
    });
  }

  // Delete a published post on the platform itself, verify
  // it is gone, and only then mark the Postiz record
  // deleted. Throws (deleting nothing further) at the first
  // unverified step.
  async function deletePublishedPost(postizPostId) {
    if (!postizPostId) {
      throw new Error('postizTool: a Postiz post ID is required');
    }

    // 1. Look the post up; extract the channel integration
    //    and the platform release ID.
    const lookup = await postizRequest('GET', postizPostId);
    if (lookup.status === 404) {
      throw new Error(
        `postizTool: Postiz post "${postizPostId}" not found (lookup returned 404); nothing deleted`
      );
    }
    if (lookup.status !== 200 || !lookup.json) {
      throw new Error(
        `postizTool: Postiz lookup of "${postizPostId}" failed with status ${lookup.status}; nothing deleted`
      );
    }
    const post = lookup.json;
    if (post.platform !== 'facebook') {
      throw new Error(
        `postizTool: platform delete supports Facebook Page posts; post "${postizPostId}" is "${post.platform || 'unknown'}"; nothing deleted`
      );
    }
    if (!post.pageId || !post.platformPostId || !post.channelToken) {
      throw new Error(
        `postizTool: Postiz post "${postizPostId}" does not resolve to a published platform post (missing page ID, platform post ID, or channel token); nothing deleted`
      );
    }
    const objectId = `${post.pageId}_${post.platformPostId}`;

    // 2. Issue the platform delete with the Page token the
    //    channel already holds.
    await platformClient.graphDelete(objectId, post.channelToken);

    // 3. Verify the platform post is actually gone. The
    //    delete call's success response is not the proof.
    const state = await platformClient.fetchPostState(objectId, post.channelToken);
    if (state !== 'gone') {
      throw new Error(
        `postizTool: platform post ${objectId} still reads live after the delete call; the Postiz record was NOT marked deleted`
      );
    }

    // 4. Only after verification, mark the Postiz record
    //    deleted through the public API, so Postiz and the
    //    platform agree.
    const marked = await postizRequest('DELETE', postizPostId);
    if (marked.status < 200 || marked.status >= 300) {
      throw new Error(
        `postizTool: platform post ${objectId} is verified gone, but marking the Postiz record deleted failed with status ${marked.status}`
      );
    }

    return {
      postizPostId,
      platform: post.platform,
      platformObjectId: objectId,
      platformVerifiedGone: true,
      postizRecordDeleted: true,
    };
  }

  return { deletePublishedPost };
}

module.exports = { createPostizTool };
