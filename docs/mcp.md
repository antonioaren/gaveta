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

## Tool results and `resource_link`

Successful **`read`**, **`search`**, **`backlinks`**, and **`links`** tool responses keep the usual **JSON text** block first (same bytes as `gaveta … --json`). The MCP server then appends one **`resource_link`** content block per distinct note ULID returned in that JSON:

| Tool | Note ids taken from |
| --- | --- |
| `read` | `data.id` |
| `search` | each `data.hits[].id` |
| `backlinks` | each `data.backlinks[].sourceId` |
| `links` | each `data.links[].target.id` |

Each link uses URI `gaveta://note/{id}`, `name` set to the note title when the JSON includes it (otherwise the indexed title), and `mimeType` `application/json`. Ids are deduplicated in response order. Only ids present in the vault index for the same resolved vault as the tool call are emitted (unknown or ghost ids are skipped). At most **64** `resource_link` blocks are added per response (`MCP_TOOL_RESOURCE_LINK_CAP` in `packages/cli/src/mcp/enrich-response.ts`). Other tools and failed calls return only the JSON text block. Enrichment runs in the MCP layer only; the CLI `--json` envelope is unchanged.

## CLI parity

Prefer MCP when the agent host supports it; otherwise shell the same commands documented in **`gaveta guide`**. See **[Agent skill](skill.md)**.