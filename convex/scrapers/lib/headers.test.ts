import { describe, it, expect } from "vitest";
import { browserHeaders } from "./headers";

describe("browserHeaders", () => {
  it("returns the core browser headers", () => {
    const h = browserHeaders();
    expect(h["User-Agent"]).toMatch(/Mozilla\/5\.0/);
    expect(h["Accept"]).toContain("application/json");
    expect(h["Accept-Language"]).toBe("en-IN,en;q=0.9");
    expect(h["Cache-Control"]).toBe("max-age=0");
  });

  it("omits Referer when not provided", () => {
    expect(browserHeaders().Referer).toBeUndefined();
  });

  it("includes Referer when provided", () => {
    const h = browserHeaders({ referer: "https://example.com/" });
    expect(h.Referer).toBe("https://example.com/");
  });

  it("uses an explicit user agent when supplied", () => {
    const h = browserHeaders({ userAgent: "TestBot/1.0" });
    expect(h["User-Agent"]).toBe("TestBot/1.0");
  });

  it("returns a fresh object each call", () => {
    const a = browserHeaders();
    const b = browserHeaders();
    expect(a).not.toBe(b);
  });
});
