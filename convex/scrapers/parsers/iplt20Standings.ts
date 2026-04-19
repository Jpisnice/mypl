/**
 * Parses the IPL group-standings JSONP feed (`stats/<cid>-groupstandings.js`).
 * Wrapped as `ongroupstandings({ category, points: [...] })`.
 */

export type NormalizedStandingsRow = {
  position: number;
  teamExternalId: string;
  teamName: string;
  teamCode?: string;
  played: number;
  won: number;
  lost: number;
  tied: number;
  noResult: number;
  points: number;
  netRunRate: number;
  matchesFor?: string;
  matchesAgainst?: string;
  qualifiedStatus?: string;
};

export type StandingsParseResult = {
  data: NormalizedStandingsRow[];
  warnings: string[];
};

function num(v: unknown, fallback = 0): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function str(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  return "";
}

export function parseStandingsJson(data: unknown): StandingsParseResult {
  const warnings: string[] = [];
  if (!data || typeof data !== "object") {
    warnings.push("iplt20: standings root is not an object");
    return { data: [], warnings };
  }
  const root = data as Record<string, unknown>;
  const rows = (root["points"] ?? root["Points"] ?? root["standings"]) as unknown;
  if (!Array.isArray(rows)) {
    warnings.push("iplt20: standings 'points' array missing");
    return { data: [], warnings };
  }
  const out: NormalizedStandingsRow[] = [];
  for (const r of rows) {
    if (!r || typeof r !== "object") continue;
    const row = r as Record<string, unknown>;
    const teamId = str(row["TeamID"] ?? row["teamId"]);
    if (!teamId) continue;
    out.push({
      position: num(row["OrderNo"] ?? row["Position"], out.length + 1),
      teamExternalId: teamId,
      teamName: str(row["TeamName"] ?? row["teamName"]),
      teamCode: str(row["TeamCode"]) || undefined,
      played: num(row["Matches"]),
      won: num(row["Wins"]),
      lost: num(row["Loss"]),
      tied: num(row["Tied"]),
      noResult: num(row["NoResult"]),
      points: num(row["Points"]),
      netRunRate: num(row["NetRunRate"]),
      matchesFor: str(row["ForTeams"]) || undefined,
      matchesAgainst: str(row["AgainstTeam"]) || undefined,
      qualifiedStatus: str(row["IsQualified"] ?? row["Status"]) || undefined,
    });
  }
  return { data: out, warnings };
}
