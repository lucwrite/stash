import { NextRequest, NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { items } from "@/db/schema";
import { fallbackMetadata, fetchMetadata, UnsafeUrlError, validateUrl } from "@/lib/metadata";
import { autoTags, detectArticleType } from "@/lib/articleType";
import { defaultCategoryFor, isCategory } from "@/lib/categories";
import { applyTagCap } from "@/lib/tags";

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

  let url;
  try {
    url = await validateUrl(rawUrl);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not fetch that URL" },
      { status: 422 }
    );
  }

  let metadata;
  try {
    metadata = await fetchMetadata(rawUrl);
  } catch (err) {
    if (err instanceof UnsafeUrlError) {
      return NextResponse.json({ error: err.message }, { status: 422 });
    }
    // Page fetch failed (blocked, 403, timeout, non-HTML, etc.) but the URL
    // itself is valid and safe — save it anyway with minimal metadata rather
    // than blocking the save entirely.
    metadata = fallbackMetadata(url);
  }

  const suppliedTags: string[] = Array.isArray(body?.tags)
    ? body.tags.filter((t: unknown) => typeof t === "string" && t.trim()).map((t: string) => t.trim().toLowerCase())
    : [];
  const requestedTags = suppliedTags.length > 0 ? suppliedTags : autoTags(metadata);

  const category = isCategory(body?.category) ? body.category : defaultCategoryFor(detectArticleType(metadata));

  const db = getDb();
  const existing = await db.select({ tags: items.tags }).from(items);
  const othersTags = new Set<string>();
  existing.forEach((row) => row.tags.forEach((t) => othersTags.add(t)));
  const { tags } = applyTagCap(requestedTags, othersTags);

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
      category,
    })
    .returning();

  return NextResponse.json(created, { status: 201 });
}
