import { describe, expect, it } from "vitest";
import { windowStartFor } from "@/mcp/rateLimit";

describe("windowStartFor", () => {
  it("truncates down to the start of a 1-minute window", () => {
    const now = new Date("2026-07-12T06:47:35.123Z").getTime();
    const result = windowStartFor(now, 60_000);
    expect(result.toISOString()).toBe("2026-07-12T06:47:00.000Z");
  });

  it("truncates down to the start of a 5-minute window", () => {
    const now = new Date("2026-07-12T06:47:35.123Z").getTime();
    const result = windowStartFor(now, 5 * 60_000);
    expect(result.toISOString()).toBe("2026-07-12T06:45:00.000Z");
  });

  it("is idempotent for a timestamp already at a window boundary", () => {
    const now = new Date("2026-07-12T06:47:00.000Z").getTime();
    const result = windowStartFor(now, 60_000);
    expect(result.getTime()).toBe(now);
  });

  it("places two timestamps in the same window when close together", () => {
    const t1 = new Date("2026-07-12T06:47:01.000Z").getTime();
    const t2 = new Date("2026-07-12T06:47:59.000Z").getTime();
    expect(windowStartFor(t1, 60_000).getTime()).toBe(windowStartFor(t2, 60_000).getTime());
  });

  it("places two timestamps a minute apart in different windows", () => {
    const t1 = new Date("2026-07-12T06:47:59.999Z").getTime();
    const t2 = new Date("2026-07-12T06:48:00.001Z").getTime();
    expect(windowStartFor(t1, 60_000).getTime()).not.toBe(windowStartFor(t2, 60_000).getTime());
  });
});
