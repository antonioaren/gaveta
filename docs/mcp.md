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

## `patch_edit`

Partial note edits without resending the full `<article>`. The tool applies an ordered list of `{ section_id?, old_string, new_string }` replacements on the note HTML. Each `old_string` must match **exactly once** in its scope (the section inner HTML when `section_id` or a `ref#section-id` anchor is set, otherwise the full file). `if_match` must be the current `sha256:` content hash from **`read`** or a note resource. On success the JSON envelope includes the new `hash`; on hash mismatch you get `E_CONFLICT`. Failed matches return `E_PATCH_NOT_FOUND` or `E_PATCH_AMBIGUOUS` without writing.

## CLI parity

Prefer MCP when the agent host supports it; otherwise shell the same commands documented in **`gaveta guide`**. See **[Agent skill](skill.md)**.