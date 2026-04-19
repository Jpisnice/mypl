/**
 * Best-effort parser for ESPN hs-consumer-api `series/schedule` JSON.
 * Structure varies; we collect objects that look like scheduled fixtures.
 */

export type EspnScheduleMatch = {
  matchId: string;
  scheduledStartAt: number;
  homeName: string;
  awayName: string;
};

export type EspnScheduleParseResult = {
  data: EspnScheduleMatch[];
  warnings: string[];
};

function s(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  return "";
}

function parseStartMs(v: unknown): number {
  if (typeof v === "number" && Number.isFinite(v)) {
    return v > 1e12 ? v : v * 1000;
  }
  if (typeof v === "string") {
    const t = Date.parse(v);
    return Number.isFinite(t) ? t : 0;
  }
  return 0;
}

function teamNameFrom(t: unknown): string {
  if (!t || typeof t !== "object") return "";
  const o = t as Record<string, unknown>;
  return s(o["name"] ?? o["teamName"] ?? o["shortName"] ?? "");
}

function looksLikeMatch(o: Record<string, unknown>): boolean {
  const teams = o["teams"] ?? o["team"] ?? o["participants"];
  if (!Array.isArray(teams) || teams.length < 2) return false;
  const start =
    o["startDate"] ?? o["startTime"] ?? o["date"] ?? o["scheduledStartTime"] ?? o["utcTime"];
  if (start === undefined) return false;
  const id =
    s(o["objectId"] ?? o["matchId"] ?? o["id"] ?? o["gameId"]).replace(/\D/g, "") ||
    s((o["self"] as Record<string, unknown> | undefined)?.["id"]);
  return Boolean(id && id.length >= 4);
}

function extractFromObject(o: Record<string, unknown>, into: EspnScheduleMatch[]): void {
  if (!looksLikeMatch(o)) return;
  const teams = (o["teams"] ?? o["team"] ?? o["participants"]) as unknown[];
  const t0 = teamNameFrom(teams[0]);
  const t1 = teamNameFrom(teams[1]);
  const start =
    o["startDate"] ?? o["startTime"] ?? o["date"] ?? o["scheduledStartTime"] ?? o["utcTime"];
  const ms = parseStartMs(start);
  const rawId = s(o["objectId"] ?? o["matchId"] ?? o["id"] ?? o["gameId"]);
  const matchId = rawId.replace(/\D/g, "") || rawId;
  if (!matchId) return;
  into.push({
    matchId,
    scheduledStartAt: ms,
    homeName: t0,
    awayName: t1,
  });
}

function walk(node: unknown, into: EspnScheduleMatch[], depth: number): void {
  if (depth > 30 || node === null || node === undefined) return;
  if (Array.isArray(node)) {
    for (const x of node) walk(x, into, depth + 1);
    return;
  }
  if (typeof node !== "object") return;
  const o = node as Record<string, unknown>;
  extractFromObject(o, into);
  for (const k of Object.keys(o)) walk(o[k], into, depth + 1);
}

export function parseEspnSeriesScheduleJson(data: unknown): EspnScheduleParseResult {
  const warnings: string[] = [];
  const raw: EspnScheduleMatch[] = [];
  if (!data || typeof data !== "object") {
    warnings.push("espn schedule: root is not an object");
    return { data: [], warnings };
  }
  walk(data, raw, 0);
  const seen = new Set<string>();
  const dedup: EspnScheduleMatch[] = [];
  for (const m of raw) {
    const key = `${m.matchId}_${m.scheduledStartAt}`;
    if (seen.has(key)) continue;
    seen.add(key);
    dedup.push(m);
  }
  if (dedup.length === 0) warnings.push("espn schedule: no match-like objects found");
  return { data: dedup, warnings };
}
