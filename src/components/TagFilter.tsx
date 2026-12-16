"use client";

import { useState } from "react";

export interface TagCount {
  tag: string;
  count: number;
}

/**
 * Searchable tag filter — a typeahead instead of dumping every tag as a pill,
 * since tags have no cap this time and the vocabulary can grow unbounded.
 */
export default function TagFilter({
  allTags,
  activeTag,
  onSelect,
}: {
  allTags: TagCount[];
  activeTag: string | null;
  onSelect: (tag: string | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const suggestions = allTags
    .filter((t) => t.tag.includes(query.trim().toLowerCase()))
    .slice(0, 8);

  if (activeTag) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white dark:bg-teal-600">
        # {activeTag}
        <button
          type="button"
          onClick={() => onSelect(null)}
          aria-label={`Clear tag filter ${activeTag}`}
          className="text-white/70 hover:text-white"
        >
          ×
        </button>
      </span>
    );
  }

  if (allTags.length === 0) return null;

  return (
    <div className="relative">
      <input
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setQuery("");
            setOpen(false);
          }
        }}
        placeholder="Search tags…"
        className="w-36 rounded-full border border-dashed border-zinc-300 bg-transparent px-2.5 py-1 text-xs text-zinc-600 outline-none focus:border-teal-400 dark:border-zinc-700 dark:text-zinc-300"
      />
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full z-20 mt-1 flex max-h-56 w-44 flex-col gap-0.5 overflow-y-auto rounded-lg border border-black/[.08] bg-white p-1.5 shadow-md dark:border-white/[.12] dark:bg-zinc-800">
            {suggestions.length === 0 ? (
              <p className="px-2 py-1 text-xs text-zinc-400">No matching tags</p>
            ) : (
              suggestions.map((t) => (
                <button
                  key={t.tag}
                  type="button"
                  onClick={() => {
                    onSelect(t.tag);
                    setQuery("");
                    setOpen(false);
                  }}
                  className="flex items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  <span className="truncate"># {t.tag}</span>
                  <span className="tabular-nums text-zinc-400">{t.count}</span>
                </button>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
