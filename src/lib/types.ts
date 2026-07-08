import type { Category } from "@/lib/categories";

export const MAX_DISTINCT_TAGS = 10;

export interface StashItem {
  id: number;
  url: string;
  title: string;
  author: string | null;
  siteName: string | null;
  publishedDate: string | null;
  description: string | null;
  imageUrl: string | null;
  tags: string[];
  category: Category;
  createdAt: string;
}
