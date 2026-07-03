"use client";

import { useState } from "react";
import type { StashItem } from "@/lib/types";
import { formatCitation } from "@/lib/citation";

function formatSavedDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function initial(item: StashItem): string {
  const source = item.siteName || item.title || "?";
  return source.trim().charAt(0).toUpperCase() || "?";
}

export default function ItemCard({
  item,
  onTagsChange,
  onDelete,
  onTagClick,
}: {
  item: StashItem;
  onTagsChange: (id: number, tags: string[]) => void;
  onDelete: (id: number) => void;
  onTagClick: (tag: string) => void;
}) {
  const [tagDraft, setTagDraft] = useState("");
  const [addingTag, setAddingTag] = useState(false);
  const [copied, setCopied] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [savingTags, setSavingTags] = useState(false);

  async function commitTags(next: string[]) {
    setSavingTags(true);
    try {
      onTagsChange(item.id, next);
    } finally {
      setSavingTags(false);
    }
  }

  function addTag() {
    const value = tagDraft.trim().toLowerCase();
    setTagDraft("");
    setAddingTag(false);
    if (!value || item.tags.includes(value)) return;
    commitTags([...item.tags, value]);
  }

  function removeTag(tag: string) {
    commitTags(item.tags.filter((t) => t !== tag));
  }

  async function copyCitation() {
    await navigator.clipboard.writeText(formatCitation(item));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function handleDelete() {
    if (!confirm(`Remove "${item.title}" from your stash?`)) return;
    setDeleting(true);
    onDelete(item.id);
  }

  const hostname = (() => {
    try {
      return new URL(item.url).hostname.replace(/^www\./, "");
    } catch {
      return item.url;
    }
  })();

  return (
    <article
      className={`group flex flex-col overflow-hidden rounded-2xl border border-black/[.08] bg-white shadow-sm transition-opacity dark:border-white/[.12] dark:bg-zinc-900 ${
        deleting ? "opacity-40" : ""
      }`}
    >
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        className="block aspect-video w-full overflow-hidden bg-gradient-to-br from-teal-400 to-indigo-500"
      >
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.imageUrl}
            alt=""
            className="h-full w-full object-cover transition-transform group-hover:scale-105"
            loading="lazy"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = "none";
            }}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-4xl font-semibold text-white/90">
            {initial(item)}
          </div>
        )}
      </a>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <a href={item.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
          <h3 className="line-clamp-2 font-semibold leading-snug text-zinc-900 dark:text-zinc-50">
            {item.title}
          </h3>
        </a>

        <div className="flex flex-wrap items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
          <span className="truncate">{item.siteName || hostname}</span>
          <span aria-hidden>·</span>
          <span>Saved {formatSavedDate(item.createdAt)}</span>
        </div>

        {item.description && (
          <p className="line-clamp-2 text-sm text-zinc-600 dark:text-zinc-400">
            {item.description}
          </p>
        )}

        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {item.tags.map((tag) => (
            <span
              key={tag}
              className="group/tag inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-700 dark:bg-teal-900/30 dark:text-teal-300"
            >
              <button
                type="button"
                onClick={() => onTagClick(tag)}
                className="hover:underline"
              >
                {tag}
              </button>
              <button
                type="button"
                onClick={() => removeTag(tag)}
                aria-label={`Remove tag ${tag}`}
                className="text-teal-400 hover:text-teal-700 dark:hover:text-teal-100"
                disabled={savingTags}
              >
                ×
              </button>
            </span>
          ))}

          {addingTag ? (
            <input
              autoFocus
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              onBlur={addTag}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addTag();
                } else if (e.key === "Escape") {
                  setTagDraft("");
                  setAddingTag(false);
                }
              }}
              placeholder="tag"
              className="w-16 rounded-full border border-teal-300 bg-transparent px-2 py-0.5 text-xs outline-none dark:border-teal-700"
            />
          ) : (
            <button
              type="button"
              onClick={() => setAddingTag(true)}
              className="rounded-full border border-dashed border-zinc-300 px-2 py-0.5 text-xs text-zinc-500 hover:border-zinc-400 hover:text-zinc-700 dark:border-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-200"
            >
              + tag
            </button>
          )}
        </div>

        <div className="mt-auto flex items-center gap-3 pt-3 text-xs">
          <button
            type="button"
            onClick={copyCitation}
            className="font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            {copied ? "Copied!" : "Cite"}
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="font-medium text-red-500 hover:text-red-700"
          >
            Delete
          </button>
        </div>
      </div>
    </article>
  );
}
