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

const NAME_PREFIXES = new Set(["dr", "prof", "professor", "mr", "mrs", "ms", "sir", "rev"]);
const NAME_SUFFIXES = new Set(["jr", "jr.", "sr", "sr.", "ii", "iii", "iv", "phd", "md", "esq"]);
const ORG_HINTS = /\b(university|college|institute|association|foundation|department|committee|council|team|staff|editors?|news|times|press|inc|llc|magazine|journal|society)\b/i;

/**
 * Best-effort "Last, F. M." inversion for a scraped author string. Only
 * individual-person names (2-4 words, no organizational markers) are
 * inverted — anything else (org bylines, single words) is left as-is,
 * since guessing wrong looks worse than not inverting at all.
 */
function invertAuthorNameAPA(author: string): string {
  const words = author.trim().split(/\s+/).filter(Boolean);
  const stripped = words.filter((w) => !NAME_PREFIXES.has(w.replace(/\.$/, "").toLowerCase()));
  const withoutSuffix = stripped.filter((w) => !NAME_SUFFIXES.has(w.replace(/\.$/, "").toLowerCase()));

  if (withoutSuffix.length < 2 || withoutSuffix.length > 4 || ORG_HINTS.test(author)) {
    return author;
  }

  const last = withoutSuffix[withoutSuffix.length - 1];
  const lastCapitalized = last.charAt(0).toUpperCase() + last.slice(1);
  const initials = withoutSuffix
    .slice(0, -1)
    .map((w) => `${w.charAt(0).toUpperCase()}.`)
    .join(" ");
  // Ends in a period already (from the last initial) — the caller appends
  // its own trailing "." after every part, so don't double it up here.
  return `${lastCapitalized}, ${initials}`;
}

/**
 * Approximates APA "sentence case" for a title: capitalize only the first
 * character, the first character after a colon/dash/period (a new clause
 * or subtitle), and lowercase everything else — except words with any
 * uppercase letter beyond position 0 (acronyms like "AI"/"NASA", or
 * stylized names like "GenAI"/"NotebookLM"), which are left exactly as
 * scraped since we can't reliably tell proper nouns from casing alone
 * otherwise.
 */
function toSentenceCaseAPA(title: string): string {
  const words = title.split(" ");
  let capitalizeNext = true;
  return words
    .map((word) => {
      if (word.length === 0) return word;
      const hasInternalUppercase = /[A-Z]/.test(word.slice(1));
      let out: string;
      if (hasInternalUppercase) {
        out = word;
      } else if (capitalizeNext) {
        out = word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      } else {
        out = word.toLowerCase();
      }
      capitalizeNext = /[:—.-]$/.test(word);
      return out;
    })
    .join(" ");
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
  const title = toSentenceCaseAPA(item.title);
  const parts: string[] = [];
  if (item.author) {
    // Author, F. M. (Date). Title. Site Name. URL
    const authorPart = invertAuthorNameAPA(item.author);
    parts.push(authorPart.endsWith(".") ? authorPart : `${authorPart}.`, `(${dateStr}).`, `${title}.`);
  } else {
    // No author: the title takes the author position, so it isn't repeated.
    parts.push(`${title}.`, `(${dateStr}).`);
  }
  parts.push(`${site}.`, item.url);
  return parts.join(" ");
}
