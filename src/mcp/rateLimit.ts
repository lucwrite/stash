import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { mcpRateLimits } from "@/db/schema";

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds?: number;
}

/** Truncates `now` down to the start of a `windowMs`-sized window — pure, so it's unit-testable without a DB. */
export function windowStartFor(now: number, windowMs: number): Date {
  return new Date(Math.floor(now / windowMs) * windowMs);
}

/**
 * Atomic fixed-window rate limit check: one INSERT ... ON CONFLICT DO UPDATE
 * ... RETURNING per call (a single round trip, not a transaction — this
 * project's neon-http driver doesn't support transactions at all, the same
 * constraint already worked around for item_collections writes elsewhere
 * in this app).
 */
export async function checkRateLimit(bucketKey: string, limit: number, windowMs = 60_000): Promise<RateLimitResult> {
  const db = getDb();
  const windowStart = windowStartFor(Date.now(), windowMs);

  const [row] = await db
    .insert(mcpRateLimits)
    .values({ bucketKey, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: [mcpRateLimits.bucketKey, mcpRateLimits.windowStart],
      set: { count: sql`${mcpRateLimits.count} + 1` },
    })
    .returning({ count: mcpRateLimits.count });

  if (row.count > limit) {
    return { allowed: false, retryAfterSeconds: Math.ceil(windowMs / 1000) };
  }
  return { allowed: true };
}
