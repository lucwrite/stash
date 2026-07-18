import { NextRequest } from "next/server";
import { signAuthCode, timingSafeEqualString } from "@/lib/oauthCode";
import { checkRateLimit } from "@/mcp/rateLimit";

const AUTHORIZE_WINDOW_MS = 5 * 60_000;
const AUTHORIZE_LIMIT = 5;

function esc(s: unknown): string {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function renderForm({
  redirect_uri,
  state,
  code_challenge,
  client_id,
  error,
}: {
  redirect_uri?: unknown;
  state?: unknown;
  code_challenge?: unknown;
  client_id?: unknown;
  error?: string;
}) {
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Authorize Stash</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,sans-serif;max-width:420px;margin:80px auto;padding:0 24px;color:#1a1a1a}
  h1{font-size:19px;margin:0 0 8px}
  p{color:#666;font-size:14px;line-height:1.5}
  input{width:100%;padding:11px;font-size:15px;margin:14px 0;box-sizing:border-box;border:1px solid #ccc;border-radius:8px}
  button{width:100%;padding:11px;font-size:15px;background:#1a1a1a;color:#fff;border:none;border-radius:8px;cursor:pointer}
  .err{color:#c0392b;font-size:13px;margin:0}
</style></head>
<body>
  <h1>Authorize access to your Stash</h1>
  <p>An app is requesting access to your saved items, collections, and notes. Enter your access token to approve.</p>
  ${error ? `<p class="err">${esc(error)}</p>` : ""}
  <form method="POST">
    <input type="hidden" name="redirect_uri" value="${esc(redirect_uri)}">
    <input type="hidden" name="state" value="${esc(state)}">
    <input type="hidden" name="code_challenge" value="${esc(code_challenge)}">
    <input type="hidden" name="client_id" value="${esc(client_id)}">
    <input type="password" name="secret" placeholder="Access token" autofocus required>
    <button type="submit">Authorize</button>
  </form>
</body></html>`;
}

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const p = Object.fromEntries(url.searchParams);
  if (p.response_type !== "code") {
    return new Response("Unsupported response_type", { status: 400 });
  }
  if (p.code_challenge_method && p.code_challenge_method !== "S256") {
    return new Response("Unsupported code_challenge_method", { status: 400 });
  }
  if (!p.redirect_uri || !p.code_challenge) {
    return new Response("Missing redirect_uri or code_challenge", { status: 400 });
  }
  return new Response(renderForm(p), { headers: { "Content-Type": "text/html" } });
}

export async function POST(req: NextRequest) {
  // This form is the actual brute-force surface — public, unauthenticated,
  // no CAPTCHA. Rate limit by IP before even looking at the submitted
  // secret, so repeated guesses get throttled regardless of whether any of
  // them happen to be right.
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const rate = await checkRateLimit(`authorize:${ip}`, AUTHORIZE_LIMIT, AUTHORIZE_WINDOW_MS);

  const form = await req.formData();
  const redirect_uri = form.get("redirect_uri");
  const state = form.get("state");
  const code_challenge = form.get("code_challenge");
  const client_id = form.get("client_id");
  const secret = form.get("secret");

  if (!rate.allowed) {
    return new Response(
      renderForm({ redirect_uri, state, code_challenge, client_id, error: "Too many attempts. Try again in a few minutes." }),
      { status: 429, headers: { "Content-Type": "text/html", "Retry-After": String(rate.retryAfterSeconds ?? 300) } }
    );
  }

  const expected = process.env.STASH_MCP_TOKEN;
  if (!expected || typeof secret !== "string" || !timingSafeEqualString(secret, expected)) {
    return new Response(
      renderForm({ redirect_uri, state, code_challenge, client_id, error: "Incorrect token. Try again." }),
      { status: 401, headers: { "Content-Type": "text/html" } }
    );
  }
  if (typeof redirect_uri !== "string" || typeof code_challenge !== "string") {
    return new Response("Missing redirect_uri or code_challenge", { status: 400 });
  }

  const code = signAuthCode({ code_challenge, redirect_uri, exp: Date.now() + 5 * 60 * 1000 });
  const redirect = new URL(redirect_uri);
  redirect.searchParams.set("code", code);
  if (typeof state === "string" && state) redirect.searchParams.set("state", state);
  return Response.redirect(redirect.toString(), 302);
}
