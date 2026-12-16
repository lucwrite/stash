import { NextRequest, NextResponse } from "next/server";
import { isAuthed } from "./lib/gate";

// Everything needs the password except the login itself, the Hub's status
// endpoint, the waitlist, and the MCP server + its OAuth flow (which has its
// own bearer-token auth: an MCP client has no browser cookie).
const PUBLIC_PATHS = ["/login", "/api/auth", "/api/hub-status", "/api/waitlist", "/waitlist", "/api/mcp"];
const PUBLIC_PREFIXES = ["/oauth/", "/.well-known/"];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC_PATHS.includes(pathname) || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }
  if (!(await isAuthed(req.cookies.get("stash_auth")?.value))) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
