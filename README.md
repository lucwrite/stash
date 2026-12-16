# Stash

A personal knowledge base — Pocket-style saved links and reading, with Zotero-style citations, notes, and collections layered on top. Save a URL, tag it into collections, annotate it, and export citations in APA/MLA/Chicago/Harvard, BibTeX, or RIS.

Live at [stash-phi-roan.vercel.app](https://stash-phi-roan.vercel.app).

## MCP server

Stash also runs as a remote [MCP](https://modelcontextprotocol.io) server, so any MCP-compatible AI client (Claude Desktop, Claude Code, ChatGPT, etc.) can search, save, and organize your Stash directly. It's OAuth 2.1-gated — the OAuth dance exists to satisfy clients that require real OAuth for their one-click connector UI, but the credential behind it is one shared secret you control, not a per-user account system. See [ARCHITECTURE.md](./ARCHITECTURE.md) for the reasoning and the full request-handling path.

### Connecting a client

**Claude Desktop / Claude Code** (native OAuth support):

```bash
claude mcp add --transport http stash https://stash-phi-roan.vercel.app/api/mcp
```

This opens a browser to `/oauth/authorize`, where you enter your `STASH_MCP_TOKEN`. Approve once; the client stores the resulting token for future sessions.

**Other MCP clients**: point them at `https://stash-phi-roan.vercel.app/api/mcp`. Any client implementing the [MCP authorization spec](https://modelcontextprotocol.io/specification/draft/basic/authorization) will discover the OAuth endpoints automatically via `/.well-known/oauth-protected-resource` and `/.well-known/oauth-authorization-server`, then walk you through the same authorize step.

**Local development** — talks directly to your local database, no auth needed (stdio is inherently local-process-trust):

```bash
claude mcp add stash-local -s user -- npx tsx /path/to/stash/src/mcp/stdio.ts
```

### Auth setup (for running/deploying your own copy)

| Env var | Purpose |
|---|---|
| `DATABASE_URL` | Neon Postgres connection string |
| `STASH_MCP_TOKEN` | The shared secret checked by both `/oauth/authorize` and the MCP endpoint's bearer-token check. Generate with `openssl rand -base64 32`. |

### Tools

| Tool | Description |
|---|---|
| `list_items` | List saved items, filtered by category, tag, collection, notes presence, or read status. Paginated. |
| `search_items` | Substring search across title, description, author, site, URL, notes, and tags. Paginated. |
| `get_item` | Full details for one item, including tags and collection membership. |
| `save_item` | Save a URL — metadata is scraped automatically. Optionally set category, add tags (no limit), land in collections, add an initial note. |
| `update_item` | Update title, category, tags, notes, read status, and/or collection membership. |
| `delete_item` | Permanently delete an item. |
| `list_collections` | List your collections with item counts. |
| `list_tags` | List distinct tags in use, with item counts, optionally filtered by substring. No cap on distinct tags. |
| `find_related_items` | Heuristic related-items search (shared category/collection, matching domain, title-word overlap) — **not** semantic/AI similarity, Stash has no embeddings. Each result explains why it matched. |
| `export_citations` | Export a reference list (APA/MLA/Chicago/Harvard), BibTeX, RIS, or an AI-ready annotated-bibliography prompt, as inline text. Optionally scoped to one collection and/or one tag. |

Example call (via any MCP client):

```json
{ "name": "search_items", "arguments": { "query": "generative ai", "limit": 10 } }
```

```json
{ "name": "export_citations", "arguments": { "format": "bibtex", "collectionId": 3 } }
```

Every list/search tool is capped (`limit`, max 200) and paginated (`offset`, with `hasMore`/`nextOffset` in the response) so results never blow up a model's context window. Every tool is also rate-limited (60/min for reads, 20/min for writes) and every write goes through the same input validation as the web app itself — nothing here trusts client input more than the UI does.

## Local development

```bash
npm install
npm run dev          # web app, http://localhost:3000
npm run mcp:stdio     # local MCP server over stdio, for testing tools without HTTP/auth
npm test              # unit + integration tests (spins up a real server for the integration suite)
```

Schema changes are applied directly against the live database via `npx drizzle-kit push` (no `drizzle/` migrations directory is checked into this repo).

## Stack

Next.js (App Router) + TypeScript, Postgres via [Neon](https://neon.tech) + [Drizzle ORM](https://orm.drizzle.team), deployed on [Vercel](https://vercel.com). MCP server built on [`mcp-handler`](https://github.com/vercel/mcp-handler) and the official [`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk).
