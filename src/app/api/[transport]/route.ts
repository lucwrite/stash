import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { registerStashTools } from "@/mcp/tools";
import { timingSafeEqualString } from "@/lib/oauthCode";

// mcp-handler doesn't export its McpEvent type directly — only the shape
// of the `onEvent` config field's parameter — so it's extracted from that
// instead of duplicated by hand.
type McpEvent = NonNullable<Parameters<typeof createMcpHandler>[2]>["onEvent"] extends ((event: infer E) => void) | undefined
  ? E
  : never;

/**
 * Structured request logging — Vercel captures stdout/stderr as logs
 * automatically, so no logging library is needed. Deliberately never logs
 * `parameters`/`result` (tool call arguments and results can contain saved
 * items' notes and search queries — exactly the personal content this
 * whole OAuth/rate-limit effort exists to protect) or `error.stack` (just
 * `.message` — Vercel's own crash logs already have the full stack if
 * that's ever needed for debugging).
 */
function onEvent(event: McpEvent) {
  const base = { ts: new Date(event.timestamp).toISOString(), sessionId: event.sessionId, requestId: event.requestId };
  switch (event.type) {
    case "SESSION_STARTED":
    case "SESSION_ENDED":
      console.log(JSON.stringify({ ...base, type: event.type, transport: event.transport, userAgent: event.clientInfo?.userAgent, ip: event.clientInfo?.ip }));
      return;
    case "REQUEST_RECEIVED":
    case "REQUEST_COMPLETED":
      console.log(JSON.stringify({ ...base, type: event.type, method: event.method, durationMs: event.duration, status: event.status }));
      return;
    case "ERROR":
      console.error(JSON.stringify({ ...base, type: event.type, source: event.source, severity: event.severity, error: event.error instanceof Error ? event.error.message : String(event.error) }));
      return;
  }
}

// Personal, single-user MCP server exposing Stash's data as tools for an
// MCP-compatible client (Claude Desktop, Claude Code, a scheduled cloud
// routine, etc). Tool definitions live in src/mcp/tools.ts, shared with the
// local stdio entry point (src/mcp/stdio.ts) so both transports can never
// drift out of sync with each other.
//
// Bearer-token gated (see verifyToken below), matching the OAuth 2.1 layer
// under src/app/oauth/* and src/app/.well-known/* — the OAuth dance exists
// to satisfy clients (like Claude Desktop's connector UI) that require real
// OAuth, but the token it issues is this app's one static secret, not a
// per-user credential. See src/lib/oauthCode.ts for the fuller rationale.
function verifyToken(_req: Request, bearerToken?: string) {
  const expected = process.env.STASH_MCP_TOKEN;
  if (!expected || !bearerToken || !timingSafeEqualString(bearerToken, expected)) return undefined;
  return {
    token: bearerToken,
    clientId: "stash-owner",
    scopes: ["items:read", "items:write", "collections:read", "collections:write"],
  };
}

const handler = createMcpHandler(
  registerStashTools,
  { serverInfo: { name: "stash", version: "1.0.0" } },
  { basePath: "/api", disableSse: true, verboseLogs: false, onEvent }
);

const authHandler = withMcpAuth(handler, verifyToken, { required: true });

export { authHandler as GET, authHandler as POST };
