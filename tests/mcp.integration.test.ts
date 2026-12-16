import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import { config as loadEnv } from "dotenv";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

// Next.js deliberately does not load .env.local when NODE_ENV=test (which
// Vitest sets automatically) — load it by hand here so DATABASE_URL etc.
// still reach the spawned `next dev` child below.
const { parsed: localEnv } = loadEnv({ path: path.resolve(__dirname, "..", ".env.local") });

// Drives the *real* HTTP server (spawned as a child process, exactly as
// Vercel would run it) through the actual OAuth 2.1 + PKCE dance and the
// real MCP Streamable HTTP transport — not just calling registerStashTools
// in-process, which would skip the transport/auth wiring this whole effort
// is about. Runs against the same database as `npm run dev` (no separate
// Neon test branch is provisioned for this repo yet) — every write this
// suite makes is cleaned up in the test itself (save → assert → delete),
// so it leaves no residue either way.

const PORT = 3411;
const BASE = `http://localhost:${PORT}`;
const REDIRECT_URI = "http://localhost:9999/callback";
const TEST_TOKEN = "integration-test-token-do-not-use-in-prod";

let server: ChildProcess;

function b64url(buf: Buffer) {
  return buf.toString("base64url");
}

async function waitForServer(url: string, timeoutMs: number) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {
      // not ready yet
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Server did not become ready within ${timeoutMs}ms`);
}

async function getAccessToken(): Promise<string> {
  const regRes = await fetch(`${BASE}/oauth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ redirect_uris: [REDIRECT_URI] }),
  });
  const reg = await regRes.json();

  const verifier = b64url(crypto.randomBytes(32));
  const challenge = b64url(crypto.createHash("sha256").update(verifier).digest());

  const authorizeUrl = new URL(`${BASE}/oauth/authorize`);
  authorizeUrl.searchParams.set("response_type", "code");
  authorizeUrl.searchParams.set("redirect_uri", REDIRECT_URI);
  authorizeUrl.searchParams.set("code_challenge", challenge);
  authorizeUrl.searchParams.set("code_challenge_method", "S256");
  authorizeUrl.searchParams.set("client_id", reg.client_id);

  const authRes = await fetch(authorizeUrl, {
    method: "POST",
    redirect: "manual",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      redirect_uri: REDIRECT_URI,
      code_challenge: challenge,
      client_id: reg.client_id,
      secret: TEST_TOKEN,
    }),
  });
  const location = authRes.headers.get("location");
  if (!location) throw new Error(`authorize did not redirect (status ${authRes.status})`);
  const code = new URL(location).searchParams.get("code")!;

  const tokenRes = await fetch(`${BASE}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: REDIRECT_URI,
      code_verifier: verifier,
    }),
  });
  const tokenData = await tokenRes.json();
  return tokenData.access_token;
}

beforeAll(async () => {
  server = spawn("npx", ["next", "dev", "-p", String(PORT)], {
    cwd: process.cwd(),
    env: { ...process.env, ...localEnv, STASH_MCP_TOKEN: TEST_TOKEN },
    stdio: "pipe",
  });
  await waitForServer(BASE, 30_000);
}, 40_000);

afterAll(() => {
  server?.kill();
});

describe("Stash MCP server (real HTTP + OAuth)", () => {
  it("rejects an MCP call with no bearer token", async () => {
    const res = await fetch(`${BASE}/api/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    expect(res.status).toBe(401);
  });

  it("completes the OAuth flow and lists all expected tools", async () => {
    const accessToken = await getAccessToken();
    const client = new Client({ name: "integration-test", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(new URL(`${BASE}/api/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    await client.connect(transport);

    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name).sort();
    expect(names).toEqual(
      [
        "delete_item",
        "export_citations",
        "find_related_items",
        "get_item",
        "list_collections",
        "list_items",
        "list_tags",
        "save_item",
        "search_items",
        "update_item",
      ].sort()
    );

    await client.close();
  });

  it("round-trips save_item -> get_item -> update_item -> delete_item", async () => {
    const accessToken = await getAccessToken();
    const client = new Client({ name: "integration-test", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(new URL(`${BASE}/api/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    await client.connect(transport);

    function parse(result: Awaited<ReturnType<typeof client.callTool>>) {
      const text = (result.content as Array<{ type: string; text?: string }>)[0]?.text;
      return text ? JSON.parse(text) : null;
    }

    const saved = parse(
      await client.callTool({
        name: "save_item",
        arguments: { url: "https://en.wikipedia.org/wiki/Model_Context_Protocol", notes: "integration test item" },
      })
    );
    expect(saved.id).toBeTypeOf("number");
    expect(saved.notes).toBe("integration test item");

    try {
      const got = parse(await client.callTool({ name: "get_item", arguments: { id: saved.id } }));
      expect(got.id).toBe(saved.id);

      const updated = parse(await client.callTool({ name: "update_item", arguments: { id: saved.id, read: true } }));
      expect(updated.read).toBe(true);
    } finally {
      const deleted = parse(await client.callTool({ name: "delete_item", arguments: { id: saved.id } }));
      expect(deleted.deleted).toBe(true);
    }

    await client.close();
  });
});
