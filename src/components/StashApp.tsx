"use client";

import { useEffect, useMemo, useState } from "react";
import type { StashCollection, StashItem } from "@/lib/types";
import { CATEGORIES, type Category } from "@/lib/categories";
import { CITATION_STYLES, CITATION_STYLE_STORAGE_KEY, isCitationStyle, type CitationStyle } from "@/lib/citationStyles";
import ItemCard from "@/components/ItemCard";
import ExportPanel from "@/components/ExportPanel";
import TagFilter from "@/components/TagFilter";

export default function StashApp() {
  const [items, setItems] = useState<StashItem[] | null>(null);
  const [collections, setCollections] = useState<StashCollection[]>([]);
  const [url, setUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<Category | null>(null);
  const [activeCollection, setActiveCollection] = useState<number | null>(null);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [addingCollection, setAddingCollection] = useState(false);
  const [collectionDraft, setCollectionDraft] = useState("");
  // Site-wide citation style — applies to every item's one-click "Cite" copy
  // and defaults the Reference List export's style, so there's one setting
  // instead of picking a style per item. Kept in localStorage (this app has
  // no accounts/sessions, so there's nowhere server-side to hang a
  // per-user setting on).
  const [citationStyle, setCitationStyle] = useState<CitationStyle>("apa");

  useEffect(() => {
    const stored = window.localStorage.getItem(CITATION_STYLE_STORAGE_KEY);
    if (isCitationStyle(stored)) setCitationStyle(stored);
  }, []);

  function changeCitationStyle(style: CitationStyle) {
    setCitationStyle(style);
    window.localStorage.setItem(CITATION_STYLE_STORAGE_KEY, style);
  }

  useEffect(() => {
    fetch("/api/items")
      .then((res) => res.json())
      .then((data) => setItems(data))
      .catch(() => setError("Couldn't load your stash. Try refreshing."));
    fetch("/api/collections")
      .then((res) => res.json())
      .then((data) => setCollections(data))
      .catch(() => {});
  }, []);

  async function handleCreateCollection(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    try {
      const res = await fetch("/api/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Couldn't create collection");
      setCollections((prev) => (prev.some((c) => c.id === data.id) ? prev : [...prev, data].sort((a, b) => a.name.localeCompare(b.name))));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create collection");
    }
  }

  async function handleDeleteCollection(id: number) {
    const collection = collections.find((c) => c.id === id);
    if (!collection) return;
    if (!confirm(`Delete the "${collection.name}" collection? Items stay in your stash.`)) return;
    const previousCollections = collections;
    const previousItems = items;
    setCollections((prev) => prev.filter((c) => c.id !== id));
    setItems((prev) => (prev ? prev.map((it) => ({ ...it, collectionIds: it.collectionIds.filter((c) => c !== id) })) : prev));
    if (activeCollection === id) setActiveCollection(null);
    try {
      const res = await fetch(`/api/collections/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete collection");
    } catch {
      setError("Couldn't delete that collection — restoring it.");
      setCollections(previousCollections);
      setItems(previousItems ?? null);
    }
  }

  async function handleCollectionsChange(itemId: number, collectionIds: number[]) {
    const previous = items;
    setItems((prev) => (prev ? prev.map((it) => (it.id === itemId ? { ...it, collectionIds } : it)) : prev));
    try {
      const res = await fetch(`/api/items/${itemId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collectionIds }),
      });
      if (!res.ok) throw new Error("Failed to update collections");
    } catch {
      setError("Couldn't update collections — refresh and try again.");
      setItems(previous ?? null);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Couldn't save that link");
      setItems((prev) => [data, ...(prev ?? [])]);
      setUrl("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that link");
    } finally {
      setSaving(false);
    }
  }

  async function handleCategoryChange(id: number, category: Category) {
    const previous = items;
    setItems((prev) =>
      prev ? prev.map((it) => (it.id === id ? { ...it, category } : it)) : prev
    );
    try {
      const res = await fetch(`/api/items/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category }),
      });
      if (!res.ok) throw new Error("Failed to update category");
    } catch {
      setError("Couldn't update the category — reverting.");
      setItems(previous ?? null);
    }
  }

  async function handleTitleChange(id: number, title: string) {
    const previous = items;
    setItems((prev) =>
      prev ? prev.map((it) => (it.id === id ? { ...it, title } : it)) : prev
    );
    try {
      const res = await fetch(`/api/items/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      if (!res.ok) throw new Error("Failed to update title");
    } catch {
      setError("Couldn't update the title — reverting.");
      setItems(previous ?? null);
    }
  }

  async function handleNotesChange(id: number, notes: string) {
    const previous = items;
    setItems((prev) => (prev ? prev.map((it) => (it.id === id ? { ...it, notes: notes || null } : it)) : prev));
    try {
      const res = await fetch(`/api/items/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes }),
      });
      if (!res.ok) throw new Error("Failed to update notes");
    } catch {
      setError("Couldn't save that note — reverting.");
      setItems(previous ?? null);
    }
  }

  async function handleTagsChange(id: number, tags: string[]) {
    const previous = items;
    setItems((prev) => (prev ? prev.map((it) => (it.id === id ? { ...it, tags } : it)) : prev));
    try {
      const res = await fetch(`/api/items/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tags }),
      });
      if (!res.ok) throw new Error("Failed to update tags");
    } catch {
      setError("Couldn't update tags — reverting.");
      setItems(previous ?? null);
    }
  }

  function handleTagClick(tag: string) {
    setActiveTag((prev) => (prev === tag ? null : tag));
  }

  async function handleDelete(id: number) {
    const previous = items;
    setItems((prev) => (prev ? prev.filter((it) => it.id !== id) : prev));
    try {
      const res = await fetch(`/api/items/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete");
    } catch {
      setError("Couldn't delete that item — restoring it.");
      setItems(previous ?? null);
    }
  }

  const categoryCounts = useMemo(() => {
    const counts = new Map<Category, number>(CATEGORIES.map((c) => [c, 0]));
    for (const item of items ?? []) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return counts;
  }, [items]);

  // Derived from `items` rather than hand-maintained, so it's correct by
  // construction after every add/remove/delete — no bookkeeping to keep in
  // sync in each mutation handler.
  const collectionsWithCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const item of items ?? []) {
      for (const cid of item.collectionIds) counts.set(cid, (counts.get(cid) ?? 0) + 1);
    }
    return collections.map((c) => ({ ...c, itemCount: counts.get(c.id) ?? 0 }));
  }, [collections, items]);

  // Frequency-sorted, derived from `items` rather than hand-maintained —
  // powers the searchable tag filter's suggestions.
  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items ?? []) {
      for (const tag of item.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }, [items]);

  const filtered = useMemo(() => {
    if (!items) return [];
    const q = search.trim().toLowerCase();
    const collectionNameById = new Map(collections.map((c) => [c.id, c.name.toLowerCase()]));
    return items.filter((item) => {
      if (activeCategory && item.category !== activeCategory) return false;
      if (activeCollection && !item.collectionIds.includes(activeCollection)) return false;
      if (activeTag && !item.tags.includes(activeTag)) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description?.toLowerCase().includes(q) ||
        item.siteName?.toLowerCase().includes(q) ||
        item.notes?.toLowerCase().includes(q) ||
        item.tags.some((t) => t.includes(q)) ||
        item.collectionIds.some((cid) => collectionNameById.get(cid)?.includes(q))
      );
    });
  }, [items, search, activeCategory, activeCollection, activeTag, collections]);

  return (
    <div className="mx-auto flex min-h-full w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Stash
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Save anything you find. File it. Find it later.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-medium text-zinc-400 dark:text-zinc-500">Cite as</span>
          <div className="flex gap-0.5 rounded-full bg-zinc-100 p-0.5 dark:bg-zinc-800">
            {CITATION_STYLES.map((style) => (
              <button
                key={style.value}
                type="button"
                onClick={() => changeCitationStyle(style.value)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                  citationStyle === style.value
                    ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-zinc-50"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                {style.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <form onSubmit={handleSave} className="flex gap-2">
        <input
          type="url"
          required
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Paste a link to save…"
          className="flex-1 rounded-xl border border-black/[.1] bg-white px-4 py-2.5 text-sm outline-none focus:border-teal-500 dark:border-white/[.15] dark:bg-zinc-900 dark:text-zinc-50"
        />
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-zinc-700 disabled:opacity-50 dark:bg-teal-600 dark:hover:bg-teal-500"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </form>

      {error && (
        <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">
          {error}
        </div>
      )}

      {items && items.length > 0 && (
        <div className="flex flex-col gap-3">
          <ExportPanel collections={collections} defaultCitationStyle={citationStyle} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search your stash…"
            className="w-full max-w-sm rounded-lg border border-black/[.1] bg-white px-3 py-1.5 text-sm outline-none focus:border-teal-500 dark:border-white/[.15] dark:bg-zinc-900 dark:text-zinc-50"
          />
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setActiveCategory(null)}
              className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                activeCategory === null
                  ? "bg-zinc-900 text-white dark:bg-teal-600"
                  : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300"
              }`}
            >
              All <span className="tabular-nums">({items.length})</span>
            </button>
            {CATEGORIES.map((category) => (
              <button
                key={category}
                onClick={() => setActiveCategory(category === activeCategory ? null : category)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                  activeCategory === category
                    ? "bg-zinc-900 text-white dark:bg-teal-600"
                    : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300"
                }`}
              >
                {category} <span className="tabular-nums">({categoryCounts.get(category) ?? 0})</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {collectionsWithCounts.length > 0 && (
              <button
                onClick={() => setActiveCollection(null)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                  activeCollection === null
                    ? "bg-zinc-900 text-white dark:bg-teal-600"
                    : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300"
                }`}
              >
                All collections
              </button>
            )}
            {collectionsWithCounts.map((collection) => (
              <span
                key={collection.id}
                className={`group/coll inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                  activeCollection === collection.id
                    ? "bg-zinc-900 text-white dark:bg-teal-600"
                    : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300"
                }`}
              >
                <button onClick={() => setActiveCollection(collection.id === activeCollection ? null : collection.id)}>
                  📁 {collection.name} <span className="tabular-nums">({collection.itemCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteCollection(collection.id)}
                  aria-label={`Delete collection ${collection.name}`}
                  className="hidden text-current opacity-60 hover:opacity-100 group-hover/coll:inline"
                >
                  ×
                </button>
              </span>
            ))}
            {addingCollection ? (
              <input
                autoFocus
                value={collectionDraft}
                onChange={(e) => setCollectionDraft(e.target.value)}
                onBlur={() => {
                  if (collectionDraft.trim()) handleCreateCollection(collectionDraft);
                  setCollectionDraft("");
                  setAddingCollection(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (collectionDraft.trim()) handleCreateCollection(collectionDraft);
                    setCollectionDraft("");
                    setAddingCollection(false);
                  } else if (e.key === "Escape") {
                    setCollectionDraft("");
                    setAddingCollection(false);
                  }
                }}
                placeholder="Collection name"
                className="w-32 rounded-full border border-teal-300 bg-transparent px-2.5 py-1 text-xs outline-none dark:border-teal-700"
              />
            ) : (
              <button
                type="button"
                onClick={() => setAddingCollection(true)}
                className="rounded-full border border-dashed border-zinc-300 px-2.5 py-1 text-xs text-zinc-500 hover:border-zinc-400 hover:text-zinc-700 dark:border-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-200"
              >
                + New collection
              </button>
            )}
          </div>
          {(allTags.length > 0 || activeTag) && (
            <div className="flex flex-wrap items-center gap-1.5">
              <TagFilter allTags={allTags} activeTag={activeTag} onSelect={setActiveTag} />
            </div>
          )}
        </div>
      )}

      {items === null ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="aspect-[4/5] animate-pulse rounded-2xl bg-zinc-100 dark:bg-zinc-800"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-20 text-center text-zinc-400">
          <p className="text-lg font-medium">Your stash is empty</p>
          <p className="text-sm">Paste a link above to save your first article.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-20 text-center text-zinc-400">
          <p className="text-lg font-medium">No matches</p>
          <p className="text-sm">Try a different search or filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              collections={collections}
              citationStyle={citationStyle}
              onTitleChange={handleTitleChange}
              onCategoryChange={handleCategoryChange}
              onTagsChange={handleTagsChange}
              onTagClick={handleTagClick}
              onNotesChange={handleNotesChange}
              onCollectionsChange={handleCollectionsChange}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}
