import crypto from "crypto";

// Signs/verifies short-lived OAuth authorization codes as a self-contained
// HMAC-signed token (payload + signature), not a server-side session --
// necessary because Vercel's serverless functions don't share in-memory
// state between invocations, so a stateful "store the code somewhere"
// approach wouldn't reliably survive between the /authorize and /token
// requests. Signed with STASH_MCP_TOKEN itself, since that's already the
// one secret only the real owner of this app has. Ported from
// todoist-dashboard/lib/oauthCode.js, which solved the identical problem
// for that app's own MCP server.
function signingKey(): string {
  const key = process.env.STASH_MCP_TOKEN;
  if (!key) throw new Error("STASH_MCP_TOKEN is not set");
  return key;
}

export interface AuthCodePayload {
  code_challenge: string;
  redirect_uri: string;
  exp: number;
}

export function signAuthCode(payload: AuthCodePayload): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", signingKey()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyAuthCode(code: unknown): AuthCodePayload | null {
  if (typeof code !== "string" || !code.includes(".")) return null;
  const [body, sig] = code.split(".");
  const expected = crypto.createHmac("sha256", signingKey()).update(body).digest("base64url");
  const sigBuf = Buffer.from(sig || "", "base64url");
  const expBuf = Buffer.from(expected, "base64url");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf-8")) as AuthCodePayload;
    if (!payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

/**
 * Constant-time string comparison for secrets — used by both /oauth/authorize's
 * password check and the MCP route's bearer-token check. Todoist Dashboard's
 * equivalent checks (the password form in its authorize route, and its
 * verifyToken) both use a plain `!==` comparison; this fixes that gap here
 * rather than porting it forward.
 */
export function timingSafeEqualString(a: string, b: string): boolean {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) {
    // Still do a constant-time comparison even on length mismatch, so the
    // function's timing doesn't itself leak the expected secret's length.
    crypto.timingSafeEqual(aBuf, aBuf);
    return false;
  }
  return crypto.timingSafeEqual(aBuf, bBuf);
}
