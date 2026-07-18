# Architecture

Single-owner personal tool — one person's data, hardened enough to expose over the network to MCP clients, not a multi-tenant product. This doc exists so future-you can re-orient after months away, not to onboard contributors (there aren't any — see the note at the bottom).

## Data model

- `items` — the core table. A saved URL with scraped metadata (title, author, site, published date, description, image), a `category` (fixed enum: Academic Research / Blog Posts / Media / News / Misc), a freeform personal `notes` field, and a `read` boolean.
- `collections` — user-created folders. Free text name, nothing else.
- `item_collections` — many-to-many join between the two, composite primary key, cascade delete both ways.
- `mcp_rate_limits` — fixed-window counters (`bucketKey`, `windowStart`, `count`), shared by the MCP tool rate limiter and the `/oauth/authorize` login-attempt limiter.

There used to be a `tags` column (a capped flat array) alongside collections — removed entirely in favor of collections being the one organizing mechanism, since the two overlapped and tags' 10-distinct-tag cap fought with how the app actually got used.

No migrations directory is checked in. Schema changes go straight to the live database via `npx drizzle-kit push`, matching how this project has always been evolved — deliberate, not an oversight.

## Why two MCP transports share one tool-definition module

`src/mcp/tools.ts` exports `registerStashTools(server)` — every tool's Zod schema and handler, business logic only, no transport or auth code. Two thin entry points call it:

- `src/app/api/[transport]/route.ts` — Streamable HTTP, the one reachable over the network, wrapped in `withMcpAuth`.
- `src/mcp/stdio.ts` — stdio, local-dev-only, no auth wrapper (stdio is inherently local-process-trust — whoever can spawn the process already has full access to the machine it's running on, same as every other stdio MCP server).

Before this, the stdio path lived in a wholly separate `~/stash-mcp` npm package that talked to the deployed HTTP API instead of the database directly — and its tool definitions had already drifted from the HTTP route's (missing `notes` support on `update_item`, for one). One shared module means that class of bug can't happen again.

## OAuth: satisfying the client, not minting a new credential

Stash is single-tenant. There is no user table, no signup flow, no per-account data partitioning — deliberately. But MCP clients with one-click connector UIs (Claude Desktop chief among them) require a real OAuth 2.1 + PKCE authorization-code flow before they'll let you add a remote server; a bare bearer token pasted into a config file doesn't satisfy that UI.

The resolution (already proven on a sibling project, [Todoist Dashboard](../todoist-dashboard)'s own MCP server, and ported here): implement the real OAuth dance — dynamic client registration, an authorize page, PKCE-verified token exchange, RFC 8414/9728 metadata — but the "access token" it issues at the end is just `STASH_MCP_TOKEN`, the one static secret. The protocol is real; the credential behind it is not per-user, because there's only one user.

- `src/lib/oauthCode.ts` — signs/verifies short-lived authorization codes as **stateless, HMAC-signed tokens** (payload + signature, keyed by `STASH_MCP_TOKEN` itself), not server-side sessions. This is necessary, not a style choice: Vercel serverless functions share no in-memory state between invocations, so a "store the code somewhere and look it up later" approach can't reliably survive between the `/authorize` request and the `/token` request that follows it, since those two requests might not even hit the same underlying instance.
- `src/app/oauth/{register,authorize,token}/route.ts` — the three endpoints RFC 7591/the authorization-code grant require. `register` hands back a fresh `client_id` with no real backing client database (there's nothing to store per-client in a single-tenant app). `authorize` renders a password-style form; submitting the correct `STASH_MCP_TOKEN` signs a code and redirects back to the client. `token` verifies the code (signature, expiry, PKCE `code_verifier` against the stored `code_challenge`) and returns `STASH_MCP_TOKEN` itself as the `access_token`.
- `src/app/.well-known/oauth-{protected-resource,authorization-server}/route.ts` — RFC 9728/8414 metadata, built almost entirely from `mcp-handler`'s own exported helpers (`protectedResourceHandler`, `getPublicOrigin`).
- The MCP route's `verifyToken` checks the bearer token against `STASH_MCP_TOKEN` (timing-safe comparison) and, on success, returns a static `clientId: "stash-owner"` + a fixed scope list — there's no real multi-client differentiation to do.

Two constant-time comparison fixes were added beyond what the Todoist Dashboard precedent does: the `/oauth/authorize` password check and the MCP route's bearer-token check both now use `crypto.timingSafeEqual` (via `timingSafeEqualString` in `oauthCode.ts`) rather than a plain `!==`, closing a small timing-attack gap that existed in both places in the original.

## Rate limiting

Postgres-backed fixed-window counters (`src/mcp/rateLimit.ts`), not Redis — this app has exactly one datastore already, and single-owner call volumes don't need anything more sophisticated. `checkRateLimit(bucketKey, limit, windowMs)` does one atomic `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` per check (a single round trip; the `neon-http` driver this project uses doesn't support transactions at all, so this was designed to need only one statement rather than needing one).

Two independent limiters share the same table and helper:
- Each MCP tool checks its own bucket (`enforceRateLimit` at the top of the handler body in `src/mcp/tools.ts`) — 60/min for reads, 20/min for writes, keyed by `clientId:toolName`.
- `/oauth/authorize`'s POST handler checks a bucket keyed by IP — 5 attempts per 5 minutes — since that endpoint is the actual brute-force surface (a public, unauthenticated password form with no CAPTCHA).

If this ever needs to scale past what a Postgres round-trip per check comfortably handles, `mcp-handler`'s `redisUrl` config option is already there waiting — swapping in Upstash Redis (Vercel Marketplace) would be additive, not a rearchitecture.

## Observability

`onEvent` (wired into `createMcpHandler`'s config in the transport route) logs structured JSON per request/session/error — method, duration, status, session/request ids. Deliberately never logs tool call `parameters` or `result` (can contain saved-item notes and search queries — exactly the personal content the auth/rate-limiting effort exists to protect) or `error.stack` (just `.message`; Vercel's own function logs already capture the full stack if that's ever needed). No new logging service — Vercel captures stdout/stderr automatically.

## Not built (and why)

- **Real multi-tenant accounts.** Explicitly out of scope — see the OAuth section above. If Stash is ever opened up to other people with their own separate data, that's a different, much larger project (signup flow, per-user data partitioning, real per-user rate limits), not an incremental change to this codebase.
- **A dedicated `get_notes`/annotations tool.** Stash has one freeform `notes` field per item, not discrete highlights with position/context. `get_item` already returns it; a wrapper tool would be redundant. The `hasNotes` filter on `list_items`/`search_items` covers the actual useful shape of "find my annotated items."
- **Semantic/embeddings-based "related items."** `find_related_items` is an explicit, explainable heuristic (shared category, shared collection, matching domain, title-word overlap) — Stash has no vector search. Each result's `matchReasons` says why it matched, on purpose, so it never reads as a black box pretending to be smarter than it is.

## Contributing

There isn't a `CONTRIBUTING.md` because this isn't soliciting outside contributions — single owner, not published for others to install their own copy of. If that ever changes, that file (PR process, code style, issue triage) is a five-minute addition then; writing it now would just document a process that doesn't exist.
