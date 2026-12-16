import { NextRequest, NextResponse } from "next/server";
import { gateToken, safeEqual } from "@/lib/gate";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const expected = process.env.SITE_PASSWORD;
  const password = typeof body?.password === "string" ? body.password : "";
  if (!expected || !safeEqual(password, expected)) {
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set("stash_auth", await gateToken(expected), {
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
