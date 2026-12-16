import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { getDb } from "@/db";
import { items, collections, itemCollections } from "@/db/schema";
import { fallbackMetadata, fetchMetadata, UnsafeUrlError, validateUrl } from "@/lib/metadata";
import { detectArticleType } from "@/lib/articleType";
import { CATEGORIES, defaultCategoryFor, isCategory } from "@/lib/categories";
import { normalizeTags } from "@/lib/tags";
import {
  getExportItems,
  getCollectionName,
  buildAiPromptText,
  buildBibTeXText,
  buildRISText,
  buildReferenceListText,
} from "@/lib/export";
import { summarizeItem, toolJson, toolError, getCollectionsByItemId, replaceItemCollections, type CollectionRef } from "@/mcp/helpers";
import { findRelated, type RelatableItem } from "@/mcp/findRelated";
import { checkRateLimit } from "@/mcp/rateLimit";

const categoryEnum = z.enum(CATEGORIES);
const citationStyleEnum = z.enum(["apa", "mla", "chicago", "harvard"]);

function paginate<T>(all: T[], limit: number | undefined, offset: number | undefined, defaultLimit = 50) {
  const off = offset ?? 0;
  const lim = limit ?? defaultLimit;
  const page = all.slice(off, off + lim);
  return { page, hasMore: off + lim < all.length, nextOffset: off + lim < all.length ? off + lim : null };
}

const READ_TOOL_LIMIT = 60;
const WRITE_TOOL_LIMIT = 20;

/**
 * Per-tool, per-client rate limit check, called at the top of each tool
 * handler body (not a wrapping higher-order function — an earlier attempt
 * at wrapping the handler broke TypeScript's ability to infer each tool's
 * Zod-derived argument types from context). Keyed by the bearer token's
 * clientId from withMcpAuth — always "stash-owner" today since this is
 * single-tenant, but keying by it now means nothing needs to change if a
 * second credential is ever issued. Returns a tool-error result to return
 * immediately if the limit is exceeded, or null to continue.
 */
async function enforceRateLimit(toolName: string, limit: number, extra: { authInfo?: { clientId?: string } }) {
  const clientId = extra?.authInfo?.clientId ?? "anon";
  const result = await checkRateLimit(`${clientId}:${toolName}`, limit);
  if (!result.allowed) {
    return toolError(`Rate limit exceeded for ${toolName}. Try again in about a minute.`);
  }
  return null;
}

/**
 * Single source of truth for every Stash MCP tool — registered against both
 * the remote Streamable HTTP transport (src/app/api/[transport]/route.ts,
 * OAuth-gated) and the local stdio transport (src/mcp/stdio.ts, for local
 * dev/testing). Business logic only; no transport or auth code belongs here.
 */
