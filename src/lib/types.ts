import type { Category } from "@/lib/categories";

export interface StashItem {
  id: number;
  url: string;
  title: string;
  author: string | null;
  siteName: string | null;
  publishedDate: string | null;
  description: string | null;
  imageUrl: string | null;
  category: Category;
  tags: string[];
  notes: string | null;
  collectionIds: number[];
  createdAt: string;
}

export interface StashCollection {
  id: number;
  name: string;
  itemCount: number;
}
