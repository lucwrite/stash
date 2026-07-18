import { describe, expect, it } from "vitest";
import { findRelated, scoreRelated, type RelatableItem } from "@/mcp/findRelated";

function item(overrides: Partial<RelatableItem> & Pick<RelatableItem, "id">): RelatableItem {
  return {
    title: "Untitled",
    url: "https://example.com/page",
    category: "Misc",
    collectionNames: [],
    ...overrides,
  };
}

describe("scoreRelated", () => {
  it("scores same category", () => {
    const target = item({ id: 1, category: "Academic Research" });
    const candidate = item({ id: 2, category: "Academic Research" });
    const match = scoreRelated(target, candidate);
    expect(match.score).toBeGreaterThanOrEqual(2);
    expect(match.matchReasons.some((r) => r.includes("same category"))).toBe(true);
  });

  it("scores shared collection membership", () => {
    const target = item({ id: 1, collectionNames: ["Research", "AI"] });
    const candidate = item({ id: 2, collectionNames: ["AI", "Other"] });
    const match = scoreRelated(target, candidate);
    expect(match.matchReasons.some((r) => r.includes("shares collection"))).toBe(true);
  });

  it("scores same domain", () => {
    const target = item({ id: 1, url: "https://www.example.com/a" });
    const candidate = item({ id: 2, url: "https://example.com/b" });
    const match = scoreRelated(target, candidate);
    expect(match.matchReasons.some((r) => r.includes("same site"))).toBe(true);
  });

  it("scores title word overlap when 2+ words shared", () => {
    const target = item({ id: 1, title: "Generative AI in Higher Education" });
    const candidate = item({ id: 2, title: "Generative AI Tools for Education Research" });
    const match = scoreRelated(target, candidate);
    expect(match.matchReasons.some((r) => r.includes("similar title words"))).toBe(true);
  });

  it("does not score title overlap on a single shared word", () => {
    const target = item({ id: 1, title: "Generative AI in Higher Education" });
    const candidate = item({ id: 2, title: "Something Else About Education Policy" });
    const match = scoreRelated(target, candidate);
    expect(match.matchReasons.some((r) => r.includes("similar title words"))).toBe(false);
  });

  it("ignores stopwords when comparing titles", () => {
    const target = item({ id: 1, title: "How to be a better writer" });
    const candidate = item({ id: 2, title: "What is a good writer" });
    // shared non-stopword content words: none meaningful ("writer" only) -> should not trigger title-overlap alone
    const match = scoreRelated(target, candidate);
    expect(match.matchReasons.some((r) => r.includes("similar title words"))).toBe(false);
  });

  it("scores zero with nothing in common", () => {
    const target = item({ id: 1, title: "Zebra Migration Patterns", category: "News", url: "https://a.example" });
    const candidate = item({ id: 2, title: "Quantum Computing Basics", category: "Media", url: "https://b.example" });
    const match = scoreRelated(target, candidate);
    expect(match.score).toBe(0);
    expect(match.matchReasons).toHaveLength(0);
  });
});

describe("findRelated", () => {
  it("excludes the target item itself from results", () => {
    const target = item({ id: 1, category: "News" });
    const candidates = [target, item({ id: 2, category: "News" })];
    const results = findRelated(target, candidates, 10);
    expect(results.some((r) => r.id === 1)).toBe(false);
  });

  it("filters out zero-score matches", () => {
    const target = item({ id: 1, title: "Alpha Beta Gamma", category: "News", url: "https://x.example" });
    const candidates = [
      item({ id: 2, title: "Completely Unrelated", category: "Media", url: "https://y.example" }),
      item({ id: 3, category: "News" }), // shares category
    ];
    const results = findRelated(target, candidates, 10);
    expect(results.map((r) => r.id)).toEqual([3]);
  });

  it("sorts by descending score and respects the limit", () => {
    const target = item({ id: 1, category: "News", collectionNames: ["A"], url: "https://x.example" });
    const candidates = [
      item({ id: 2, category: "News" }), // score 2
      item({ id: 3, category: "News", collectionNames: ["A"] }), // score 4
      item({ id: 4, category: "News", collectionNames: ["A"], url: "https://x.example" }), // score 5
    ];
    const results = findRelated(target, candidates, 2);
    expect(results).toHaveLength(2);
    expect(results[0].id).toBe(4);
    expect(results[1].id).toBe(3);
  });
});
