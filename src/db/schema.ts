import { boolean, integer, pgTable, primaryKey, serial, text, timestamp } from "drizzle-orm/pg-core";

export const items = pgTable("items", {
  id: serial("id").primaryKey(),
  url: text("url").notNull(),
  title: text("title").notNull(),
  author: text("author"),
  siteName: text("site_name"),
  publishedDate: text("published_date"),
  description: text("description"),
  imageUrl: text("image_url"),
  category: text("category").notNull().default("Misc"),
  /** Free-form, user-created, no cap — reintroduced 2026-07-21 (previously removed in favor of collections-only). */
  tags: text("tags").array().notNull().default([]),
  /** Personal annotation, separate from the scraped `description` — the Zotero-style notes field. */
  notes: text("notes"),
  read: boolean("read").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type Item = typeof items.$inferSelect;
export type NewItem = typeof items.$inferInsert;

/** Early-access signups from the MCP-native pitch landing page (`/waitlist`) — not tied to any user account, since multi-tenant accounts don't exist yet. */
export const waitlistSignups = pgTable("waitlist_signups", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  note: text("note"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type WaitlistSignup = typeof waitlistSignups.$inferSelect;

/** User-created folders, distinct from the fixed `category` enum — an item can belong to several. */
export const collections = pgTable("collections", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type Collection = typeof collections.$inferSelect;

export const itemCollections = pgTable(
  "item_collections",
  {
    itemId: integer("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    collectionId: integer("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.itemId, t.collectionId] })]
);

/**
 * Fixed-window rate-limit counters for the MCP server and the OAuth login
 * form — a single atomic upsert per check, no transaction needed (the
 * neon-http driver here doesn't support them). windowStart is truncated to
 * whatever window size the caller is using (a minute for tool calls, 5
 * minutes for OAuth login attempts), so each (bucketKey, windowStart) pair
 * is its own counter that naturally expires by just never being queried
 * again once its window has passed.
 */
export const mcpRateLimits = pgTable(
  "mcp_rate_limits",
  {
    bucketKey: text("bucket_key").notNull(),
    windowStart: timestamp("window_start").notNull(),
    count: integer("count").notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.bucketKey, t.windowStart] })]
);
