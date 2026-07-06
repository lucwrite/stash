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

function siteLabel(item: Pick<CitableItem, "siteName" | "url">): string {
  if (item.siteName) return item.siteName;
  try {
    return new URL(item.url).hostname.replace(/^www\./, "");
  } catch {
    return item.url;
  }
}

export function formatCitationAPA(item: CitableItem): string {
  let dateStr = "n.d.";
  if (item.publishedDate) {
    const d = new Date(item.publishedDate);
    if (!Number.isNaN(d.getTime())) {
      const month = d.toLocaleDateString(undefined, { month: "long" });
      dateStr = `${d.getFullYear()}, ${month} ${d.getDate()}`;
    }
  }
  const site = siteLabel(item);
  const parts: string[] = [];
  if (item.author) {
    // Author. (Date). Title. Site Name. URL
    parts.push(`${item.author}.`, `(${dateStr}).`, `${item.title}.`);
  } else {
    // No author: the title takes the author position, so it isn't repeated.
    parts.push(`${item.title}.`, `(${dateStr}).`);
  }
  parts.push(`${site}.`, item.url);
  return parts.join(" ");
}
