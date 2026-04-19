/**
 * Cricbuzz series matches JSON (`/api/cricket-series/{id}/matches`) — ported from
 * ipl-server `parseMatchesJson`.
 */

export type CricbuzzSeriesMatch = {
  matchId: string;
  homeShort: string;
  awayShort: string;
  scheduledStartAt: number;
  title: string;
};

export type CricbuzzMatchesParseResult = {
  data: CricbuzzSeriesMatch[];
  warnings: string[];
};

function s(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  return "";
}

export function parseCricbuzzSeriesMatchesJson(data: unknown): CricbuzzMatchesParseResult {
  const warnings: string[] = [];
  const out: CricbuzzSeriesMatch[] = [];
  if (!data || typeof data !== "object") {
    warnings.push("cricbuzz matches: root is not an object");
    return { data: out, warnings };
  }
  const root = data as Record<string, unknown>;
  const matchDetails = (root["matchDetails"] ?? root["matches"] ?? []) as unknown[];
  if (!Array.isArray(matchDetails)) {
    warnings.push("cricbuzz matches: matchDetails not found");
    return { data: out, warnings };
  }

  for (const group of matchDetails) {
    const g = group as Record<string, unknown>;
    const matchList = (g["matchDetailsMap"] ?? g) as Record<string, unknown>;
    const matches = (matchList["match"] ?? [matchList]) as unknown[];
    if (!Array.isArray(matches)) continue;

    for (const match of matches) {
      try {
        const m = match as Record<string, unknown>;
        const matchInfo = (m["matchInfo"] ?? m) as Record<string, unknown>;
        const id = s(matchInfo["matchId"]);
        if (!id) continue;

        const team1 = matchInfo["team1"] as Record<string, unknown> | undefined;
        const team2 = matchInfo["team2"] as Record<string, unknown> | undefined;
        const homeShort = s(team1?.["teamSName"] ?? team1?.["teamName"] ?? "");
        const awayShort = s(team2?.["teamSName"] ?? team2?.["teamName"] ?? "");

        let ts = 0;
        const startDate = matchInfo["startDate"] ?? matchInfo["startDt"];
        if (typeof startDate === "string") {
          const d = Date.parse(startDate);
          if (!Number.isNaN(d)) ts = d;
        } else if (typeof startDate === "number") {
          ts = startDate > 1e12 ? startDate : startDate * 1000;
        }

        out.push({
          matchId: id,
          homeShort,
          awayShort,
          scheduledStartAt: ts,
          title: s(matchInfo["matchDesc"]),
        });
      } catch (e) {
        warnings.push(
          `cricbuzz match parse error: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }
  }

  return { data: out, warnings };
}
