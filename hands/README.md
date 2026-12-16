# hands/ — MCP tool servers and grants

`servers/` holds the MCP tool servers (Slack, finance, desktop,
LinkedIn, …). Which agent roles may call which tools is governed by a
**grants file**: per-server command/args plus per-role tool grants.

## Where the live grants file lives

A deployed instance tree carries its own live `hands/grants.json`
(git-ignored — it names real commands and role grants for that
deployment). This framework checkout ships only `grants.example.json`
as the template. **US-FW-001 AC6 forbids a live grants file in the
source tree** — never copy one in; it would rot against the instance's
real file and leak deployment detail into the repo.

## How the test suites find grants

The MCP connectivity suites (`slack-agents/engine/tests/mcp/`) probe
the operator's real servers, so they resolve the real grants file
through `engine/tests/mcp/helpers/probe.js`, in this order:

1. `MACF_GRANTS_PATH` — explicit path to a grants file.
2. `SPOKBOT_INSTANCE_DIR` — `<dir>/hands/grants.json`.
3. Discovery: the sibling `macf` instance tree beside this checkout
   (`<framework>/../macf/hands/grants.json`).
4. This tree's own `hands/grants.json` (a deployed tree running its
   own suites).

Relative grants fields (`env_file`, role-token paths) resolve against
the directory that owns the resolved grants file, and the probe runs
each server from that tree's `hands/` directory — the same conditions
the production client (`engine/mcpClient.js`) runs under.

## Rules that keep this from regressing

- Server commands in grants are **absolute paths** under the owning
  instance tree (e.g. its `node_modules/.bin/`). Bare binary names on
  PATH break silently whenever global installs churn.
- If the suites report "no grants file found", set `MACF_GRANTS_PATH`
  — do not copy a grants file into this tree.
