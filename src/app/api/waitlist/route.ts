import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { waitlistSignups } from "@/db/schema";
import { checkRateLimit } from "@/mcp/rateLimit";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SIGNUP_LIMIT = 5;
const SIGNUP_WINDOW_MS = 60 * 60_000;

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const rate = await checkRateLimit(`waitlist:${ip}`, SIGNUP_LIMIT, SIGNUP_WINDOW_MS);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Too many attempts. Try again in a bit." }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 500) || null : null;

  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const db = getDb();
  const existing = await db.select().from(waitlistSignups).where(eq(waitlistSignups.email, email));
  if (existing.length > 0) {
    return NextResponse.json({ ok: true, alreadyOnList: true }, { status: 200 });
  }

  await db.insert(waitlistSignups).values({ email, note });
  return NextResponse.json({ ok: true }, { status: 201 });
}
