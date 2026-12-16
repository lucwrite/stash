"use client";

import { useState } from "react";
import type { StashCollection, StashItem } from "@/lib/types";
import { CATEGORIES, type Category } from "@/lib/categories";
import { CITATION_FORMATTERS, CITATION_STYLE_LABELS, IN_TEXT_FORMATTERS, type CitationStyle } from "@/lib/citationStyles";
import { detectArticleType } from "@/lib/articleType";
import ThumbnailFallback from "@/components/ThumbnailFallback";

function formatSavedDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function ItemCard({
  item,
  collections,
  citationStyle,
  onTitleChange,
  onCategoryChange,
  onTagsChange,
  onTagClick,
  onNotesChange,
  onCollectionsChange,
  onDelete,
}: {
  item: StashItem;
  collections: StashCollection[];
  citationStyle: CitationStyle;
  onTitleChange: (id: number, title: string) => void;
  onCategoryChange: (id: number, category: Category) => void;
  onTagsChange: (id: number, tags: string[]) => void;
  onTagClick: (tag: string) => void;
  onNotesChange: (id: number, notes: string) => void;
  onCollectionsChange: (id: number, collectionIds: number[]) => void;
  onDelete: (id: number) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(item.title);
  const [citeMenuOpen, setCiteMenuOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [notesDraft, setNotesDraft] = useState(item.notes ?? "");
  const [collectionsMenuOpen, setCollectionsMenuOpen] = useState(false);
  const [tagDraft, setTagDraft] = useState("");
  const [addingTag, setAddingTag] = useState(false);

  function addTag() {
    const value = tagDraft.trim().toLowerCase();
    setTagDraft("");
    setAddingTag(false);
    if (!value || item.tags.includes(value)) return;
    onTagsChange(item.id, [...item.tags, value]);
  }

  function removeTag(tag: string) {
    onTagsChange(item.id, item.tags.filter((t) => t !== tag));
  }

  function commitTitle() {
    const value = titleDraft.trim();
    setEditingTitle(false);
    if (!value || value === item.title) {
      setTitleDraft(item.title);
      return;
    }
    onTitleChange(item.id, value);
  }

  async function copyCitation(format: "reference" | "in-text") {
    const text =
      format === "in-text" ? IN_TEXT_FORMATTERS[citationStyle](item) : CITATION_FORMATTERS[citationStyle](item);
    await navigator.clipboard.writeText(text);
    setCiteMenuOpen(false);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function commitNotes() {
    const value = notesDraft.trim();
    if (value !== (item.notes ?? "")) onNotesChange(item.id, value);
  }

  function toggleCollection(collectionId: number) {
    const next = item.collectionIds.includes(collectionId)
      ? item.collectionIds.filter((id) => id !== collectionId)
      : [...item.collectionIds, collectionId];
    onCollectionsChange(item.id, next);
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
        className="block aspect-video w-full overflow-hidden"
      >
        {item.imageUrl && !imageFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.imageUrl}
            alt=""
            className="h-full w-full object-cover transition-transform group-hover:scale-105"
            loading="lazy"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <ThumbnailFallback type={detectArticleType(item)} />
        )}
      </a>

      <div className="flex flex-1 flex-col gap-2 p-4">
        {editingTitle ? (
          <input
            autoFocus
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitTitle();
              } else if (e.key === "Escape") {
                setTitleDraft(item.title);
                setEditingTitle(false);
              }
            }}
            className="w-full rounded-md border border-teal-300 bg-transparent px-1.5 py-0.5 -mx-1.5 font-semibold leading-snug text-zinc-900 outline-none dark:border-teal-700 dark:text-zinc-50"
          />
        ) : (
          <div className="flex items-start gap-1.5">
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="min-w-0 flex-1 hover:underline"
            >
              <h3 className="line-clamp-2 font-semibold leading-snug text-zinc-900 dark:text-zinc-50">
                {item.title}
              </h3>
            </a>
            <button
              type="button"
              onClick={() => {
                setTitleDraft(item.title);
                setEditingTitle(true);
              }}
              aria-label="Edit title"
              className="mt-0.5 shrink-0 text-zinc-400 hover:text-zinc-700 dark:text-zinc-500 dark:hover:text-zinc-200"
            >
              ✎
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
          <span className="truncate">{item.siteName || hostname}</span>
          <span aria-hidden>·</span>
          <span>Saved {formatSavedDate(item.createdAt)}</span>
        </div>

        <select
          value={item.category}
          onChange={(e) => onCategoryChange(item.id, e.target.value as Category)}
          className="w-fit rounded-full border-none bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-600 outline-none dark:bg-zinc-800 dark:text-zinc-300"
        >
          {CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>

        {item.description && (
          <p className="line-clamp-2 text-sm text-zinc-600 dark:text-zinc-400">
            {item.description}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          {item.tags.map((tag) => (
            <span
              key={tag}
              className="group/tag inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-700 dark:bg-teal-900/30 dark:text-teal-300"
            >
              <button type="button" onClick={() => onTagClick(tag)} className="hover:underline">
                {tag}
              </button>
              <button
                type="button"
                onClick={() => removeTag(tag)}
                aria-label={`Remove tag ${tag}`}
                className="text-teal-400 hover:text-teal-700 dark:hover:text-teal-100"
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
          <div className="relative">
            <button
              type="button"
              onClick={() => setCiteMenuOpen((v) => !v)}
              className="font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              {copied ? "Copied!" : "Cite"}
            </button>
            {citeMenuOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setCiteMenuOpen(false)} />
                <div className="absolute bottom-full left-0 z-20 mb-1 flex flex-col overflow-hidden rounded-lg border border-black/[.08] bg-white shadow-md dark:border-white/[.12] dark:bg-zinc-800">
                  <button
                    type="button"
                    onClick={() => copyCitation("reference")}
                    className="whitespace-nowrap px-3 py-1.5 text-left font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-700"
                  >
                    {CITATION_STYLE_LABELS[citationStyle]} Reference
                  </button>
                  <button
                    type="button"
                    onClick={() => copyCitation("in-text")}
                    className="whitespace-nowrap px-3 py-1.5 text-left font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-700"
                  >
                    In-text ({CITATION_STYLE_LABELS[citationStyle]})
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setNotesOpen((v) => !v)}
            className={`font-medium ${
              item.notes ? "text-teal-700 dark:text-teal-400" : "text-zinc-600 dark:text-zinc-400"
            } hover:text-zinc-900 dark:hover:text-zinc-100`}
          >
            {item.notes ? "Notes ●" : "+ Notes"}
          </button>

          {collections.length > 0 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setCollectionsMenuOpen((v) => !v)}
                className={`font-medium ${
                  item.collectionIds.length > 0 ? "text-teal-700 dark:text-teal-400" : "text-zinc-600 dark:text-zinc-400"
                } hover:text-zinc-900 dark:hover:text-zinc-100`}
              >
                📁 {item.collectionIds.length > 0 ? item.collectionIds.length : ""}
              </button>
              {collectionsMenuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setCollectionsMenuOpen(false)} />
                  <div className="absolute bottom-full left-0 z-20 mb-1 flex max-h-48 flex-col gap-0.5 overflow-y-auto rounded-lg border border-black/[.08] bg-white p-1.5 shadow-md dark:border-white/[.12] dark:bg-zinc-800">
                    {collections.map((collection) => (
                      <label
                        key={collection.id}
                        className="flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-md px-2 py-1 text-left font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-700"
                      >
                        <input
                          type="checkbox"
                          checked={item.collectionIds.includes(collection.id)}
                          onChange={() => toggleCollection(collection.id)}
                          className="w-auto accent-teal-600"
                        />
                        {collection.name}
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleDelete}
            className="ml-auto font-medium text-red-500 hover:text-red-700"
          >
            Delete
          </button>
        </div>

        {notesOpen && (
          <textarea
            autoFocus
            value={notesDraft}
            onChange={(e) => setNotesDraft(e.target.value)}
            onBlur={commitNotes}
            placeholder="Your notes on this source…"
            rows={3}
            className="w-full resize-none rounded-lg border border-black/[.1] bg-zinc-50 px-2.5 py-2 text-sm text-zinc-700 outline-none focus:border-teal-500 dark:border-white/[.15] dark:bg-zinc-800 dark:text-zinc-200"
          />
        )}
      </div>
    </article>
  );
}
