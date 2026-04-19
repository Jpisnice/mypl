/**
 * Cricbuzz mini-scorecard JSON — ported from ipl-server `parseMiniScoreJson`.
 */

export type CricbuzzMiniInnings = {
  inningsNumber: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  oversDisplay: string;
  battingTeamExternalId: string;
  state: string;
};

export type CricbuzzMiniScoreNormalized = {
  inningsScores: CricbuzzMiniInnings[];
  currentBatters?: Array<{ name: string; runs: number; balls: number }>;
  currentBowler?: { name: string; overs: string; runs: number; wickets: number };
  runRate?: number;
  requiredRunRate?: number;
  target?: number;
};

export type CricbuzzMiniScoreParseResult = {
  data: CricbuzzMiniScoreNormalized | null;
  warnings: string[];
};

function n(v: unknown, def = 0): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const x = Number(v);
    if (Number.isFinite(x)) return x;
  }
  return def;
}

function s(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  return "";
}

export function parseCricbuzzMiniScoreJson(data: unknown): CricbuzzMiniScoreParseResult {
  const warnings: string[] = [];
  try {
    const root = data as Record<string, unknown>;
    const miniscore = (root?.["miniscore"] ?? root) as Record<string, unknown>;
    const matchScoreDetails = (miniscore?.["matchScoreDetails"] ?? miniscore) as Record<
      string,
      unknown
    >;
    const inningsScores = (matchScoreDetails?.["inningsScoreList"] ?? []) as unknown[];
    if (!Array.isArray(inningsScores) || inningsScores.length === 0) {
      warnings.push("cricbuzz: no inningsScoreList found");
      return { data: null, warnings };
    }

    const innings: CricbuzzMiniInnings[] = [];
    for (const inn of inningsScores) {
      const i = inn as Record<string, unknown>;
      const inningsId = Number(i?.["inningsId"] ?? 0);
      const runs = Number(i?.["score"] ?? i?.["runs"] ?? 0);
      const wickets = Number(i?.["wickets"] ?? 0);
      const oversStr = String(i?.["overs"] ?? "0.0");
      const overParts = oversStr.split(".");
      const legalBalls =
        Number.parseInt(overParts[0] ?? "0", 10) * 6 + Number.parseInt(overParts[1] ?? "0", 10);
      innings.push({
        inningsNumber: inningsId,
        runs,
        wickets,
        legalBalls,
        oversDisplay: oversStr,
        battingTeamExternalId: String(i?.["batTeamId"] ?? ""),
        state: String(matchScoreDetails?.["state"] ?? ""),
      });
    }

    const currentBatsmen = (miniscore?.["batsmanStriker"] ?? null) as Record<string, unknown> | null;
    const currentBowler = (miniscore?.["bowlerStriker"] ?? null) as Record<string, unknown> | null;
    let currentBatters: CricbuzzMiniScoreNormalized["currentBatters"];
    let bowler: CricbuzzMiniScoreNormalized["currentBowler"];
    if (currentBatsmen) {
      currentBatters = [
        {
          name: String(currentBatsmen?.["batName"] ?? ""),
          runs: Number(currentBatsmen?.["batRuns"] ?? 0),
          balls: Number(currentBatsmen?.["batBalls"] ?? 0),
        },
      ];
      const nonStriker = miniscore?.["batsmanNonStriker"] as Record<string, unknown> | null;
      if (nonStriker) {
        currentBatters.push({
          name: String(nonStriker?.["batName"] ?? ""),
          runs: Number(nonStriker?.["batRuns"] ?? 0),
          balls: Number(nonStriker?.["batBalls"] ?? 0),
        });
      }
    }
    if (currentBowler) {
      bowler = {
        name: String(currentBowler?.["bowlName"] ?? ""),
        overs: String(currentBowler?.["bowlOvs"] ?? "0"),
        runs: Number(currentBowler?.["bowlRuns"] ?? 0),
        wickets: Number(currentBowler?.["bowlWkts"] ?? 0),
      };
    }

    const out: CricbuzzMiniScoreNormalized = {
      inningsScores: innings,
      currentBatters,
      currentBowler: bowler,
      runRate: n(miniscore?.["currentRunRate"], 0) || undefined,
      requiredRunRate: n(miniscore?.["requiredRunRate"], 0) || undefined,
      target: n(miniscore?.["target"], 0) || undefined,
    };

    return { data: out, warnings };
  } catch (e) {
    warnings.push(`cricbuzz miniScore JSON error: ${e instanceof Error ? e.message : String(e)}`);
    return { data: null, warnings };
  }
}
