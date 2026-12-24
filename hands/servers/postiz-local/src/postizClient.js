// src/postizClient.js — HTTP client for Jesse's SELF-HOSTED Postiz instance.
//
// US-FW-204. Talks ONLY to the instance at publisher.staynalive.com, through
// the same backend routes the instance's own web UI calls. The contracts
// below were read from the instance's own source (Dec 23, 2026) and the
// response shapes re-verified against that source plus captured live
// responses the same day, after the first live proof exposed shapes this
// client had merely assumed:
//
//   GET    /integrations/list        channels
//   GET    /integrations/customers   groups
//   GET    /posts/list               paginated list (page, limit, state,
//                                    integrations, customer) — MINIFIED keys
//                                    on the wire (expanded by this client);
//                                    the repository hides every non-published
//                                    post whose publishDate is in the past
//   GET    /posts/                   calendar list (?startDate&endDate) —
//                                    same minified items, but NO date/state
//                                    hiding: drafts of any date in range
//   GET    /posts/:id                one post, editor shape; the top-level
//                                    `group` field carries the group id;
//                                    404 once the post is deleted
//   GET    /posts/group/:group       a whole post group, editor shape
//   POST   /posts/                   create {type:'draft'|'schedule'|'now',
//                                    date, shortLink, tags, posts:[...]} —
//                                    returns [{postId, integration}]; there
//                                    is NO group id in the create response
//   DELETE /posts/:group             delete a post group — {id} on success,
//                                    HTTP 200 {error: true} when the group
//                                    matched nothing (surfaced as an error)
//   GET    /media/                   media list
//   POST   /media/upload-server      media upload (multipart, field "file")
//   DELETE /media/:id                media delete
//
// AUTH — the single seam. The instance's auth middleware accepts the session
// as a plain `auth` header (apps/backend/src/services/auth/auth.middleware.ts:
// `req.headers.auth || req.cookies.auth`). This tool authenticates with the
// LOCALLY-ISSUED bearer token from the instance's own local-auth patch,
// read from Spokbot's secret mechanism — the POSTIZ_LOCAL_TOKEN environment
// variable — and sent as that `auth` header. There is NO password login, NO
// session flow, and NO fallback in this client: a missing token fails before
// any network call, and a 401/403 fails closed naming the token as missing,
// expired, or revoked, after exactly one attempt.
//
// The token is never hardcoded, never written to disk, and never included
// in any error message this client produces.
'use strict';

const DEFAULT_BASE_URL = 'https://publisher.staynalive.com/api';
const POST_TYPES = ['draft', 'schedule', 'now'];

class PostizAuthError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PostizAuthError';
  }
}

class PostizApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'PostizApiError';
    this.status = status;
  }
}

// ─── Minified list shapes ───────────────────────────────────────────────────
// The instance minifies its post list/calendar responses to shrink payloads
// (libraries/helpers/src/utils/posts.list.minify.ts — the key maps below are
// copied from that file, the instance's single source of truth, and pinned
// by the REG2 fixtures in tests/postizClient.test.js). Callers of this
// client get the full key names back, expanded exactly the way the
// instance's own frontend expandPostsList/expandPosts expand them.
const POST_LIST_KEYS = { p: 'posts', t: 'total', pg: 'page', l: 'limit', hm: 'hasMore' };
const POST_ITEM_KEYS = {
  i: 'id',
  c: 'content',
  d: 'publishDate',
  u: 'releaseURL',
  ri: 'releaseId',
  s: 'state',
  g: 'group',
  tg: 'tags',
  n: 'integration',
  iv: 'intervalInDays',
  ad: 'actualDate',
  cm: 'creationMethod',
};
const INTEGRATION_KEYS = { i: 'id', pi: 'providerIdentifier', n: 'name', p: 'picture' };
const TAG_KEYS = { t: 'tag' };
const TAG_INNER_KEYS = {
  i: 'id',
  n: 'name',
  c: 'color',
  o: 'orgId',
  ca: 'createdAt',
  ua: 'updatedAt',
  da: 'deletedAt',
};

function expandKeys(obj, reversedMap) {
  if (!obj || typeof obj !== 'object') return obj;
  const out = {};
  for (const [key, value] of Object.entries(obj)) {
    out[reversedMap[key] || key] = value;
  }
  return out;
}

function expandPostItem(item) {
  const expanded = expandKeys(item, POST_ITEM_KEYS);
  if (expanded.integration) {
    expanded.integration = expandKeys(expanded.integration, INTEGRATION_KEYS);
  }
  if (Array.isArray(expanded.tags)) {
    expanded.tags = expanded.tags.map((wrapper) => {
      const w = expandKeys(wrapper, TAG_KEYS);
      if (w.tag) w.tag = expandKeys(w.tag, TAG_INNER_KEYS);
      return w;
    });
  }
  return expanded;
}

function expandPostsList(data) {
  if (!data || typeof data !== 'object') return data;
  const expanded = expandKeys(data, POST_LIST_KEYS);
  expanded.posts = (expanded.posts || []).map(expandPostItem);
  return expanded;
}

