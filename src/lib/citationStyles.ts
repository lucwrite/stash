import {
  formatCitationAPA,
  formatCitationChicago,
  formatCitationHarvard,
  formatCitationMLA,
  formatInTextAPA,
  formatInTextChicago,
  formatInTextHarvard,
  formatInTextMLA,
} from "@/lib/citation";

export type CitationStyle = "apa" | "mla" | "chicago" | "harvard";

export const CITATION_STYLES: { value: CitationStyle; label: string }[] = [
  { value: "apa", label: "APA" },
  { value: "mla", label: "MLA" },
  { value: "chicago", label: "Chicago" },
  { value: "harvard", label: "Harvard" },
];

export const CITATION_STYLE_LABELS: Record<CitationStyle, string> = Object.fromEntries(
  CITATION_STYLES.map((s) => [s.value, s.label])
) as Record<CitationStyle, string>;

/** Pure string formatting, no server-only deps — safe to import from client components. */
export const CITATION_FORMATTERS: Record<CitationStyle, (item: Parameters<typeof formatCitationAPA>[0]) => string> = {
  apa: formatCitationAPA,
  mla: formatCitationMLA,
  chicago: formatCitationChicago,
  harvard: formatCitationHarvard,
};

/** The short parenthetical form, in the same four styles. */
export const IN_TEXT_FORMATTERS: Record<CitationStyle, (item: Parameters<typeof formatInTextAPA>[0]) => string> = {
  apa: formatInTextAPA,
  mla: formatInTextMLA,
  chicago: formatInTextChicago,
  harvard: formatInTextHarvard,
};

export const CITATION_STYLE_STORAGE_KEY = "stash:citationStyle";

export function isCitationStyle(value: unknown): value is CitationStyle {
  return typeof value === "string" && CITATION_STYLES.some((s) => s.value === value);
}
