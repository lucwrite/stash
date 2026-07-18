import { siteLabel } from "@/lib/citation";

interface BibliographicItem {
  id: number;
  author: string | null;
  title: string;
  siteName: string | null;
  publishedDate: string | null;
  url: string;
  createdAt: string | Date;
}

function yearOf(item: BibliographicItem): string | null {
  if (!item.publishedDate) return null;
  const d = new Date(item.publishedDate);
  return Number.isNaN(d.getTime()) ? null : String(d.getFullYear());
}

function lastNameOf(author: string): string {
  const words = author.trim().split(/\s+/).filter(Boolean);
  return words[words.length - 1] || author;
}

/**
 * "smith2024climate" style — last name (or first word of title if no
 * author) + year (or "nd") + first significant word of the title, all
 * lowercased and stripped to [a-z0-9]. Collisions get a/b/c suffixes so
 * every entry in one export has a unique key, matching how Zotero/BibTeX
 * itself disambiguates.
 */
export function generateCiteKeys(items: BibliographicItem[]): Map<number, string> {
  const keys = new Map<number, string>();
  const used = new Map<string, number>();

  for (const item of items) {
    const namePart = item.author ? lastNameOf(item.author) : item.title.replace(/^(a|an|the)\s+/i, "");
    const year = yearOf(item) || "nd";
    const titleWord = item.title
      .replace(/^(a|an|the)\s+/i, "")
      .split(/\s+/)
      .find((w) => w.replace(/[^a-z0-9]/gi, "").length > 2);
    const base = `${namePart}${year}${titleWord || ""}`
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 40) || `item${item.id}`;

    const count = used.get(base) ?? 0;
    used.set(base, count + 1);
    const key = count === 0 ? base : `${base}${String.fromCharCode(96 + count)}`; // a, b, c...
    keys.set(item.id, key);
  }

  return keys;
}

function escapeBibTeX(value: string): string {
  return value.replace(/[{}]/g, "");
}

/**
 * @misc entry — the standard BibTeX type for web sources (no journal,
 * volume, or publisher fields apply). Title is wrapped in double braces so
 * BibTeX's own title-casing rules don't re-lowercase it on typeset.
 */
export function formatBibTeX(item: BibliographicItem, citeKey: string): string {
  const fields: string[] = [];
  if (item.author) fields.push(`  author = {${escapeBibTeX(item.author)}}`);
  fields.push(`  title = {{${escapeBibTeX(item.title)}}}`);
  const year = yearOf(item);
  if (year) fields.push(`  year = {${year}}`);
  fields.push(`  howpublished = {${siteLabel(item)}}`);
  fields.push(`  url = {${item.url}}`);
  const accessed = new Date(item.createdAt);
  if (!Number.isNaN(accessed.getTime())) {
    fields.push(`  urldate = {${accessed.toISOString().slice(0, 10)}}`);
  }
  fields.push(`  note = {Accessed via Stash}`);
  return `@misc{${citeKey},\n${fields.join(",\n")}\n}`;
}

export function formatBibTeXAll(items: BibliographicItem[]): string {
  const keys = generateCiteKeys(items);
  return items.map((item) => formatBibTeX(item, keys.get(item.id)!)).join("\n\n") + "\n";
}

function risDate(value: string | Date | null): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * RIS — the older, even-more-universally-supported interop format (EndNote,
 * Mendeley, Zotero, most library databases). TY ELEC is the standard type
 * for a web-based electronic source; every record must end with "ER  - ".
 */
export function formatRIS(item: BibliographicItem): string {
  const lines: string[] = ["TY  - ELEC"];
  if (item.author) lines.push(`AU  - ${item.author}`);
  lines.push(`TI  - ${item.title}`);
  const site = siteLabel(item);
  if (site) lines.push(`PB  - ${site}`);
  const published = risDate(item.publishedDate);
  if (published) lines.push(`PY  - ${published}`);
  lines.push(`UR  - ${item.url}`);
  const accessed = risDate(item.createdAt);
  if (accessed) lines.push(`Y2  - ${accessed}`);
  lines.push("ER  - ");
  return lines.join("\n");
}

export function formatRISAll(items: BibliographicItem[]): string {
  return items.map(formatRIS).join("\n\n") + "\n";
}
