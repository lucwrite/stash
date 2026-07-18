import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { verifyAuthCode } from "@/lib/oauthCode";

export async function POST(req: NextRequest) {
  const contentType = req.headers.get("content-type") || "";
  let params: Record<string, unknown>;
  if (contentType.includes("application/json")) {
    params = await req.json();
  } else {
    params = Object.fromEntries(await req.formData());
  }

  if (params.grant_type !== "authorization_code") {
    return NextResponse.json({ error: "unsupported_grant_type" }, { status: 400 });
  }

  const payload = verifyAuthCode(params.code);
  if (!payload) {
    return NextResponse.json({ error: "invalid_grant", error_description: "Invalid or expired code" }, { status: 400 });
  }
  if (payload.redirect_uri !== params.redirect_uri) {
    return NextResponse.json({ error: "invalid_grant", error_description: "redirect_uri mismatch" }, { status: 400 });
  }
  if (!params.code_verifier || typeof params.code_verifier !== "string") {
    return NextResponse.json({ error: "invalid_request", error_description: "Missing code_verifier" }, { status: 400 });
  }
  const computedChallenge = crypto.createHash("sha256").update(params.code_verifier).digest("base64url");
  if (computedChallenge !== payload.code_challenge) {
    return NextResponse.json({ error: "invalid_grant", error_description: "PKCE verification failed" }, { status: 400 });
  }

  // The issued access_token is just this app's existing static secret --
  // the OAuth dance here exists to satisfy clients that require it, not to
  // mint a *different* credential. verifyToken() in the MCP route already
  // accepts this same value.
  return NextResponse.json({
    access_token: process.env.STASH_MCP_TOKEN,
    token_type: "Bearer",
    expires_in: 31536000,
  });
}
