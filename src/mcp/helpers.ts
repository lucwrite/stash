import { and, eq, inArray, notInArray } from "drizzle-orm";
import { getDb } from "@/db";
import { collections, itemCollections, type items } from "@/db/schema";

/** Standard MCP tool success result: JSON payload as pretty-printed text content. */
export function toolJson(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

/** Standard MCP tool error result — a clear, actionable message, never a raw stack trace. */
export function toolError(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

export interface CollectionRef {
  id: number;
  name: string;
}

/**
 * Collection membership for a set of items, keyed by item id — one join
 * query shared by every tool that needs to attach collectionIds/Names to
 * its results, instead of each tool re-deriving it. Pass no itemIds (or an
 * empty array) to load membership for every item at once.
 */
export async function getCollectionsByItemId(itemIds?: number[]): Promise<Map<number, CollectionRef[]>> {
  const db = getDb();
  const query = db
    .select({ itemId: itemCollections.itemId, id: collections.id, name: collections.name })
    .from(itemCollections)
    .innerJoin(collections, eq(itemCollections.collectionId, collections.id));

  const rows = itemIds && itemIds.length > 0 ? await query.where(inArray(itemCollections.itemId, itemIds)) : await query;

  const map = new Map<number, CollectionRef[]>();
  for (const row of rows) {
    if (!map.has(row.itemId)) map.set(row.itemId, []);
    map.get(row.itemId)!.push({ id: row.id, name: row.name });
  }
  return map;
}

/**
 * Replaces an item's full collection membership — shared by the REST PATCH
 * route and the MCP update_item tool, which both need this exact behavior.
 * Validates the requested ids first (returning an error instead of touching
 * anything if one doesn't exist), then inserts the new membership rows
 * before deleting the stale ones. A naive delete-then-insert loses every
 * existing membership if the insert half fails (e.g. a stale id slipping
 * past validation via a race); insert-first means a failure at worst leaves
 * one extra stale row instead of zero rows. No db.transaction() — the
 * neon-http driver this project uses doesn't support transactions.
 */
export async function replaceItemCollections(
  itemId: number,
  collectionIds: number[]
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = getDb();
  const uniqueIds = [...new Set(collectionIds)];

  if (uniqueIds.length > 0) {
    const existing = await db.select({ id: collections.id }).from(collections).where(inArray(collections.id, uniqueIds));
    const existingIds = new Set(existing.map((c) => c.id));
    const missing = uniqueIds.filter((id) => !existingIds.has(id));
    if (missing.length > 0) {
      return { ok: false, error: `Unknown collection id(s): ${missing.join(", ")}` };
    }
    await db
      .insert(itemCollections)
      .values(uniqueIds.map((collectionId) => ({ itemId, collectionId })))
      .onConflictDoNothing();
    await db.delete(itemCollections).where(and(eq(itemCollections.itemId, itemId), notInArray(itemCollections.collectionId, uniqueIds)));
  } else {
    await db.delete(itemCollections).where(eq(itemCollections.itemId, itemId));
  }

  return { ok: true };
}

/** The shape every tool that returns item data uses, shared so both transports stay in sync. */
export function summarizeItem(item: typeof items.$inferSelect, itemCollections: CollectionRef[] = []) {
  return {
    id: item.id,
    title: item.title,
    url: item.url,
    author: item.author,
    siteName: item.siteName,
    publishedDate: item.publishedDate,
    description: item.description,
    category: item.category,
    tags: item.tags,
    notes: item.notes,
    read: item.read,
    collectionIds: itemCollections.map((c) => c.id),
    collectionNames: itemCollections.map((c) => c.name),
    savedAt: item.createdAt,
  };
}
