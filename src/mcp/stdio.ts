#!/usr/bin/env node
import { config } from "dotenv";
import path from "node:path";

// dotenv's default `dotenv/config` import loads `.env`, not `.env.local` —
// Next.js's own convention, and where DATABASE_URL actually lives in this
// repo. Load it explicitly, before anything that reads process.env.
config({ path: path.join(import.meta.dirname, "..", "..", ".env.local") });

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerStashTools } from "@/mcp/tools";

// Local-dev-only entry point. Talks directly to Postgres via the same
// DATABASE_URL as `npm run dev` (loaded from .env.local above), not over
// HTTP to the deployed app — and deliberately has no OAuth/bearer
// token check, since stdio is inherently local-process-trust, the same way
// every other stdio MCP server works. The remote HTTP transport
// (src/app/api/[transport]/route.ts) is the one that needs auth, because
// that's the one reachable over the network. Registers the exact same
// tools as that route via the shared registerStashTools function, so the
// two transports can never drift out of sync with each other.
async function main() {
  const server = new McpServer({ name: "stash", version: "1.0.0" });
  registerStashTools(server);
  await server.connect(new StdioServerTransport());
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
