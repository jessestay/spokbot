// Postiz connector schema-compat patch (Dec 23, 2026)
// The Postiz cloud MCP relay validates this instance's tool answers against
// the cloud's current output schemas. Upstream added REQUIRED fields after
// this instance was built (Nov 30, 2026):
//   integrationList items: + reconnectSuggested (boolean, required)
//   postsListTool items:   + note (string|null, required),
//                          + integrationPicture (string|null, required)
//   postsListTool output:  + total, page, limit, hasMore (required)
// This instance's tools don't emit them, so every such call failed with
// "answered <tool> in a format this connection does not know".
// Patch: emit the fields with safe values (reconnectSuggested=false,
// note=null, integrationPicture from the integration, total/limit = full
// unpaginated count, page=0, hasMore=false) and declare them in the
// instance's own outputSchemas (Mastra strips non-schema fields).
// APPLIED Dec 23, 2026 to the running container (image
// postiz-app:queue-guardrail-20261130); originals backed up in-container as
// *.bak-20261223. REAPPLY after any image rebuild/recreate:
//   docker cp patch.js postiz:/tmp/patch.js && docker exec postiz node /tmp/patch.js
//   docker restart postiz
// A full upstream Postiz upgrade supersedes this shim (Jesse's call).
const fs = require('fs');

function patch(path, pairs) {
  if (!fs.existsSync(path)) { console.log('MISSING', path); return; }
  let s = fs.readFileSync(path, 'utf8');
  if (s.includes('connector-schema-compat-2026-12-23')) { console.log('ALREADY PATCHED', path); return; }
  fs.copyFileSync(path, path + '.bak-20261223');
  for (const [oldStr, newStr] of pairs) {
    const n = s.split(oldStr).length - 1;
    if (n !== 1) { console.log(`ASSERT FAIL (${n}x) in ${path}: ${JSON.stringify(oldStr.slice(0, 80))}`); process.exitCode = 1; return; }
    s = s.replace(oldStr, newStr);
  }
  s += '\n// connector-schema-compat-2026-12-23\n';
  fs.writeFileSync(path, s);
  console.log('PATCHED', path);
}

const DIRS = [
  '/app/apps/backend/dist/libraries/nestjs-libraries/src/chat/tools',
  '/app/apps/orchestrator/dist/libraries/nestjs-libraries/src/chat/tools',
];
for (const d of DIRS) {
  patch(`${d}/integration.list.tool.js`, [
    [`                    platform: zod_1.default.string(),
                })),`,
     `                    platform: zod_1.default.string(),
                    reconnectSuggested: zod_1.default.boolean(),
                })),`],
    [`                        platform: p.providerIdentifier,
                        display: p.profile,`,
     `                        platform: p.providerIdentifier,
                        reconnectSuggested: false,
                        display: p.profile,`],
  ]);
  patch(`${d}/posts.list.tool.js`, [
    [`                        error: zod_1.z
                            .string()
                            .nullable()
                            .describe('Curated failure message for errored posts, null otherwise'),`,
     `                        error: zod_1.z
                            .string()
                            .nullable()
                            .describe('Curated failure message for errored posts, null otherwise'),
                        note: zod_1.z
                            .string()
                            .nullable()
                            .describe('Something the user should know about a published post, null otherwise'),`],
    [`                        integrationName: zod_1.z.string(),
                    })),`,
     `                        integrationName: zod_1.z.string(),
                        integrationPicture: zod_1.z
                            .string()
                            .nullable()
                            .describe("The channel's profile picture URL, null when it has none"),
                    })),
                        total: zod_1.z.number(),
                        page: zod_1.z.number(),
                        limit: zod_1.z.number(),
                        hasMore: zod_1.z.boolean(),`],
    [`                            error: p.error ?? null,`,
     `                            error: p.error ?? null,
                            note: null,`],
    [`                            integrationName: p.integration?.name,
                        })),`,
     `                            integrationName: p.integration?.name,
                            integrationPicture: p.integration?.picture || null,
                        })),
                        total: (posts || []).length,
                        page: 0,
                        limit: (posts || []).length,
                        hasMore: false,`],
  ]);
}

// TS sources (durability inside the container tree)
const TS = '/app/libraries/nestjs-libraries/src/chat/tools';
patch(`${TS}/integration.list.tool.ts`, [
  [`            picture: z.string(),
            platform: z.string(),
          })`,
   `            picture: z.string(),
            platform: z.string(),
            reconnectSuggested: z.boolean(),
          })`],
  [`              platform: p.providerIdentifier,
              display: p.profile,`,
   `              platform: p.providerIdentifier,
              reconnectSuggested: false,
              display: p.profile,`],
]);
patch(`${TS}/posts.list.tool.ts`, [
  [`              error: z
                .string()
                .nullable()
                .describe(
                  'Curated failure message for errored posts, null otherwise'
                ),`,
   `              error: z
                .string()
                .nullable()
                .describe(
                  'Curated failure message for errored posts, null otherwise'
                ),
              note: z
                .string()
                .nullable()
                .describe(
                  'Something the user should know about a published post, null otherwise'
                ),`],
  [`              integrationName: z.string(),
            })
          ),
        }),`,
   `              integrationName: z.string(),
              integrationPicture: z
                .string()
                .nullable()
                .describe(
                  "The channel's profile picture URL, null when it has none"
                ),
            })
          ),
          total: z.number(),
          page: z.number(),
          limit: z.number(),
          hasMore: z.boolean(),
        }),`],
  [`              error: p.error ?? null,`,
   `              error: p.error ?? null,
              note: null,`],
  [`              integrationName: p.integration?.name,
            })),
          },`,
   `              integrationName: p.integration?.name,
              integrationPicture: p.integration?.picture || null,
            })),
            total: (posts || []).length,
            page: 0,
            limit: (posts || []).length,
            hasMore: false,
          },`],
]);
console.log('done, exitCode =', process.exitCode || 0);
