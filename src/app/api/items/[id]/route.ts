import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { items, itemCollections } from "@/db/schema";
import { isCategory } from "@/lib/categories";
import { normalizeTags } from "@/lib/tags";
import { replaceItemCollections } from "@/mcp/helpers";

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
  const hasTitle = typeof body?.title === "string";
  const hasCategory = typeof body?.category === "string";
  const hasTags = Array.isArray(body?.tags);
  const hasNotes = typeof body?.notes === "string" || body?.notes === null;
  const hasCollectionIds = Array.isArray(body?.collectionIds);
  if (!hasTitle && !hasCategory && !hasTags && !hasNotes && !hasCollectionIds) {
    return NextResponse.json(
      { error: "Provide a title, a category, tags, notes, and/or collectionIds" },
      { status: 400 }
    );
  }

  const db = getDb();
  const update: { title?: string; category?: string; tags?: string[]; notes?: string | null } = {};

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
  if (hasTags) {
    update.tags = normalizeTags(body.tags);
  }
  if (hasNotes) {
    const notes = typeof body.notes === "string" ? body.notes.trim() : null;
    update.notes = notes || null;
  }

  let updated;
  if (Object.keys(update).length > 0) {
    [updated] = await db.update(items).set(update).where(eq(items.id, id)).returning();
  } else {
    [updated] = await db.select().from(items).where(eq(items.id, id));
  }
  if (!updated) {
    return NextResponse.json({ error: "Item not found" }, { status: 404 });
  }

  let collectionIds: number[] | null = null;
  if (hasCollectionIds) {
    const requested = [...new Set(body.collectionIds.filter((v: unknown) => Number.isInteger(v)))] as number[];
    const result = await replaceItemCollections(id, requested);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    collectionIds = requested;
  } else {
    const rows = await db.select().from(itemCollections).where(eq(itemCollections.itemId, id));
    collectionIds = rows.map((r) => r.collectionId);
  }

  return NextResponse.json({ ...updated, collectionIds });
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
