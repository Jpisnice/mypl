import { describe, it, expect } from "vitest";
import { throttleHost } from "./rateLimiter";

describe("throttleHost", () => {
  it("does not block on first hit for a fresh host", async () => {
    const start = Date.now();
    await throttleHost(`fresh-${Math.random()}.example.com`, 500);
    expect(Date.now() - start).toBeLessThan(100);
  });

  it("waits at least minIntervalMs between consecutive hits to the same host", async () => {
    const host = `same-${Math.random()}.example.com`;
    await throttleHost(host, 50);
    const start = Date.now();
    await throttleHost(host, 200);
    const elapsed = Date.now() - start;
    expect(elapsed).toBeGreaterThanOrEqual(180);
  });

  it("throttles independently per host", async () => {
    const a = `a-${Math.random()}.example.com`;
    const b = `b-${Math.random()}.example.com`;
    await throttleHost(a, 0);
    const start = Date.now();
    await throttleHost(b, 1000);
    expect(Date.now() - start).toBeLessThan(100);
  });

  it("does not block when min interval is 0", async () => {
    const host = `zero-${Math.random()}.example.com`;
    await throttleHost(host, 0);
    const start = Date.now();
    await throttleHost(host, 0);
    expect(Date.now() - start).toBeLessThan(50);
  });
});
