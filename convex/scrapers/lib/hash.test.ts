// @vitest-environment node
import { describe, it, expect } from "vitest";
import { contentHash, stableHash } from "./hash";

describe("contentHash", () => {
  it("produces a 64-char hex sha256", async () => {
    const h = await contentHash("hello world");
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).toBe("b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9");
  });

  it("is deterministic", async () => {
    expect(await contentHash("foo")).toBe(await contentHash("foo"));
  });

  it("changes when content changes", async () => {
    expect(await contentHash("foo")).not.toBe(await contentHash("foo "));
  });

  it("handles empty string", async () => {
    const h = await contentHash("");
    expect(h).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  });

  it("handles utf8 multibyte content", async () => {
    const a = await contentHash("रोहित");
    const b = await contentHash("Rohit");
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("stableHash", () => {
  it("ignores volatile long numbers and etag-style fields", async () => {
    const a = await stableHash('{"etag":"abc","ts":1700000000000}');
    const b = await stableHash('{"etag":"xyz","ts":1799999999999}');
    expect(a).toBe(b);
  });

  it("normalises whitespace differences", async () => {
    const a = await stableHash('{"foo":   "bar"}');
    const b = await stableHash('{"foo": "bar"}');
    expect(a).toBe(b);
  });

  it("differs when payload semantics change", async () => {
    const a = await stableHash('{"foo":"bar"}');
    const b = await stableHash('{"foo":"baz"}');
    expect(a).not.toBe(b);
  });

  it("returns a 64-char hex sha256", async () => {
    expect(await stableHash("anything")).toMatch(/^[0-9a-f]{64}$/);
  });
});
