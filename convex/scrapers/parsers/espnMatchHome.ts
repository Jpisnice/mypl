/**
 * Minimal extraction from ESPN `match/home` consumer JSON (shape varies).
 */

export type EspnMatchHomeSnippet = {
  statusText?: string;
  scoreStrip?: string;
};

export type EspnMatchHomeParseResult = {
  data: EspnMatchHomeSnippet | null;
  warnings: string[];
};

function s(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  return "";
}

function collectStrings(o: unknown, out: Set<string>, depth: number): void {
  if (depth > 25 || o === null || o === undefined) return;
  if (typeof o === "string") {
    const t = o.trim();
    if (t.length > 3 && t.length < 200) out.add(t);
    return;
  }
  if (Array.isArray(o)) {
    for (const x of o) collectStrings(x, out, depth + 1);
    return;
  }
  if (typeof o !== "object") return;
  const r = o as Record<string, unknown>;
  for (const k of ["statusText", "status", "matchStatus", "state", "title", "shortName"]) {
    const v = r[k];
    if (typeof v === "string" && v.trim().length > 2) out.add(v.trim());
  }
  for (const k of ["score", "scores", "scorecard", "live"]) collectStrings(r[k], out, depth + 1);
}

export function parseEspnMatchHomeJson(data: unknown): EspnMatchHomeParseResult {
  const warnings: string[] = [];
  if (!data || typeof data !== "object") {
    warnings.push("espn match home: not an object");
    return { data: null, warnings };
  }
  const strings = new Set<string>();
  collectStrings(data, strings, 0);
  const arr = [...strings];
  const scoreLike = arr.find((t) => /\d+\s*\/\s*\d+/.test(t) && (t.includes("(") || t.includes("/")));
  const statusText = arr.find((t) => /^(live|innings|stumps|delay|abandon|result|scheduled)/i.test(t));
  if (!scoreLike && !statusText) {
    warnings.push("espn match home: no score/status snippet found");
    return { data: null, warnings };
  }
  return {
    data: {
      statusText: statusText ?? scoreLike,
      scoreStrip: scoreLike,
    },
    warnings,
  };
}
