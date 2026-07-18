"use client";

import { useState } from "react";

const FEATURES = [
  {
    title: "Save anything, instantly",
    body: "Drop in a URL and Stash pulls the title, author, site, and date automatically — no manual tagging required to get started.",
  },
  {
    title: "Organize like a researcher",
    body: "Collections, categories, and freeform notes on every item — the filing system Zotero users expect, not just a flat list of links.",
  },
  {
    title: "Real citations, one click",
    body: "Export APA, MLA, Chicago, Harvard, BibTeX, or RIS — for one item or a whole collection. Actual bibliography output, not a guess.",
  },
  {
    title: "Built for your AI, not just your browser",
    body: "Stash runs as an MCP server. Claude, ChatGPT, or any MCP-compatible assistant can search, save, file, and cite from your library directly — as part of a conversation, not a separate app you have to tab over to.",
  },
];

export default function WaitlistLanding() {
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "done" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("submitting");
    setErrorMessage(null);
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, note }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMessage(data?.error || "Something went wrong. Try again.");
        setStatus("error");
        return;
      }
      setStatus("done");
    } catch {
      setErrorMessage("Couldn't reach the server. Try again.");
      setStatus("error");
    }
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-16 px-6 py-20 sm:py-28">
      <section className="flex flex-col gap-5 text-center">
        <span className="mx-auto rounded-full border border-teal-600/30 bg-teal-600/10 px-3 py-1 text-xs font-medium tracking-wide text-teal-700 uppercase dark:text-teal-400">
          Early access
        </span>
        <h1 className="text-4xl font-semibold tracking-tight text-zinc-900 sm:text-5xl dark:text-zinc-50">
          Your reading library, wired straight into your AI.
        </h1>
        <p className="text-lg text-zinc-600 dark:text-zinc-400">
          Stash saves what you read, files it, and cites it — Pocket-style capture with Zotero-grade
          references. And unlike either one, your AI assistant can search, save, and cite from it directly,
          because Stash speaks MCP natively.
        </p>
      </section>

      <section className="grid gap-6 sm:grid-cols-2">
        {FEATURES.map((f) => (
          <div
            key={f.title}
            className="rounded-xl border border-zinc-200 bg-zinc-50 p-5 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <h2 className="mb-1.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">{f.title}</h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{f.body}</p>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8 dark:border-zinc-800 dark:bg-zinc-950">
        {status === "done" ? (
          <div className="py-4 text-center">
            <p className="text-base font-medium text-zinc-900 dark:text-zinc-100">You&apos;re on the list.</p>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              We&apos;ll reach out at {email} when early access opens.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">Get early access</h2>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                Stash is a personal project today, used daily by the person building it. We&apos;re gauging
                interest before opening it up to more than one person — join the list and we&apos;ll tell you
                when that happens.
              </p>
            </div>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 outline-none focus:border-teal-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional — what would you use this for? (research, journalism, general reading...)"
              rows={2}
              className="resize-none rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 outline-none focus:border-teal-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
            {status === "error" && errorMessage && (
              <p className="text-sm text-red-700 dark:text-red-400">{errorMessage}</p>
            )}
            <button
              type="submit"
              disabled={status === "submitting"}
              className="rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-teal-500 disabled:opacity-60"
            >
              {status === "submitting" ? "Joining…" : "Join the waitlist"}
            </button>
          </form>
        )}
      </section>

      <footer className="text-center text-xs text-zinc-400 dark:text-zinc-600">
        No spam — just one email when early access opens.
      </footer>
    </main>
  );
}
