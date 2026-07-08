import { MAX_DISTINCT_TAGS } from "@/lib/types";

/**
 * Enforces a system-wide cap on distinct tags. `othersTags` is the set of
 * tags already in use by every item other than the one being saved — reusing
 * any of those is always free; only genuinely new tags count against the cap.
 * Tags that would push the total vocabulary past the cap are silently
 * dropped (not an error) so a save/edit never hard-fails over this.
 */
export function applyTagCap(
  requestedTags: string[],
  othersTags: Set<string>
): { tags: string[]; dropped: string[] } {
  const kept: string[] = [];
  const dropped: string[] = [];
  const seen = new Set<string>();
  let vocabSize = othersTags.size;

  for (const tag of requestedTags) {
    if (seen.has(tag)) continue;
    seen.add(tag);

    if (othersTags.has(tag)) {
      kept.push(tag);
      continue;
    }
    if (vocabSize < MAX_DISTINCT_TAGS) {
      kept.push(tag);
      vocabSize++;
    } else {
      dropped.push(tag);
    }
  }

  return { tags: kept, dropped };
}
