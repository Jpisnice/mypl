import { throttleHost } from "./rateLimiter.js";

export type FetchEspnJsonResult =
  | { ok: true; status: number; body: string }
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

const ESPN_HEADERS_PRIMARY: Record<string, string> = {
  Accept: "application/json, text/plain, */*",
  Origin: "https://www.espncricinfo.com",
  Referer: "https://www.espncricinfo.com/",
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
  "Sec-Fetch-Dest": "empty",
  "Sec-Fetch-Mode": "cors",
  "Sec-Fetch-Site": "same-site",
};

const ESPN_HEADERS_FALLBACK: Record<string, string> = {
  Accept: "application/json, text/plain, */*",
  Referer: "https://www.espncricinfo.com/",
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
  "Sec-Fetch-Dest": "empty",
  "Sec-Fetch-Mode": "cors",
  "Sec-Fetch-Site": "cross-site",
};

export async function fetchEspnJson(url: string): Promise<FetchEspnJsonResult> {
  const u = new URL(url);
  const minMs = parseEnvInt("SCRAPE_MIN_DELAY_MS", 400);
  await throttleHost(u.hostname, minMs);

  let res = await fetch(url, { headers: ESPN_HEADERS_PRIMARY, redirect: "follow" });
  if (res.status === 401 || res.status === 403) {
    res = await fetch(url, { headers: ESPN_HEADERS_FALLBACK, redirect: "follow" });
  }
  if (!res.ok) {
    return { ok: false, status: res.status, error: await res.text().catch(() => res.statusText) };
  }
  const body = await res.text();
  return { ok: true, status: res.status, body };
}
