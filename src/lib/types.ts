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
  createdAt: string;
}
