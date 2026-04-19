import { describe, it, expect } from "vitest";
import { pickUserAgent } from "./userAgents";

describe("pickUserAgent", () => {
  it("returns a non-empty string", () => {
    const ua = pickUserAgent();
    expect(typeof ua).toBe("string");
    expect(ua.length).toBeGreaterThan(20);
  });

  it("looks like a browser User-Agent", () => {
    for (let i = 0; i < 25; i++) {
      const ua = pickUserAgent();
      expect(ua).toMatch(/Mozilla\/5\.0/);
    }
  });

  it("rotates across the configured pool", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) seen.add(pickUserAgent());
    // The pool currently has 5 entries — we should hit at least 3 distinct UAs.
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
});
