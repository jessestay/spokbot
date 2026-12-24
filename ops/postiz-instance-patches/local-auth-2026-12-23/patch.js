// Postiz local-auth patch (Dec 23, 2026) — Jesse-approved, his instance only.
//
// Adds an ADDITIVE local authentication path to Jesse's self-hosted Postiz
// (publisher.staynalive.com) so his own tooling (the Spokbot crew's Postiz
// tool) can authenticate directly to the instance with a self-issued bearer
// token — no Postiz cloud MCP relay, no Postiz Public API key, no session
// cookie.
//
// How it works:
// - A token is any string starting with "plt_". Only plt_-prefixed values
//   enter the new path; every other credential flows through the ORIGINAL
//   code untouched (byte-for-byte behavior for existing logins, the org
//   API key, and OAuth tokens).
// - Verification: SHA-256 of the presented token is compared, constant-time
//   (crypto.timingSafeEqual), against the hash stored in
//   /config/local-auth.json (persistent volume; the plaintext token is
//   never stored server-side). The record also names the userId/orgId the
//   token acts for (this instance has exactly one user and one org).
// - AuthMiddleware (REST API): a valid local token is exchanged for the
//   instance's standard session JWT for that user (AuthService.signJWT),
//   after which the ORIGINAL middleware flow runs unchanged — the user is
//   re-resolved from the database, activation is checked, org selection is
//   the instance's own.
// - start.mcp (MCP endpoint): resolveAuth accepts a valid local token and
//   resolves Jesse's organization, alongside the existing pos_ OAuth and
//   org-API-key resolutions.
//
// Revoke/rotate: replace or delete /config/local-auth.json (see README).
//
// APPLIED Dec 23, 2026 to the running container (image
// postiz-app:queue-guardrail-20261130); originals backed up in-container as
// *.bak-20261223. Survives `docker restart`; dies on image rebuild —
// reapply with:
//   docker cp patch.js postiz:/tmp/patch.js && docker exec postiz node /tmp/patch.js
//   docker restart postiz
const fs = require('fs');

const MARKER = 'local-auth-2026-12-23';

const JS_HELPER = `
// ${MARKER}: additive self-issued local auth — verifies a plt_ token
// against the SHA-256 hash in /config/local-auth.json (constant-time).
// Returns the parsed record {userId, orgId, tokenHash} or null.
function verifyLocalAuthToken(token) {
    try {
        const rec = JSON.parse(require('fs').readFileSync('/config/local-auth.json', 'utf8'));
        if (!rec || typeof rec.tokenHash !== 'string' || typeof rec.userId !== 'string' || typeof rec.orgId !== 'string') {
            return null;
        }
        const presented = require('crypto').createHash('sha256').update(token, 'utf8').digest();
        const stored = Buffer.from(rec.tokenHash, 'hex');
        if (stored.length !== presented.length || !require('crypto').timingSafeEqual(presented, stored)) {
            return null;
        }
        return rec;
    }
    catch (e) {
        return null;
    }
}
`;

function patch(path, pairs, append) {
  if (!fs.existsSync(path)) { console.log('MISSING', path); process.exitCode = 1; return; }
  let s = fs.readFileSync(path, 'utf8');
  if (s.includes(MARKER)) { console.log('ALREADY PATCHED', path); return; }
  for (const [oldStr] of pairs) {
    const n = s.split(oldStr).length - 1;
    if (n !== 1) { console.log(`ASSERT FAIL (${n}x) in ${path}: ${JSON.stringify(oldStr.slice(0, 90))}`); process.exitCode = 1; return; }
  }
  fs.copyFileSync(path, path + '.bak-20261223');
  for (const [oldStr, newStr] of pairs) s = s.replace(oldStr, newStr);
  if (append) s += append;
  fs.writeFileSync(path, s);
  console.log('PATCHED', path);
}

// ---------------------------------------------------------------------------
// 1. Compiled AuthMiddleware (REST API auth) — backend dist
// ---------------------------------------------------------------------------
patch('/app/apps/backend/dist/apps/backend/src/services/auth/auth.middleware.js', [
  [
    '        const auth = req.headers.auth || req.cookies.auth;',
    '        let auth = req.headers.auth || req.cookies.auth;',
  ],
  [
    `        }
        try {
            const payload = auth_service_1.AuthService.verifyJWT(auth);`,
    `        }
        // ${MARKER}: a plt_ local token is exchanged for the standard
        // session JWT; all other credentials keep the original flow.
        if (typeof auth === 'string' && auth.startsWith('plt_')) {
            const localRec = verifyLocalAuthToken(auth);
            if (!localRec) {
                throw new exception_filter_1.HttpForbiddenException();
            }
            auth = auth_service_1.AuthService.signJWT({ id: localRec.userId });
        }
        try {
            const payload = auth_service_1.AuthService.verifyJWT(auth);`,
  ],
], JS_HELPER);

