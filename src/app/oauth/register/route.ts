import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

// RFC 7591 Dynamic Client Registration. There's no real multi-tenant
// client database here -- this is a single-user personal server, so every
// registration request just gets handed back a fresh id. The actual gate
// is the password prompt in /oauth/authorize, not this step.
export async function POST(req: NextRequest) {
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    // no body — defaults below cover it
  }

  return NextResponse.json(
    {
      client_id: `stash-${crypto.randomUUID()}`,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      redirect_uris: body.redirect_uris || [],
      token_endpoint_auth_method: "none",
      grant_types: body.grant_types || ["authorization_code"],
      response_types: body.response_types || ["code"],
      client_name: body.client_name || "MCP Client",
    },
    { status: 201 }
  );
}