function expandPostsCalendar(data) {
  if (!data || typeof data !== 'object') return data;
  const expanded = expandKeys(data, { p: 'posts' });
  expanded.posts = (expanded.posts || []).map(expandPostItem);
  return expanded;
}

class PostizClient {
  /**
   * @param {object} [opts]
   * @param {string} [opts.baseUrl]   Instance API base. Default:
   *                                  POSTIZ_LOCAL_URL env, else the instance.
   * @param {string|function} [opts.token]  Bearer token, or a function
   *                                  returning it. Default: read
   *                                  POSTIZ_LOCAL_TOKEN from the environment
   *                                  at request time.
   * @param {function} [opts.fetchImpl]  fetch implementation (tests inject
   *                                  a scripted double; default global fetch).
   */
  constructor({ baseUrl, token, fetchImpl } = {}) {
    this.baseUrl = (baseUrl || process.env.POSTIZ_LOCAL_URL || DEFAULT_BASE_URL)
      .replace(/\/+$/, '');
    this._tokenOption = token;
    this._fetch = fetchImpl || globalThis.fetch;
  }

  _token() {
    let value;
    if (typeof this._tokenOption === 'function') value = this._tokenOption();
    else if (this._tokenOption !== undefined) value = this._tokenOption;
    else value = process.env.POSTIZ_LOCAL_TOKEN;
    const token = typeof value === 'string' ? value.trim() : '';
    if (!token) {
      throw new PostizAuthError(
        'POSTIZ_LOCAL_TOKEN is not set: the postiz-local tool reads its ' +
          "locally-issued instance token from Spokbot's secret store " +
          '(environment variable POSTIZ_LOCAL_TOKEN). Set it before invoking ' +
          'the tool; no request was made.',
      );
    }
    return token;
  }

