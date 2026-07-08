import { pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const items = pgTable("items", {
  id: serial("id").primaryKey(),
  url: text("url").notNull(),
  title: text("title").notNull(),
  author: text("author"),
  siteName: text("site_name"),
  publishedDate: text("published_date"),
  description: text("description"),
  imageUrl: text("image_url"),
  tags: text("tags").array().notNull().default([]),
  category: text("category").notNull().default("Misc"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type Item = typeof items.$inferSelect;
export type NewItem = typeof items.$inferInsert;
