/**
 * Heuristic "related items" scoring — shared category, shared collection
 * membership, same domain, and title-word overlap. Explicitly NOT semantic
 * or AI-powered similarity (Stash has no embeddings/vector search); kept as
 * a pure, easily-testable module so the scoring logic can be unit tested
 * independent of the database.
 */

export interface RelatableItem {
  id: number;
  title: string;
  url: string;
  category: string;
  collectionNames: string[];
}

export interface RelatedMatch {
  id: number;
  score: number;
  matchReasons: string[];
}

const STOPWORDS = new Set([
  "a", "an", "the", "of", "in", "on", "for", "to", "and", "or", "is", "are",
  "with", "from", "by", "at", "as", "it", "its", "this", "that", "how",
  "what", "why", "your", "you", "but", "not", "be", "can",
]);

function titleTokens(title: string): Set<string> {
  return new Set(
    title
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 2 && !STOPWORDS.has(w))
  );
}

function hostnameOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function scoreRelated(target: RelatableItem, candidate: RelatableItem): RelatedMatch {
  let score = 0;
  const reasons: string[] = [];

  if (candidate.category === target.category) {
    score += 2;
    reasons.push(`same category: ${target.category}`);
  }

  const sharedCollections = candidate.collectionNames.filter((name) => target.collectionNames.includes(name));
  if (sharedCollections.length > 0) {
    score += 2;
    reasons.push(`shares collection${sharedCollections.length > 1 ? "s" : ""}: ${sharedCollections.join(", ")}`);
  }

  const targetHost = hostnameOf(target.url);
  const candidateHost = hostnameOf(candidate.url);
  if (targetHost && targetHost === candidateHost) {
    score += 1;
    reasons.push(`same site: ${targetHost}`);
  }

  const targetWords = titleTokens(target.title);
  const candidateWords = titleTokens(candidate.title);
  const sharedWords = [...targetWords].filter((w) => candidateWords.has(w));
  if (sharedWords.length >= 2) {
    score += 1;
    reasons.push(`similar title words: ${sharedWords.slice(0, 4).join(", ")}`);
  }

  return { id: candidate.id, score, matchReasons: reasons };
}

export function findRelated(target: RelatableItem, candidates: RelatableItem[], limit: number): RelatedMatch[] {
  return candidates
    .filter((c) => c.id !== target.id)
    .map((c) => scoreRelated(target, c))
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
