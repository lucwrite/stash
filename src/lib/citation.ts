interface CitableItem {
  author: string | null;
  title: string;
  siteName: string | null;
  publishedDate: string | null;
  url: string;
  createdAt: string | Date;
}

export function formatCitation(item: CitableItem): string {
  const parts: string[] = [];
  if (item.author) parts.push(`${item.author}.`);
  parts.push(`"${item.title}."`);
  if (item.siteName) parts.push(`${item.siteName},`);
  if (item.publishedDate) {
    const d = new Date(item.publishedDate);
    parts.push(Number.isNaN(d.getTime()) ? `${item.publishedDate},` : `${d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })},`);
  }
  parts.push(item.url + ".");
  const accessed = new Date(item.createdAt).toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  parts.push(`Accessed ${accessed}.`);
  return parts.join(" ");
}