// ---------------------------------------------------------------------------
// 2. Compiled start.mcp (MCP endpoint auth resolution) — backend dist
// ---------------------------------------------------------------------------
patch('/app/apps/backend/dist/libraries/nestjs-libraries/src/chat/start.mcp.js', [
  [
    `    const resolveAuth = async (token) => {
        if (token.startsWith('pos_')) {`,
    `    const resolveAuth = async (token) => {
        // ${MARKER}: additive self-issued local token resolution.
        if (token.startsWith('plt_')) {
            const localRec = verifyLocalAuthToken(token);
            if (!localRec)
                return null;
            return organizationService.getOrgById(localRec.orgId);
        }
        if (token.startsWith('pos_')) {`,
  ],
], JS_HELPER);

// ---------------------------------------------------------------------------
// 3. TS source: AuthMiddleware
// ---------------------------------------------------------------------------
patch('/app/apps/backend/src/services/auth/auth.middleware.ts', [
  [
    `import { AuthService } from '@gitroom/helpers/auth/auth.service';`,
    `import { AuthService } from '@gitroom/helpers/auth/auth.service';
import { verifyLocalAuthToken } from '@gitroom/helpers/auth/local-auth';`,
  ],
  [
    `    const auth = req.headers.auth || req.cookies.auth;`,
    `    let auth = req.headers.auth || req.cookies.auth;`,
  ],
  [
    `    if (!auth) {
      throw new HttpForbiddenException();
    }
    try {`,
    `    if (!auth) {
      throw new HttpForbiddenException();
    }
    // ${MARKER}: a plt_ local token is exchanged for the standard
    // session JWT; all other credentials keep the original flow.
    if (typeof auth === 'string' && auth.startsWith('plt_')) {
      const localRec = verifyLocalAuthToken(auth);
      if (!localRec) {
        throw new HttpForbiddenException();
      }
      auth = AuthService.signJWT({ id: localRec.userId });
    }
    try {`,
  ],
]);

// ---------------------------------------------------------------------------
// 4. TS source: start.mcp
// ---------------------------------------------------------------------------
patch('/app/libraries/nestjs-libraries/src/chat/start.mcp.ts', [
  [
    `import { runWithContext } from './async.storage';`,
    `import { runWithContext } from './async.storage';
import { verifyLocalAuthToken } from '@gitroom/helpers/auth/local-auth';`,
  ],
  [
    `  const resolveAuth = async (token: string) => {
    if (token.startsWith('pos_')) {`,
    `  const resolveAuth = async (token: string) => {
    // ${MARKER}: additive self-issued local token resolution.
    if (token.startsWith('plt_')) {
      const rec = verifyLocalAuthToken(token);
      if (!rec) return null;
      return organizationService.getOrgById(rec.orgId);
    }
    if (token.startsWith('pos_')) {`,
  ],
]);

// ---------------------------------------------------------------------------
// 5. New TS helper source (record for source rebuilds; the compiled patch
//    above inlines the same logic because the dist trees are prebuilt)
// ---------------------------------------------------------------------------
const HELPER_TS = `import { createHash, timingSafeEqual } from 'crypto';
import { readFileSync } from 'fs';

export interface LocalAuthRecord {
  userId: string;
  orgId: string;
  tokenHash: string;
}

const LOCAL_AUTH_FILE = '/config/local-auth.json';

// ${MARKER}: additive self-issued local auth for Jesse's own tooling
// (the Spokbot crew's Postiz tool) on his self-hosted instance.
// The plaintext token is never stored server-side; only its SHA-256 hash
// lives in /config/local-auth.json (persistent volume, mode 600).
// Verification is constant-time. Revoke/rotate by replacing or deleting
// that file and restarting the container.
export function verifyLocalAuthToken(
  token: string
): LocalAuthRecord | null {
  try {
    const rec = JSON.parse(
      readFileSync(LOCAL_AUTH_FILE, 'utf8')
    ) as LocalAuthRecord;
    if (!rec?.tokenHash || !rec?.userId || !rec?.orgId) {
      return null;
    }
    const presented = createHash('sha256').update(token, 'utf8').digest();
    const stored = Buffer.from(rec.tokenHash, 'hex');
    if (
      stored.length !== presented.length ||
      !timingSafeEqual(presented, stored)
    ) {
      return null;
    }
    return rec;
  } catch {
    return null;
  }
}
`;
const helperPath = '/app/libraries/helpers/src/auth/local-auth.ts';
if (fs.existsSync(helperPath)) {
  console.log('ALREADY EXISTS', helperPath);
} else {
  fs.writeFileSync(helperPath, HELPER_TS);
  console.log('WROTE', helperPath);
}
