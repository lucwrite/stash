import type { NextRequest } from "next/server";
import { getPublicOrigin, metadataCorsOptionsRequestHandler } from "mcp-handler";

// A minimal OAuth 2.1 authorization server (RFC 8414 metadata), just
// enough to satisfy MCP clients (like Claude Desktop's connector UI) that
// require real OAuth rather than a manually-pasted bearer token. See
// app/oauth/{register,authorize,token}/route.ts for the actual endpoints.
export async function GET(req: NextRequest) {
  const origin = getPublicOrigin(req);
  return Response.json({
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/oauth/token`,
    registration_endpoint: `${origin}/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
  });
}

export const OPTIONS = metadataCorsOptionsRequestHandler();
