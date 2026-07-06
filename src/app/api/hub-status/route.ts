import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { items } from "@/db/schema";

/**
 * Shared, unauthenticated status contract read by the personal Hub app
 * (~/hub). Every app in the hub exposes the same {app, url, stats,
 * updatedAt} shape at /api/hub-status so adding a new app to the hub only
 * needs one endpoint here + one config entry there.
 */
export async function GET() {
  const db = getDb();
  const all = await db.select({ tags: items.tags }).from(items);
  const tagSet = new Set<string>();
  all.forEach((item) => item.tags.forEach((t) => tagSet.add(t)));

  return NextResponse.json({
    app: "Stash",
    url: "https://stash-phi-roan.vercel.app",
    stats: [
      { label: "Saved articles", value: all.length },
      { label: "Tags", value: tagSet.size },
    ],
    updatedAt: new Date().toISOString(),
  });
}
