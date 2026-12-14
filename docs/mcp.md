# MCP (Model Context Protocol)

**`gaveta mcp`** runs an MCP server on **stdio**. Each CLI command (except **`mcp`** itself and long-running **`serve`**) is exposed as a tool. Tool results use the same versioned JSON envelope as **`gaveta … --json`**.

## Register with Claude Code

When **`gaveta`** is on your **`PATH`**:

```bash
claude mcp add gaveta -- gaveta mcp
```

Pass **`vault`** in tool arguments or set **`GAVETA_VAULT`**. Use **`lang`** (`en` / `es`) like **`--lang`**.

## Streams

- **stdout** — MCP protocol only  
- **stderr** — logs and diagnostics  

## Agent session log

Each `gaveta mcp` stdio process writes one JSON line per MCP **tool** call to **`<vault>/.gaveta/agent-log.jsonl`**. Lines identify which tools ran and which note references they used; they never include note HTML, bodies, search query text, or serve tokens.

| Field | Meaning |
| --- | --- |
| `ts` | ISO-8601 timestamp |
| `sessionId` | UUID for this MCP server process |
| `clientName` / `clientVersion` | MCP client `clientInfo` after `initialize` (when reported) |
| `tool` | MCP tool name (for example `read`, `todo_add`, `patch_edit`) |
| `refs` | Note-related refs derived from tool arguments (titles, ids, paths) |
| `op` | `read` or `write` |
| `ok` | Whether the tool exited successfully |

Configure in **`.gaveta/config.json`**:

```json
{
  "agentLog": {
    "enabled": true,
    "maxBytes": 5242880
  }
}
```

- **`agentLog.enabled`** defaults to `true` when omitted. Set `false` to disable the log.
- **`agentLog.maxBytes`** defaults to 5 MiB. When the active file exceeds this size after an append, it is renamed to **`agent-log.1.jsonl`** and a new active file is started.

Logging failures do not affect MCP tool results.

## Live app bridge (`gaveta serve`)

When **`gaveta serve`** is running and the MCP process has **`GAVETA_SERVE_URL`** and **`GAVETA_SERVE_TOKEN`** set, the MCP server notifies the local API about agent activity. The web app (and any authenticated WebSocket client) can show which agent is connected and which tools it runs.

| Variable | Meaning |
| --- | --- |
| `GAVETA_SERVE_URL` | Base URL of the running server (must be **`http://127.0.0.1:…`**, **`http://localhost:…`**, or **`http://[::1]:…`** only) |
| `GAVETA_SERVE_TOKEN` | Same value as the serve session token (`x-gaveta-token` / `?token=` from the printed URL) |

While MCP is connected, the bridge sends:

- **`POST /api/agent/session`** on connect and periodically as a heartbeat (`sessionId`, optional `clientName` from MCP `clientInfo`)
- **`DELETE /api/agent/session`** when the MCP process shuts down
- **`POST /api/agent/tool`** after each MCP tool call with `{ sessionId, tool, op, refs, ok }` (same metadata as the agent log — no note bodies)

The serve process broadcasts WebSocket events **`agent:connected`**, **`agent:tool`**, and **`agent:disconnected`**. Sessions expire when heartbeats stop (default 60s). When the MCP process exits (client closes stdio, stdin ends, transport closes, or SIGINT/SIGTERM), the bridge sends **`DELETE /api/agent/session`** once so the app gets **`agent:disconnected`** immediately instead of waiting for TTL. Bridge or network failures are ignored; MCP tools behave the same with or without serve.

Example MCP host env (Claude Desktop, Cursor, etc.):

```json
{
  "GAVETA_SERVE_URL": "http://127.0.0.1:3847",
  "GAVETA_SERVE_TOKEN": "<token from gaveta serve>"
}
```

## Resources

Notes are also exposed as MCP **resources** (not only CLI-mirror tools).

| URI template | Content |
| --- | --- |
| `gaveta://note/{noteId}` | JSON metadata for the note: `id`, `title`, `type`, `tags`, `hash`, and vault-relative `path`. The `hash` matches **`gaveta read <id> --json`**. |
| `gaveta://note/{noteId}/outline` | Same metadata plus an `outline` object (sections, tasks, links), as in **`gaveta read <id> --as outline --json`**. |

`{noteId}` is the note’s Crockford **ULID** (`gaveta:id` meta). Only ids are accepted in resource URIs (not paths or titles), so reads stay inside the resolved vault (`GAVETA_VAULT` or vault discovery from the server cwd).

Successful reads and failures both return **JSON text** (`application/json`) using the usual CLI envelope (`ok`, `schemaVersion`, `command` = `mcp.resource`, `data` or `error`).

**Listing:** `resources/list` pages through indexed notes (500 per page). Pass `cursor` from the previous response to fetch the next page until `nextCursor` is omitted. Resource templates are advertised via `resources/templates/list`.

URI builders used by the server live in `packages/cli/src/mcp/resources.ts` (`buildGavetaNoteUri`, `parseGavetaNoteUri`) for reuse in later MCP work.

## `patch_edit`

Partial note edits without resending the full `<article>`. The tool applies an ordered list of `{ section_id?, old_string, new_string }` replacements on the note HTML. Each `old_string` must match **exactly once** in its scope (the section inner HTML when `section_id` or a `ref#section-id` anchor is set, otherwise the full file). `if_match` must be the current `sha256:` content hash from **`read`** or a note resource. On success the JSON envelope includes the new `hash`; on hash mismatch you get `E_CONFLICT`. Failed matches return `E_PATCH_NOT_FOUND` or `E_PATCH_AMBIGUOUS` without writing. Agent session log entries use **`op`: `write`**.

## Tool results and `resource_link`

Successful **`read`**, **`search`**, **`backlinks`**, **`links`**, and **`patch_edit`** tool responses keep the usual **JSON text** block first (same bytes as `gaveta … --json`). The MCP server then appends one **`resource_link`** content block per distinct note ULID returned in that JSON:

| Tool | Note ids taken from |
| --- | --- |
| `read` | `data.id` |
| `patch_edit` | `data.id` |
| `search` | each `data.hits[].id` |
| `backlinks` | each `data.backlinks[].sourceId` |
| `links` | each `data.links[].target.id` |

Each link uses URI `gaveta://note/{id}`, `name` set to the note title when the JSON includes it (otherwise the indexed title), and `mimeType` `application/json`. Ids are deduplicated in response order. Only ids present in the vault index for the same resolved vault as the tool call are emitted (unknown or ghost ids are skipped). At most **64** `resource_link` blocks are added per response (`MCP_TOOL_RESOURCE_LINK_CAP` in `packages/cli/src/mcp/enrich-response.ts`). Other tools and failed calls return only the JSON text block. Enrichment runs in the MCP layer only; the CLI `--json` envelope is unchanged.

## CLI parity

Prefer MCP when the agent host supports it; otherwise shell the same commands documented in **`gaveta guide`**. See **[Agent skill](skill.md)**.