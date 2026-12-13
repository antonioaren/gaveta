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
| `tool` | MCP tool name (for example `read`, `todo_add`) |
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

## CLI parity

Prefer MCP when the agent host supports it; otherwise shell the same commands documented in **`gaveta guide`**. See **[Agent skill](skill.md)**.