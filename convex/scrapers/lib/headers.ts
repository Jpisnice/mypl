import { pickUserAgent } from "./userAgents.js";

export function browserHeaders(opts?: { referer?: string; userAgent?: string }): Record<string, string> {
  const ua = opts?.userAgent ?? pickUserAgent();
  return {
    "User-Agent": ua,
    Accept: "application/json,text/html;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-IN,en;q=0.9",
    "Cache-Control": "max-age=0",
    ...(opts?.referer ? { Referer: opts.referer } : {}),
  };
}