export function registerStashTools(server: McpServer) {
  server.registerTool(
    "list_items",
    {
      title: "List Stash items",
      description:
        "List saved items from Stash, optionally filtered by category, tag, collection, notes presence, or read status. Newest first.",
      inputSchema: {
        category: categoryEnum.optional().describe("Only include items in this category"),
        tag: z.string().optional().describe("Only include items with this tag (see list_tags for the current vocabulary)"),
        collectionId: z.number().int().positive().optional().describe("Only include items in this collection (see list_collections for ids)"),
        hasNotes: z.boolean().optional().describe("If true, only items with a personal note; if false, only items without one"),
        read: z.boolean().optional().describe("Only include items with this read status"),
        limit: z.number().int().positive().max(200).optional().describe("Max items to return (default 50)"),
        offset: z.number().int().nonnegative().optional().describe("Number of items to skip, for pagination (default 0)"),
      },
    },
    async ({ category, tag, collectionId, hasNotes, read, limit, offset }, extra) => {
      const limited = await enforceRateLimit("list_items", READ_TOOL_LIMIT, extra);
      if (limited) return limited;

      const db = getDb();
      let all = await db.select().from(items).orderBy(desc(items.createdAt));
      if (category) all = all.filter((i) => i.category === category);
      if (tag) {
        const needle = tag.trim().toLowerCase();
        all = all.filter((i) => i.tags.includes(needle));
      }
      if (hasNotes !== undefined) all = all.filter((i) => hasNotes === !!(i.notes && i.notes.trim()));
      if (read !== undefined) all = all.filter((i) => i.read === read);

      const collectionsByItem = await getCollectionsByItemId(collectionId ? all.map((i) => i.id) : undefined);
      if (collectionId) {
        all = all.filter((i) => (collectionsByItem.get(i.id) ?? []).some((c) => c.id === collectionId));
      }

      const { page, hasMore, nextOffset } = paginate(all, limit, offset);
      return toolJson({
        count: page.length,
        totalMatches: all.length,
        hasMore,
        nextOffset,
        items: page.map((i) => summarizeItem(i, collectionsByItem.get(i.id))),
      });
    }
  );

  server.registerTool(
    "search_items",
    {
      title: "Search Stash items",
      description: "Case-insensitive substring search across title, description, author, site name, URL, notes, and tags.",
      inputSchema: {
        query: z.string().min(1).describe("Text to search for"),
        limit: z.number().int().positive().max(200).optional().describe("Max items to return (default 50)"),
        offset: z.number().int().nonnegative().optional().describe("Number of items to skip, for pagination (default 0)"),
      },
    },
    async ({ query, limit, offset }, extra) => {
      const limited = await enforceRateLimit("search_items", READ_TOOL_LIMIT, extra);
      if (limited) return limited;

      const db = getDb();
      const all = await db.select().from(items).orderBy(desc(items.createdAt));
      const needle = query.trim().toLowerCase();
      const matches = all.filter(
        (i) =>
          [i.title, i.description, i.author, i.siteName, i.url, i.notes]
            .filter((v): v is string => typeof v === "string")
            .some((v) => v.toLowerCase().includes(needle)) || i.tags.some((t) => t.includes(needle))
      );
      const { page, hasMore, nextOffset } = paginate(matches, limit, offset);
      const collectionsByItem = await getCollectionsByItemId(page.map((i) => i.id));
      return toolJson({
        count: page.length,
        totalMatches: matches.length,
        hasMore,
        nextOffset,
        items: page.map((i) => summarizeItem(i, collectionsByItem.get(i.id))),
      });
    }
  );

  server.registerTool(
    "get_item",
    {
      title: "Get a single Stash item",
      description: "Fetch full details — including collection membership — for one saved item by id.",
      inputSchema: { id: z.number().int().positive() },
    },
    async ({ id }, extra) => {
      const limited = await enforceRateLimit("get_item", READ_TOOL_LIMIT, extra);
      if (limited) return limited;

      const db = getDb();
      const [item] = await db.select().from(items).where(eq(items.id, id));
      if (!item) return toolError(`No item with id ${id}`);
      const collectionsByItem = await getCollectionsByItemId([id]);
      return toolJson(summarizeItem(item, collectionsByItem.get(id)));
    }
  );

  server.registerTool(
    "save_item",
    {
      title: "Save a URL to Stash",
      description:
        "Save a new URL to Stash. Metadata is fetched automatically; category is guessed from the content type if omitted. Can optionally land directly in one or more collections, with tags, and/or with an initial note.",
      inputSchema: {
        url: z.string().url(),
        category: categoryEnum.optional(),
        tags: z.array(z.string()).optional().describe("Free-form tags for this item — no limit on distinct tags"),
        collectionIds: z.array(z.number().int().positive()).optional().describe("Add the saved item to these collections (see list_collections for ids)"),
        notes: z.string().optional().describe("An initial personal note on this item"),
      },
    },
    async ({ url: rawUrl, category: suppliedCategory, tags, collectionIds, notes }, extra) => {
      const limited = await enforceRateLimit("save_item", WRITE_TOOL_LIMIT, extra);
      if (limited) return limited;

      let url;
      try {
        url = await validateUrl(rawUrl);
      } catch (err) {
        return toolError(err instanceof Error ? err.message : "Could not fetch that URL");
      }

      let metadata;
      try {
        metadata = await fetchMetadata(rawUrl);
      } catch (err) {
        if (err instanceof UnsafeUrlError) {
          return toolError(err.message);
        }
        metadata = fallbackMetadata(url);
      }

      const category = suppliedCategory ?? defaultCategoryFor(detectArticleType(metadata));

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
          tags: normalizeTags(tags ?? []),
          notes: notes?.trim() || null,
        })
        .returning();

      let addedCollections: CollectionRef[] = [];
      if (collectionIds && collectionIds.length > 0) {
        const uniqueIds = [...new Set(collectionIds)];
        await db.insert(itemCollections).values(uniqueIds.map((collectionId) => ({ itemId: created.id, collectionId })));
        const map = await getCollectionsByItemId([created.id]);
        addedCollections = map.get(created.id) ?? [];
      }

      return toolJson(summarizeItem(created, addedCollections));
    }
  );

  server.registerTool(
    "update_item",
    {
      title: "Update a Stash item",
      description: "Update the title, category, tags, notes, read status, and/or collection membership of an existing saved item.",
      inputSchema: {
        id: z.number().int().positive(),
        title: z.string().min(1).optional(),
        category: categoryEnum.optional(),
        tags: z.array(z.string()).optional().describe("Replaces the item's full tag list — no limit on distinct tags"),
        notes: z.string().optional().describe("Replaces the personal notes field"),
        read: z.boolean().optional(),
        collectionIds: z.array(z.number().int().positive()).optional().describe("Replaces the item's full collection membership (see list_collections for ids)"),
      },
    },
    async ({ id, title, category, tags, notes, read, collectionIds }, extra) => {
      const limited = await enforceRateLimit("update_item", WRITE_TOOL_LIMIT, extra);
      if (limited) return limited;

      const db = getDb();
      const update: { title?: string; category?: string; tags?: string[]; notes?: string | null; read?: boolean } = {};

      if (title) update.title = title;
      if (category && isCategory(category)) update.category = category;
      if (tags !== undefined) update.tags = normalizeTags(tags);
      if (notes !== undefined) update.notes = notes.trim() || null;
      if (read !== undefined) update.read = read;

      let updated;
      if (Object.keys(update).length > 0) {
        [updated] = await db.update(items).set(update).where(eq(items.id, id)).returning();
      } else {
        [updated] = await db.select().from(items).where(eq(items.id, id));
      }
      if (!updated) return toolError(`No item with id ${id}`);

      if (collectionIds !== undefined) {
        const result = await replaceItemCollections(id, collectionIds);
        if (!result.ok) return toolError(result.error);
      }

      const collectionsByItem = await getCollectionsByItemId([id]);
      return toolJson(summarizeItem(updated, collectionsByItem.get(id)));
    }
  );

  server.registerTool(
    "delete_item",
    {
      title: "Delete a Stash item",
      description: "Permanently delete a saved item by id.",
      inputSchema: { id: z.number().int().positive() },
    },
    async ({ id }, extra) => {
      const limited = await enforceRateLimit("delete_item", WRITE_TOOL_LIMIT, extra);
      if (limited) return limited;

      const db = getDb();
      const [deleted] = await db.delete(items).where(eq(items.id, id)).returning();
      if (!deleted) return toolError(`No item with id ${id}`);
      return toolJson({ deleted: true, id });
    }
  );

  server.registerTool(
    "list_collections",
    {
      title: "List Stash collections",
      description: "List your collections (user-created folders) with item counts, optionally filtered by name substring.",
      inputSchema: {
        q: z.string().optional().describe("Only include collections whose name contains this text (case-insensitive)"),
      },
    },
    async ({ q }, extra) => {
      const limited = await enforceRateLimit("list_collections", READ_TOOL_LIMIT, extra);
      if (limited) return limited;

      const db = getDb();
      const [all, memberships] = await Promise.all([
        db.select().from(collections).orderBy(collections.name),
        db.select().from(itemCollections),
      ]);
      const counts = new Map<number, number>();
      for (const m of memberships) counts.set(m.collectionId, (counts.get(m.collectionId) ?? 0) + 1);
      let result = all.map((c) => ({ id: c.id, name: c.name, itemCount: counts.get(c.id) ?? 0 }));
      if (q) {
        const needle = q.trim().toLowerCase();
        result = result.filter((c) => c.name.toLowerCase().includes(needle));
      }
      return toolJson({ count: result.length, collections: result });
    }
  );

  server.registerTool(
    "list_tags",
    {
      title: "List Stash tags",
      description: "List distinct tags currently in use, with item counts, optionally filtered by substring. No cap on the number of distinct tags.",
      inputSchema: {
        q: z.string().optional().describe("Only include tags containing this text (case-insensitive)"),
      },
    },
    async ({ q }, extra) => {
      const limited = await enforceRateLimit("list_tags", READ_TOOL_LIMIT, extra);
      if (limited) return limited;

      const db = getDb();
      const all = await db.select({ tags: items.tags }).from(items);
      const counts = new Map<string, number>();
      for (const { tags } of all) {
        for (const tag of tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
      let result = [...counts.entries()].map(([tag, itemCount]) => ({ tag, itemCount }));
      if (q) {
        const needle = q.trim().toLowerCase();
        result = result.filter((t) => t.tag.includes(needle));
      }
      result.sort((a, b) => b.itemCount - a.itemCount || a.tag.localeCompare(b.tag));
      return toolJson({ count: result.length, tags: result });
    }
  );

  server.registerTool(
    "find_related_items",
    {
      title: "Find items related to one Stash item",
      description:
        "Finds items related to a given one, using a heuristic based on shared category, shared collection membership, matching domain, and title-word overlap. " +
        "This is NOT semantic or AI-powered similarity — Stash has no embeddings — it's an explainable heuristic; each result includes matchReasons showing why it was picked.",
      inputSchema: {
        id: z.number().int().positive().describe("The item to find matches for"),
        limit: z.number().int().positive().max(50).optional().describe("Max related items to return (default 10)"),
      },
    },
    async ({ id, limit }, extra) => {
      const limited = await enforceRateLimit("find_related_items", READ_TOOL_LIMIT, extra);
      if (limited) return limited;

      const db = getDb();
      const [all, collectionsByItem] = await Promise.all([db.select().from(items), getCollectionsByItemId()]);
      const target = all.find((i) => i.id === id);
      if (!target) return toolError(`No item with id ${id}`);

      const toRelatable = (item: typeof all[number]): RelatableItem => ({
        id: item.id,
        title: item.title,
        url: item.url,
        category: item.category,
        collectionNames: (collectionsByItem.get(item.id) ?? []).map((c) => c.name),
      });

      const matches = findRelated(toRelatable(target), all.map(toRelatable), limit ?? 10);
      const byId = new Map(all.map((i) => [i.id, i]));
      const results = matches.map((m) => ({
        ...summarizeItem(byId.get(m.id)!, collectionsByItem.get(m.id)),
        score: m.score,
        matchReasons: m.matchReasons,
      }));

      return toolJson({ count: results.length, items: results });
    }
  );

  server.registerTool(
    "export_citations",
    {
      title: "Export citations from Stash",
      description:
        "Export a citation list as inline text: a plain reference list (in APA/MLA/Chicago/Harvard), BibTeX, RIS, or an AI-ready annotated-bibliography prompt. Optionally scoped to one collection and/or one tag (both applied together if both given). Returns text content directly, not a file.",
      inputSchema: {
        collectionId: z.number().int().positive().optional().describe("Only include items in this collection; omit for all items"),
        tag: z.string().optional().describe("Only include items with this tag (see list_tags for the current vocabulary)"),
        format: z.enum(["reference-list", "bibtex", "ris", "ai-prompt"]).optional().describe("Default: reference-list"),
        style: citationStyleEnum.optional().describe("Citation style for 'reference-list' (default apa); ignored for other formats"),
      },
    },
    async ({ collectionId, tag, format, style }, extra) => {
      const limited = await enforceRateLimit("export_citations", READ_TOOL_LIMIT, extra);
      if (limited) return limited;

      const exportItems = await getExportItems(collectionId ?? null, tag ?? null);
      if (exportItems.length === 0) return toolError("No items match that scope.");

      const chosenFormat = format ?? "reference-list";
      if (chosenFormat === "bibtex") return toolJson({ format: "bibtex", text: buildBibTeXText(exportItems) });
      if (chosenFormat === "ris") return toolJson({ format: "ris", text: buildRISText(exportItems) });
      if (chosenFormat === "ai-prompt") {
        const collectionName = await getCollectionName(collectionId ?? null);
        return toolJson({ format: "ai-prompt", text: buildAiPromptText(exportItems, collectionName) });
      }
      const chosenStyle = style ?? "apa";
      return toolJson({ format: "reference-list", style: chosenStyle, text: buildReferenceListText(exportItems, chosenStyle) });
    }
  );
}
