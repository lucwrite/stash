import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { items, collections } from "@/db/schema";

/**
 * Shared, unauthenticated status contract read by the personal Hub app
 * (~/hub). Every app in the hub exposes the same {app, url, stats,
 * updatedAt} shape at /api/hub-status so adding a new app to the hub only
 * needs one endpoint here + one config entry there.
 */
export async function GET() {
  const db = getDb();
  const [allItems, allCollections] = await Promise.all([
    db.select({ id: items.id }).from(items),
    db.select({ id: collections.id }).from(collections),
  ]);

  return NextResponse.json({
    app: "Stash",
    url: "https://stash-phi-roan.vercel.app",
    stats: [
      { label: "Saved articles", value: allItems.length },
      { label: "Collections", value: allCollections.length },
    ],
    updatedAt: new Date().toISOString(),
  });
}
