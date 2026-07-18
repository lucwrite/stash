import { NextRequest, NextResponse } from "next/server";
import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import { collections, itemCollections } from "@/db/schema";

export async function GET() {
  const db = getDb();
  const [all, memberships] = await Promise.all([
    db.select().from(collections).orderBy(asc(collections.name)),
    db.select().from(itemCollections),
  ]);
  const counts = new Map<number, number>();
  for (const m of memberships) counts.set(m.collectionId, (counts.get(m.collectionId) ?? 0) + 1);
  const withCounts = all.map((c) => ({ id: c.id, name: c.name, itemCount: counts.get(c.id) ?? 0 }));
  return NextResponse.json(withCounts);
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) {
    return NextResponse.json({ error: "A collection name is required" }, { status: 400 });
  }
  if (name.length > 60) {
    return NextResponse.json({ error: "Collection names are limited to 60 characters" }, { status: 400 });
  }

  const db = getDb();
  const existing = await db.select().from(collections);
  const dupe = existing.find((c) => c.name.toLowerCase() === name.toLowerCase());
  if (dupe) {
    const memberships = await db.select().from(itemCollections);
    const itemCount = memberships.filter((m) => m.collectionId === dupe.id).length;
    return NextResponse.json({ id: dupe.id, name: dupe.name, itemCount }, { status: 200 });
  }

  const [created] = await db.insert(collections).values({ name }).returning();
  return NextResponse.json({ id: created.id, name: created.name, itemCount: 0 }, { status: 201 });
}
