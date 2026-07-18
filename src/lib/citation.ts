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

/**
 * APA parenthetical in-text citation — "(Smith, 2024)", "(NASA, n.d.)", or
 * "("Title," 2024)" when there's no author, per APA's rule that a short
 * quoted title stands in for a missing author. Distinct from
 * formatCitationAPA, which produces the full reference-list entry.
 */
export function formatInTextAPA(item: CitableItem): string {
  let year = "n.d.";
  if (item.publishedDate) {
    const d = new Date(item.publishedDate);
    if (!Number.isNaN(d.getTime())) year = String(d.getFullYear());
  }
  if (item.author) {
    const split = splitPersonName(item.author);
    return `(${split ? split.last : item.author}, ${year})`;
  }
  return `("${shortTitleOf(item.title)}," ${year})`;
}

function shortTitleOf(title: string): string {
  return title.length > 40 ? `${title.slice(0, 37)}...` : title;
}

/**
 * MLA parenthetical in-text citation — "(Smith)" or, without an author, a
 * short quoted title. Unlike APA/Chicago author-date, MLA in-text never
 * includes the year (that's what the works-cited entry is for) — a page
 * number would normally go here too, but these are web sources with none.
 */
export function formatInTextMLA(item: CitableItem): string {
  if (item.author) {
    const split = splitPersonName(item.author);
    return `(${split ? split.last : item.author})`;
  }
  return `("${shortTitleOf(item.title)}")`;
}

/**
 * Chicago author-date in-text citation — "(Smith 2024)", with no comma
 * between name and year (that's the detail that distinguishes it from
 * APA/Harvard's "(Smith, 2024)").
 */
export function formatInTextChicago(item: CitableItem): string {
  let year = "n.d.";
  if (item.publishedDate) {
    const d = new Date(item.publishedDate);
    if (!Number.isNaN(d.getTime())) year = String(d.getFullYear());
  }
  if (item.author) {
    const split = splitPersonName(item.author);
    return `(${split ? split.last : item.author} ${year})`;
  }
  return `("${shortTitleOf(item.title)}," ${year})`;
}

/** Harvard's in-text form is the same "(Author, Year)" shape as APA's. */
export const formatInTextHarvard = formatInTextAPA;

export function siteLabel(item: Pick<CitableItem, "siteName" | "url">): string {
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
 * Splits a scraped author string into a last name + given names, but only
 * when it looks like a single individual person's name (2-4 words, no
 * organizational markers) — otherwise returns null, since guessing wrong
 * on an org byline looks worse than leaving it alone.
 */
function splitPersonName(author: string): { last: string; given: string[] } | null {
  const words = author.trim().split(/\s+/).filter(Boolean);
  const stripped = words.filter((w) => !NAME_PREFIXES.has(w.replace(/\.$/, "").toLowerCase()));
  const withoutSuffix = stripped.filter((w) => !NAME_SUFFIXES.has(w.replace(/\.$/, "").toLowerCase()));

  if (withoutSuffix.length < 2 || withoutSuffix.length > 4 || ORG_HINTS.test(author)) {
    return null;
  }
  const last = withoutSuffix[withoutSuffix.length - 1];
  return {
    last: last.charAt(0).toUpperCase() + last.slice(1),
    given: withoutSuffix.slice(0, -1),
  };
}

/** "Last, F. M." — used by APA, which inverts to initials only. */
function invertAuthorNameAPA(author: string): string {
  const split = splitPersonName(author);
  if (!split) return author;
  const initials = split.given.map((w) => `${w.charAt(0).toUpperCase()}.`).join(" ");
  // Ends in a period already (from the last initial) — the caller appends
  // its own trailing "." after every part, so don't double it up here.
  return `${split.last}, ${initials}`;
}

/** "Last, First Middle" — used by MLA, which keeps full given names. */
function invertAuthorNameMLA(author: string): string {
  const split = splitPersonName(author);
  if (!split) return author;
  return `${split.last}, ${split.given.join(" ")}`;
}

/**
 * Sort key for alphabetizing a reference list: the author's last name when
 * it's an invertible individual name, the raw author string for org
 * authors, or the title (stripped of a leading "a/an/the") when there's no
 * author at all — matching standard reference-list alphabetization.
 */
