import { NextRequest, NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { items } from "@/db/schema";
import { fetchMetadata } from "@/lib/metadata";

export const maxDuration = 30;

export async function GET() {
  const db = getDb();
  const all = await db.select().from(items).orderBy(desc(items.createdAt));
  return NextResponse.json(all);
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const rawUrl = typeof body?.url === "string" ? body.url.trim() : "";
  if (!rawUrl) {
    return NextResponse.json({ error: "A URL is required" }, { status: 400 });
  }

  let metadata;
  try {
    metadata = await fetchMetadata(rawUrl);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not fetch that URL" },
      { status: 422 }
    );
  }

  const tags: string[] = Array.isArray(body?.tags)
    ? body.tags.filter((t: unknown) => typeof t === "string" && t.trim()).map((t: string) => t.trim().toLowerCase())
    : [];

  const db = getDb();
  const [created] = await db
    .insert(items)
    .values({
      url: metadata.url,
      title: metadata.title,
      author: metadata.author,
      siteName: metadata.siteName,
      publishedDate: metadata.publishedDate,
      description: metadata.description,
      imageUrl: metadata.imageUrl,
      tags,
    })
    .returning();

  return NextResponse.json(created, { status: 201 });
}
