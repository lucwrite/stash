"use client";

import { useEffect, useMemo, useState } from "react";
import type { StashItem } from "@/lib/types";
import { CATEGORIES, type Category } from "@/lib/categories";
import ItemCard from "@/components/ItemCard";
import ExportPanel from "@/components/ExportPanel";

export default function StashApp() {
  const [items, setItems] = useState<StashItem[] | null>(null);
  const [url, setUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<Category | null>(null);

  useEffect(() => {
    fetch("/api/items")
      .then((res) => res.json())
      .then((data) => setItems(data))
      .catch(() => setError("Couldn't load your stash. Try refreshing."));
  }, []);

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

  async function handleTagsChange(id: number, tags: string[]) {
    setItems((prev) =>
      prev ? prev.map((it) => (it.id === id ? { ...it, tags } : it)) : prev
    );
    try {
      const res = await fetch(`/api/items/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tags }),
      });
      if (!res.ok) throw new Error("Failed to update tags");
      const data = await res.json();
      // Server is the source of truth for the tag cap — sync back in case
      // any requested tag got dropped for exceeding the 10-tag vocabulary.
      setItems((prev) => (prev ? prev.map((it) => (it.id === id ? { ...it, tags: data.tags } : it)) : prev));
      if (data.tagsDropped?.length > 0) {
        setError(
          `Tag limit reached (10 total) — "${data.tagsDropped.join('", "')}" wasn't added. Reuse an existing tag or remove one first.`
        );
      }
    } catch {
      setError("Couldn't update tags — refresh and try again.");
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

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items ?? []) {
      for (const tag of item.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([tag]) => tag);
  }, [items]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<Category, number>(CATEGORIES.map((c) => [c, 0]));
    for (const item of items ?? []) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return counts;
  }, [items]);

  const filtered = useMemo(() => {
    if (!items) return [];
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (activeCategory && item.category !== activeCategory) return false;
      if (activeTag && !item.tags.includes(activeTag)) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description?.toLowerCase().includes(q) ||
        item.siteName?.toLowerCase().includes(q) ||
        item.tags.some((t) => t.includes(q))
      );
    });
  }, [items, search, activeTag, activeCategory]);

  return (
    <div className="mx-auto flex min-h-full w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Stash
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Save anything you find. Tag it. Find it later.
        </p>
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
          <ExportPanel tags={allTags} />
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
          {allTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setActiveTag(null)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                  activeTag === null
                    ? "bg-zinc-900 text-white dark:bg-teal-600"
                    : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300"
                }`}
              >
                All
              </button>
              {allTags.map((tag) => (
                <button
                  key={tag}
                  onClick={() => setActiveTag(tag === activeTag ? null : tag)}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                    activeTag === tag
                      ? "bg-zinc-900 text-white dark:bg-teal-600"
                      : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300"
                  }`}
                >
                  {tag}
                </button>
              ))}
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
          <p className="text-sm">Try a different search or tag.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              onTagsChange={handleTagsChange}
              onTitleChange={handleTitleChange}
              onCategoryChange={handleCategoryChange}
              onDelete={handleDelete}
              onTagClick={(tag) => setActiveTag(tag === activeTag ? null : tag)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
