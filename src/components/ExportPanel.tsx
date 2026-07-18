"use client";

import { useEffect, useState } from "react";
import { CITATION_STYLES, type CitationStyle } from "@/lib/citationStyles";
import type { StashCollection } from "@/lib/types";

const FORMATS = [
  { value: "xlsx", label: "Excel (.xlsx)" },
  { value: "ai-prompt", label: "AI Prompt (.txt)" },
  { value: "pdf", label: "PDF" },
  { value: "reference-list", label: "Reference List (PDF)" },
  { value: "bibtex", label: "BibTeX (.bib)" },
  { value: "ris", label: "RIS (.ris)" },
] as const;

type Format = (typeof FORMATS)[number]["value"];

export default function ExportPanel({
  collections,
  defaultCitationStyle,
}: {
  collections: StashCollection[];
  defaultCitationStyle: CitationStyle;
}) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<Format>("xlsx");
  const [scope, setScope] = useState<string>("__all__");
  const [citationStyle, setCitationStyle] = useState<CitationStyle>(defaultCitationStyle);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Follows the site-wide "Cite as" setting until the user overrides it for
  // this one export via the select below.
  useEffect(() => {
    setCitationStyle(defaultCitationStyle);
  }, [defaultCitationStyle]);

  async function handleExport() {
    setDownloading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ format });
      if (scope !== "__all__") params.set("collectionId", scope);
      if (format === "reference-list") params.set("style", citationStyle);
      const res = await fetch(`/api/export?${params.toString()}`);
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || "Export failed");
      }
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match?.[1] || "stash-export";

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="self-start text-sm font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
      >
        {open ? "Hide export" : "Export ↓"}
      </button>

      {open && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-black/[.08] bg-white p-3 dark:border-white/[.12] dark:bg-zinc-900">
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as Format)}
            className="rounded-lg border border-black/[.1] bg-white px-2 py-1.5 text-sm dark:border-white/[.15] dark:bg-zinc-800 dark:text-zinc-50"
          >
            {FORMATS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>

          <select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            className="rounded-lg border border-black/[.1] bg-white px-2 py-1.5 text-sm dark:border-white/[.15] dark:bg-zinc-800 dark:text-zinc-50"
          >
            <option value="__all__">All items</option>
            {collections.map((collection) => (
              <option key={collection.id} value={String(collection.id)}>
                In collection: {collection.name}
              </option>
            ))}
          </select>

          {format === "reference-list" && (
            <select
              value={citationStyle}
              onChange={(e) => setCitationStyle(e.target.value as CitationStyle)}
              className="rounded-lg border border-black/[.1] bg-white px-2 py-1.5 text-sm dark:border-white/[.15] dark:bg-zinc-800 dark:text-zinc-50"
            >
              {CITATION_STYLES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={handleExport}
            disabled={downloading}
            className="rounded-lg bg-zinc-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            {downloading ? "Exporting…" : "Download"}
          </button>

          {error && <span className="text-xs text-red-600 dark:text-red-400">{error}</span>}
        </div>
      )}
    </div>
  );
}
