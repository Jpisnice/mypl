import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ladderFetchText, stripJsonp } from "./fetchLadder";

function mockResponse(opts: {
  status: number;
  body?: string;
  headers?: Record<string, string>;
  ok?: boolean;
}): Response {
  const headersMap = new Headers(opts.headers ?? {});
  return {
    ok: opts.ok ?? (opts.status >= 200 && opts.status < 300),
    status: opts.status,
    statusText: `HTTP ${opts.status}`,
    headers: headersMap,
    text: async () => opts.body ?? "",
  } as unknown as Response;
}

describe("stripJsonp", () => {
  it("strips simple jsonp wrapper", () => {
    expect(stripJsonp('callback({"a":1});')).toBe('{"a":1}');
  });

  it("strips wrapper with $-prefixed callback name and trailing whitespace", () => {
    expect(stripJsonp('  $cb_4({"a":1})  \n')).toBe('{"a":1}');
  });

  it("returns original text when no jsonp wrapper is present", () => {
    expect(stripJsonp('{"a":1}')).toBe('{"a":1}');
  });

  it("trims whitespace when no wrapper", () => {
    expect(stripJsonp('   {"a":1}\n')).toBe('{"a":1}');
  });

  it("does not strip when callback name is invalid", () => {
    const t = '!cb({"a":1});';
    expect(stripJsonp(t)).toBe(t);
  });
});

describe("ladderFetchText", () => {
  const originalFetch = globalThis.fetch;
  beforeEach(() => {
    process.env.SCRAPE_MIN_DELAY_MS = "0";
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("returns body + status + etag/last-modified on a 200", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      mockResponse({
        status: 200,
        body: '{"hello":"world"}',
        headers: { etag: 'W/"abc"', "last-modified": "Wed, 01 Jan 2025 00:00:00 GMT" },
      }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const r = await ladderFetchText({ url: "https://www.iplt20.com/feed.json" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.status).toBe(200);
      expect(r.body).toBe('{"hello":"world"}');
      expect(r.etag).toBe('W/"abc"');
      expect(r.lastModified).toBe("Wed, 01 Jan 2025 00:00:00 GMT");
    }
  });

  it("sends conditional request headers when supplied", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(mockResponse({ status: 304, body: "" }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const r = await ladderFetchText({
      url: "https://www.iplt20.com/feed.json",
      ifNoneMatch: 'W/"abc"',
      ifModifiedSince: "Wed, 01 Jan 2025 00:00:00 GMT",
      referer: "https://www.iplt20.com/",
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.status).toBe(304);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const headers = fetchMock.mock.calls[0]![1].headers as Record<string, string>;
    expect(headers["If-None-Match"]).toBe('W/"abc"');
    expect(headers["If-Modified-Since"]).toBe("Wed, 01 Jan 2025 00:00:00 GMT");
    expect(headers.Referer).toBe("https://www.iplt20.com/");
  });

  it("returns ok with an empty body on 304 Not Modified", async () => {
    const fetchMock = vi.fn().mockResolvedValue(mockResponse({ status: 304, body: "" }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const r = await ladderFetchText({ url: "https://www.iplt20.com/feed.json" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.status).toBe(304);
      expect(r.body).toBe("");
    }
  });

  it("retries once with a different UA on 401/403", async () => {
    const first = mockResponse({ status: 403, body: "forbidden" });
    const second = mockResponse({ status: 200, body: "{}" });
    const fetchMock = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const r = await ladderFetchText({ url: "https://www.iplt20.com/feed.json" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.body).toBe("{}");
  });

  it("returns an error response when the retry also fails", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(mockResponse({ status: 403, body: "blocked" }))
      .mockResolvedValueOnce(mockResponse({ status: 403, body: "still blocked" }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const r = await ladderFetchText({ url: "https://www.iplt20.com/feed.json" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.status).toBe(403);
      expect(r.error).toContain("still blocked");
    }
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("propagates 5xx as an error result without a retry", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(mockResponse({ status: 500, body: "boom" }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const r = await ladderFetchText({ url: "https://www.iplt20.com/feed.json" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.status).toBe(500);
      expect(r.error).toBe("boom");
    }
  });

  it("returns a 404 as error", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(mockResponse({ status: 404, body: "not found" }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const r = await ladderFetchText({ url: "https://www.iplt20.com/feed.json" });
    expect(r.ok).toBe(false);
  });

  it("survives res.text() rejection by falling back to statusText", async () => {
    const failingResponse = {
      ok: false,
      status: 500,
      statusText: "Internal Server Error",
      headers: new Headers(),
      text: async () => {
        throw new Error("stream broken");
      },
    } as unknown as Response;
    globalThis.fetch = (vi.fn().mockResolvedValue(failingResponse) as unknown) as typeof fetch;
    const r = await ladderFetchText({ url: "https://www.iplt20.com/feed.json" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.status).toBe(500);
      expect(r.error).toBe("Internal Server Error");
    }
  });
});
