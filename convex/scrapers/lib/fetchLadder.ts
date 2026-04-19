import { throttleHost } from "./rateLimiter.js";
import { browserHeaders } from "./headers.js";
import { pickUserAgent } from "./userAgents.js";

export type FetchLadderResult =
  | { ok: true; status: number; body: string; etag?: string; lastModified?: string }
  | { ok: false; status: number; error: string };

function parseEnvInt(name: string, def: number): number {
  const raw =
    typeof process !== "undefined" && process.env && typeof process.env[name] === "string"
      ? process.env[name]
      : undefined;
  if (!raw) return def;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : def;
}

export async function ladderFetchText(opts: {
  url: string;
  referer?: string;
  ifNoneMatch?: string;
  ifModifiedSince?: string;
}): Promise<FetchLadderResult> {
  const u = new URL(opts.url);
  const minMs = parseEnvInt("SCRAPE_MIN_DELAY_MS", 400);
  await throttleHost(u.hostname, minMs);

  const headers = browserHeaders({ referer: opts.referer });
  if (opts.ifNoneMatch) headers["If-None-Match"] = opts.ifNoneMatch;
  if (opts.ifModifiedSince) headers["If-Modified-Since"] = opts.ifModifiedSince;

  let res = await fetch(opts.url, { headers, redirect: "follow" });

  if (res.status === 401 || res.status === 403) {
    const retryHeaders = {
      ...browserHeaders({ referer: opts.referer, userAgent: pickUserAgent() }),
    };
    res = await fetch(opts.url, { headers: retryHeaders, redirect: "follow" });
  }

  if (!res.ok && res.status !== 304) {
    return { ok: false, status: res.status, error: await res.text().catch(() => res.statusText) };
  }

  if (res.status === 304) {
    return { ok: true, status: 304, body: "" };
  }

  const body = await res.text();
  return {
    ok: true,
    status: res.status,
    body,
    etag: res.headers.get("etag") ?? undefined,
    lastModified: res.headers.get("last-modified") ?? undefined,
  };
}

/** Strip JSONP wrapper: `callback({...});` */
export function stripJsonp(text: string): string {
  const t = text.trim();
  const m = t.match(/^[\w$]+\s*\(([\s\S]*)\)\s*;?\s*$/);
  if (m?.[1]) return m[1].trim();
  return t;
}
