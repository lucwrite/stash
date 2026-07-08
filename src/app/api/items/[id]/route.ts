import { NextRequest, NextResponse } from "next/server";
import { eq, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { items } from "@/db/schema";
import { isCategory } from "@/lib/categories";
import { applyTagCap } from "@/lib/tags";

function parseId(idParam: string): number | null {
  const id = Number(idParam);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: idParam } = await params;
  const id = parseId(idParam);
  if (id === null) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const hasTags = Array.isArray(body?.tags);
  const hasTitle = typeof body?.title === "string";
  const hasCategory = typeof body?.category === "string";
  if (!hasTags && !hasTitle && !hasCategory) {
    return NextResponse.json(
      { error: "Provide tags (array of strings), a title (string), and/or a category" },
      { status: 400 }
    );
  }

  const db = getDb();
  const update: { tags?: string[]; title?: string; category?: string } = {};
  let dropped: string[] = [];

  if (hasTags) {
    const requestedTags = body.tags
      .filter((t: unknown) => typeof t === "string" && t.trim())
      .map((t: string) => t.trim().toLowerCase());

    const others = await db.select({ tags: items.tags }).from(items).where(ne(items.id, id));
    const othersTags = new Set<string>();
    others.forEach((row) => row.tags.forEach((t) => othersTags.add(t)));

    const capped = applyTagCap(requestedTags, othersTags);
    update.tags = capped.tags;
    dropped = capped.dropped;
  }
  if (hasTitle) {
    const title = body.title.trim();
    if (!title) {
      return NextResponse.json({ error: "Title cannot be empty" }, { status: 400 });
    }
    update.title = title;
  }
  if (hasCategory) {
    if (!isCategory(body.category)) {
      return NextResponse.json({ error: "Invalid category" }, { status: 400 });
    }
    update.category = body.category;
  }

  const [updated] = await db
    .update(items)
    .set(update)
    .where(eq(items.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Item not found" }, { status: 404 });
  }
  return NextResponse.json({ ...updated, tagsDropped: dropped });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: idParam } = await params;
  const id = parseId(idParam);
  if (id === null) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const db = getDb();
  const [deleted] = await db.delete(items).where(eq(items.id, id)).returning();
  if (!deleted) {
    return NextResponse.json({ error: "Item not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
