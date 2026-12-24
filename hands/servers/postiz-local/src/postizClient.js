// src/postizClient.js — HTTP client for Jesse's SELF-HOSTED Postiz instance.
//
// US-FW-204. Talks ONLY to the instance at publisher.staynalive.com, through
// the same backend routes the instance's own web UI calls (mapped from the
// instance's own source, Dec 23, 2026):
//
//   GET    /integrations/list        channels
//   GET    /integrations/customers   groups
//   GET    /posts/list               posts (page, limit, state, integrations, customer)
//   POST   /posts/                   create {type:'draft'|'schedule'|'now', date, shortLink, tags, posts:[...]}
//   DELETE /posts/:group             delete post (by group id)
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

  /** AC6 — GET /posts/list?page&limit&state[&integrations&customer] */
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
    return this.request('GET', `/posts/list?${q.toString()}`);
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

  /** AC10 — DELETE /posts/:group (group id URL-escaped). */
  async deletePost(group) {
    if (!group) throw new Error('deletePost: group id is required');
    return this.request('DELETE', `/posts/${encodeURIComponent(String(group))}`);
  }
}

module.exports = { PostizClient, PostizAuthError, PostizApiError, DEFAULT_BASE_URL };
