import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { items } from "@/db/schema";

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
  if (!hasTags && !hasTitle) {
    return NextResponse.json(
      { error: "Provide tags (array of strings) and/or a title (string)" },
      { status: 400 }
    );
  }

  const update: { tags?: string[]; title?: string } = {};
  if (hasTags) {
    update.tags = body.tags
      .filter((t: unknown) => typeof t === "string" && t.trim())
      .map((t: string) => t.trim().toLowerCase());
  }
  if (hasTitle) {
    const title = body.title.trim();
    if (!title) {
      return NextResponse.json({ error: "Title cannot be empty" }, { status: 400 });
    }
    update.title = title;
  }

  const db = getDb();
  const [updated] = await db
    .update(items)
    .set(update)
    .where(eq(items.id, id))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Item not found" }, { status: 404 });
  }
  return NextResponse.json(updated);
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
