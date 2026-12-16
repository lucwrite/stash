import { NextRequest, NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { items } from "@/db/schema";
import { fallbackMetadata, fetchMetadata, UnsafeUrlError, validateUrl } from "@/lib/metadata";
import { detectArticleType } from "@/lib/articleType";
import { defaultCategoryFor, isCategory } from "@/lib/categories";
import { normalizeTags } from "@/lib/tags";
import { getCollectionsByItemId } from "@/mcp/helpers";

export const maxDuration = 30;

export async function GET() {
  const db = getDb();
  const [all, collectionsByItem] = await Promise.all([
    db.select().from(items).orderBy(desc(items.createdAt)),
    getCollectionsByItemId(),
  ]);
  const withCollections = all.map((item) => ({
    ...item,
    collectionIds: (collectionsByItem.get(item.id) ?? []).map((c) => c.id),
  }));
  return NextResponse.json(withCollections);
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

  const category = isCategory(body?.category) ? body.category : defaultCategoryFor(detectArticleType(metadata));
  const tags = normalizeTags(body?.tags);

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
      category,
      tags,
    })
    .returning();

  return NextResponse.json({ ...created, collectionIds: [] }, { status: 201 });
}
