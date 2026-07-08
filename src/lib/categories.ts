import type { ArticleType } from "@/lib/articleType";

export type Category = "Academic Research" | "Blog Posts" | "Media" | "News" | "Misc";

export const CATEGORIES: Category[] = ["Academic Research", "Blog Posts", "Media", "News", "Misc"];

export function isCategory(value: unknown): value is Category {
  return typeof value === "string" && (CATEGORIES as string[]).includes(value);
}

/** Starting guess when a link is first saved — always changeable afterward. */
const DEFAULTS: Record<ArticleType, Category> = {
  academic: "Academic Research",
  news: "News",
  video: "Media",
  social: "Media",
  code: "Misc",
  document: "Misc",
  article: "Blog Posts",
};

export function defaultCategoryFor(articleType: ArticleType): Category {
  return DEFAULTS[articleType];
}