  async request(method, pathname, { json, formData } = {}) {
    const token = this._token();
    const headers = { auth: token, Accept: 'application/json' };
    const init = { method, headers };
    if (json !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(json);
    }
    if (formData !== undefined) init.body = formData;

    let res;
    try {
      res = await this._fetch(this.baseUrl + pathname, init);
    } catch (err) {
      throw new PostizApiError(
        `Postiz instance request did not complete (${method} ${pathname}): ${err.message}`,
        0,
      );
    }
    const text = res && typeof res.text === 'function' ? await res.text() : '';
    if (res.status === 401 || res.status === 403) {
      throw new PostizAuthError(
        `Postiz instance rejected the locally-issued token (HTTP ${res.status}): ` +
          'the token is missing, expired, or revoked. Re-issue it on the ' +
          'instance and update POSTIZ_LOCAL_TOKEN in Spokbot\'s secret store. ' +
          'The request was attempted once; no fallback was attempted.',
      );
    }
    if (!res.ok) {
      const detail = text ? `: ${String(text).slice(0, 300)}` : '';
      throw new PostizApiError(
        `Postiz instance error HTTP ${res.status} on ${method} ${pathname}${detail}`,
        res.status,
      );
    }
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  /** AC4 — GET /integrations/list */
  async listChannels() {
    return this.request('GET', '/integrations/list');
  }

  /** AC5 — GET /integrations/customers */
  async listGroups() {
    return this.request('GET', '/integrations/customers');
  }

  /**
   * AC6 — GET /posts/list?page&limit&state[&integrations&customer].
   * Returns the page with minified keys expanded:
   * {posts: [{id, content, publishDate, state, group, tags, integration,
   * ...}], total, page, limit, hasMore}.
   *
   * INSTANCE BEHAVIOR (posts.repository.ts getPostsList): for every state
   * except 'published', only posts whose publishDate is now or later are
   * listed. A draft or scheduled post dated in the past does NOT appear
   * here — use getPost / getPostsByGroup / listPostsInRange to find it.
   */
  async listPosts({ page = 0, limit = 100, state = 'all', integrations, customer } = {}) {
    const q = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      state: String(state),
    });
    if (integrations !== undefined && integrations !== null && integrations !== '') {
      q.set('integrations', Array.isArray(integrations) ? integrations.join(',') : String(integrations));
    }
    if (customer !== undefined && customer !== null && customer !== '') {
      q.set('customer', String(customer));
    }
    return expandPostsList(await this.request('GET', `/posts/list?${q.toString()}`));
  }

  /**
   * GET /posts/?startDate&endDate[&customer] — the calendar list. Same
   * minified items as /posts/list (expanded here), but the repository
   * applies no state filter and no "publishDate >= now" rule: every
   * non-deleted root post dated inside the range appears, drafts included.
   * This is the reliable way to FIND posts (e.g. drafts created earlier)
   * whose dates have already passed.
   * Returns {posts: [...]}.
   */
  async listPostsInRange({ startDate, endDate, customer } = {}) {
    if (!startDate || !endDate) {
      throw new Error('listPostsInRange: startDate and endDate are required');
    }
    const q = new URLSearchParams({
      startDate: String(startDate),
      endDate: String(endDate),
    });
    if (customer !== undefined && customer !== null && customer !== '') {
      q.set('customer', String(customer));
    }
    return expandPostsCalendar(await this.request('GET', `/posts/?${q.toString()}`));
  }

  /**
   * GET /posts/:id — one post in the instance's editor shape:
   * {group, posts: [post rows], integration, settings, integrationPicture}.
   * The top-level `group` is the group id DELETE /posts/:group needs.
   * A deleted or unknown id answers 404 (PostizApiError with status 404).
   */
  async getPost(id) {
    if (!id) throw new Error('getPost: post id is required');
    return this.request('GET', `/posts/${encodeURIComponent(String(id))}`);
  }

  /** GET /posts/group/:group — a whole post group, editor shape. */
  async getPostsByGroup(group) {
    if (!group) throw new Error('getPostsByGroup: group id is required');
    return this.request('GET', `/posts/group/${encodeURIComponent(String(group))}`);
  }

  /**
   * AC7/AC8 — POST /posts/ with the composer's body shape.
   * type: 'draft' | 'schedule' | 'now'. `images` entries pass through in the
   * shape the instance's upload returns ({id, path, ...}).
   *
   * The instance validates this body strictly: top-level `shortLink`
   * (boolean) and `tags` (array) are REQUIRED with no server-side default —
   * omitting them fails the create with HTTP 400 ("shortLink should not be
   * null or undefined / tags must be an array"). Both default here
   * (false / []) and caller-provided values pass through.
   *
   * Returns the instance's create response: an ARRAY with one
   * {postId, integration} entry per submitted post (posts.service.ts
   * createPost). There is NO group id in this response — resolve it with
   * getPost(postId).group when a delete or group read is needed.
   */
  async createPost({
    type = 'draft',
    date,
    integrationId,
    content,
    images = [],
    settings = {},
    shortLink = false,
    tags = [],
  } = {}) {
    if (!POST_TYPES.includes(type)) {
      throw new Error(
        `createPost: type must be one of ${POST_TYPES.join('|')}, got ${JSON.stringify(type)}`,
      );
    }
    if (!integrationId) throw new Error('createPost: integrationId is required');
    if (content === undefined || content === null) {
      throw new Error('createPost: content is required');
    }
    if (typeof shortLink !== 'boolean') {
      throw new Error(
        `createPost: shortLink must be a boolean, got ${JSON.stringify(shortLink)}`,
      );
    }
    if (!Array.isArray(tags)) {
      throw new Error(
        `createPost: tags must be an array, got ${JSON.stringify(tags)}`,
      );
    }
    const body = {
      type,
      date: date || new Date().toISOString(),
      shortLink,
      tags,
      posts: [
        {
          integration: { id: integrationId },
          value: [{ content, image: images }],
          settings,
        },
      ],
    };
    return this.request('POST', '/posts/', { json: body });
  }

  /** AC9 — POST /media/upload-server, multipart, file in the `file` field. */
  async uploadMedia({ data, filename, contentType } = {}) {
    if (data === undefined || data === null) {
      throw new Error('uploadMedia: data (file bytes) is required');
    }
    const form = new FormData();
    const blob =
      data instanceof Blob
        ? data
        : new Blob([data], { type: contentType || 'application/octet-stream' });
    form.append('file', blob, filename || 'upload');
    return this.request('POST', '/media/upload-server', { formData: form });
  }

  /**
   * AC10 — DELETE /posts/:group (group id URL-escaped).
   * Success returns {id} — the deleted group's root post id. The instance
   * answers HTTP 200 with {error: true} when the group matched nothing
   * (posts.service.ts deletePost); that is surfaced here as a
   * PostizApiError, because returning it as success is how deletes were
   * once "confirmed" while the post stayed on the instance.
   */
  async deletePost(group) {
    if (!group) throw new Error('deletePost: group id is required');
    const res = await this.request('DELETE', `/posts/${encodeURIComponent(String(group))}`);
    if (res && typeof res === 'object' && res.error) {
      throw new PostizApiError(
        `Postiz instance deleted nothing for group ${String(group)}: ` +
          'the group matched no post (already deleted, or not a group id).',
        200,
      );
    }
    return res;
  }

  /**
   * Delete by POST id — the id createPost returns. Resolves the post's
   * group through getPost, then deletes the group. A post that no longer
   * exists fails at the getPost step with the instance's 404.
   */
  async deletePostById(postId) {
    if (!postId) throw new Error('deletePostById: post id is required');
    const editor = await this.getPost(postId);
    const group = editor && editor.group;
    if (!group) {
      throw new PostizApiError(
        `Postiz instance returned no group for post ${String(postId)}; cannot delete it.`,
        200,
      );
    }
    return this.deletePost(group);
  }
}

module.exports = { PostizClient, PostizAuthError, PostizApiError, DEFAULT_BASE_URL };