export function getReferenceSortKey(item: CitableItem): string {
  if (item.author) {
    const split = splitPersonName(item.author);
    return (split ? split.last : item.author).toLowerCase();
  }
  return item.title.replace(/^(a|an|the)\s+/i, "").toLowerCase();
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

const MLA_LOWERCASE_WORDS = new Set([
  "a", "an", "the",
  "and", "but", "or", "nor", "for", "so", "yet",
  "as", "at", "by", "in", "of", "on", "to", "up", "via", "per",
  "with", "from", "into", "onto", "over", "under", "upon",
]);

/**
 * MLA title case: lowercases articles/conjunctions/prepositions unless
 * they open/close the title or start a subtitle after a colon, pipe, or
 * question mark. Everything else is left exactly as scraped — most page
 * titles already arrive close to correctly title-cased, so this only
 * nudges the words MLA specifically requires, rather than re-deriving
 * the whole title.
 */
function toTitleCaseMLA(title: string): string {
  const words = title.split(" ");
  let mustCapitalize = true; // first word is always capitalized
  return words
    .map((word, i) => {
      if (word.length === 0) return word;
      const isEdge = mustCapitalize || i === words.length - 1;
      const startsNewClause = /[:|?]$/.test(word);
      if (/[A-Z]/.test(word.slice(1))) {
        mustCapitalize = startsNewClause;
        return word; // stylized/acronym, leave alone
      }
      const bare = word.toLowerCase().replace(/^[("']+/, "").replace(/["').,;:!?|]+$/, "");
      let out: string;
      if (isEdge) {
        out = word.charAt(0).toUpperCase() + word.slice(1);
      } else if (MLA_LOWERCASE_WORDS.has(bare)) {
        out = word.charAt(0).toLowerCase() + word.slice(1);
      } else {
        out = word;
      }
      mustCapitalize = startsNewClause;
      return out;
    })
    .join(" ");
}

const MLA_MONTHS = ["Jan.", "Feb.", "Mar.", "Apr.", "May", "June", "July", "Aug.", "Sept.", "Oct.", "Nov.", "Dec."];

function formatMLADate(d: Date): string {
  return `${d.getDate()} ${MLA_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatCitationMLA(item: CitableItem): string {
  const site = siteLabel(item);
  const title = toTitleCaseMLA(item.title);
  const urlNoScheme = item.url.replace(/^https?:\/\//, "");

  let publishedStr: string | null = null;
  if (item.publishedDate) {
    const d = new Date(item.publishedDate);
    if (!Number.isNaN(d.getTime())) publishedStr = formatMLADate(d);
  }

  const parts: string[] = [];
  if (item.author) {
    // Last, First. "Title." Site Name, Day Month Year, URL.
    const authorPart = invertAuthorNameMLA(item.author);
    parts.push(authorPart.endsWith(".") ? authorPart : `${authorPart}.`);
  }
  parts.push(`"${title}."`, `${site},`);
  if (publishedStr) {
    parts.push(`${publishedStr},`, `${urlNoScheme}.`);
  } else {
    // No known publish date: cite the access date instead, MLA-style.
    const accessed = formatMLADate(new Date(item.createdAt));
    parts.push(`${urlNoScheme}.`, `Accessed ${accessed}.`);
  }
  return parts.join(" ");
}

function formatChicagoDate(d: Date): string {
  const month = d.toLocaleDateString(undefined, { month: "long" });
  return `${month} ${d.getDate()}, ${d.getFullYear()}`;
}

/**
 * Chicago author-date reference-list entry. Uses the same headline-style
 * title casing as MLA (Chicago's own convention matches it) and full given
 * names (not initials) like MLA, but leads with a bare year after the
 * author the way APA does.
 */
export function formatCitationChicago(item: CitableItem): string {
  const site = siteLabel(item);
  const title = toTitleCaseMLA(item.title);

  let year = "n.d.";
  let fullDate: string | null = null;
  if (item.publishedDate) {
    const d = new Date(item.publishedDate);
    if (!Number.isNaN(d.getTime())) {
      year = String(d.getFullYear());
      fullDate = formatChicagoDate(d);
    }
  }

  const yearPart = year.endsWith(".") ? year : `${year}.`;
  const parts: string[] = [];
  if (item.author) {
    // Last, First. Year. "Title." Site Name. Month Day, Year. URL.
    const authorPart = invertAuthorNameMLA(item.author);
    parts.push(authorPart.endsWith(".") ? authorPart : `${authorPart}.`, yearPart, `"${title}."`);
  } else {
    // No author: the title takes the author position, so it isn't repeated.
    parts.push(`"${title}."`, yearPart);
  }
  parts.push(`${site}.`);
  if (fullDate) {
    parts.push(`${fullDate}.`);
  } else {
    parts.push(`Accessed ${formatChicagoDate(new Date(item.createdAt))}.`);
  }
  parts.push(`${item.url}.`);
  return parts.join(" ");
}

function formatHarvardDate(d: Date): string {
  const month = d.toLocaleDateString(undefined, { month: "long" });
  return `${d.getDate()} ${month} ${d.getFullYear()}`;
}

/**
 * Harvard (Cite Them Right convention) reference-list entry: initials like
 * APA, sentence-case title like APA, but its own "(Year) Title. Available
 * at: URL (Accessed: Date)." shape — and Harvard always includes an access
 * date, unlike APA/MLA which only fall back to it when there's no known
 * publish date.
 */
export function formatCitationHarvard(item: CitableItem): string {
  const title = toSentenceCaseAPA(item.title);
  const accessed = formatHarvardDate(new Date(item.createdAt));

  let year = "n.d.";
  if (item.publishedDate) {
    const d = new Date(item.publishedDate);
    if (!Number.isNaN(d.getTime())) year = String(d.getFullYear());
  }

  const parts: string[] = [];
  if (item.author) {
    // Last, F. (Year) Title. Available at: URL (Accessed: Day Month Year).
    const authorPart = invertAuthorNameAPA(item.author);
    parts.push(authorPart.endsWith(".") ? authorPart : `${authorPart}.`, `(${year})`, `${title}.`);
  } else {
    parts.push(`${title}.`, `(${year})`);
  }
  parts.push(`Available at: ${item.url}`, `(Accessed: ${accessed}).`);
  return parts.join(" ");
}
