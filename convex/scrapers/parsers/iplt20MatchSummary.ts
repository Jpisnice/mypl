/**
 * Parses the IPL match-summary JSONP feed (`<matchId>-matchsummary.js`).
 * Wrapped as `onScoringMatchsummary({ MatchSummary: [...] })`.
 *
 * Per-innings detail is folded into `1Summary`/`2Summary` style fields rather
 * than separate `<matchId>-<n>.js` files (which no longer exist).
 */

export type NormalizedMatchSummary = {
  matchExternalId: string;
  matchName: string;
  status: string;
  isMatchEnd: boolean;
  scheduledStartAt: number;
  homeTeamExternalId: string;
  homeTeamName: string;
  homeTeamCode?: string;
  awayTeamExternalId: string;
  awayTeamName: string;
  awayTeamCode?: string;
  firstBattingTeamId?: string;
  secondBattingTeamId?: string;
  groundName?: string;
  tossDetails?: string;
  resultText?: string;
  winnerTeamId?: string;
  manOfTheMatch?: string;
  currentInnings?: number;
  innings: Array<{
    number: number;
    teamLabel: string;
    runs: number;
    wickets: number;
    overs: number;
    runRate: number;
    summary: string;
  }>;
  /** Pass-through to retain extra fields downstream. */
  raw: Record<string, unknown>;
};

export type MatchSummaryParseResult = {
  data: NormalizedMatchSummary | null;
  warnings: string[];
};

function s(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  return "";
}

function n(v: unknown, def = 0): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const x = Number(v);
    if (Number.isFinite(x)) return x;
  }
  return def;
}

function parseDateTime(raw: unknown): number {
  const v = s(raw);
  if (!v) return 0;
  // "2026-04-19 15:30:00" → assume Asia/Kolkata (+05:30) for the schedule
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (m) {
    const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? "00"}+05:30`;
    const t = Date.parse(iso);
    if (Number.isFinite(t)) return t;
  }
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : 0;
}

export function parseMatchSummaryJson(data: unknown): MatchSummaryParseResult {
  const warnings: string[] = [];
  if (!data || typeof data !== "object") {
    warnings.push("iplt20: matchsummary root is not an object");
    return { data: null, warnings };
  }
  const root = data as Record<string, unknown>;
  const list = (root["MatchSummary"] ?? root["matchSummary"]) as unknown;
  if (!Array.isArray(list) || list.length === 0) {
    warnings.push("iplt20: MatchSummary array missing/empty");
    return { data: null, warnings };
  }
  const e = list[0] as Record<string, unknown>;
  const matchId = s(e["MatchID"] ?? e["matchId"]);
  if (!matchId) {
    warnings.push("iplt20: MatchSummary[0] has no MatchID");
    return { data: null, warnings };
  }
  const innings: NormalizedMatchSummary["innings"] = [];
  for (let i = 1; i <= 8; i += 1) {
    const summary = s(e[`${i}Summary`]);
    if (!summary && !s(e[`${i}FallScore`])) continue;
    innings.push({
      number: i,
      teamLabel: s(e[`${i}InningsName`]),
      runs: n(e[`${i}FallScore`]),
      wickets: n(e[`${i}FallWickets`]),
      overs: n(e[`${i}FallOvers`]),
      runRate: n(e[`${i}RunRate`]),
      summary,
    });
  }
  return {
    data: {
      matchExternalId: matchId,
      matchName: s(e["MatchName"]),
      status: s(e["MatchStatus"]) || (n(e["IsMatchEnd"]) ? "Post" : "Live"),
      isMatchEnd: Boolean(n(e["IsMatchEnd"])),
      scheduledStartAt: parseDateTime(e["MatchDateTime"]) || parseDateTime(e["MatchDate"]),
      homeTeamExternalId: s(e["HomeTeamID"]),
      homeTeamName: s(e["HomeTeamName"] ?? e["Team1"]),
      homeTeamCode: s(e["HomeTeamCode"]) || undefined,
      awayTeamExternalId: s(e["AwayTeamID"]),
      awayTeamName: s(e["AwayTeamName"] ?? e["Team2"]),
      awayTeamCode: s(e["AwayTeamCode"]) || undefined,
      firstBattingTeamId: s(e["FirstBattingTeamID"]) || undefined,
      secondBattingTeamId: s(e["SecondBattingTeamID"]) || undefined,
      groundName: s(e["GroundName"]) || undefined,
      tossDetails: s(e["TossDetails"]) || undefined,
      resultText: s(e["Comments"]) || undefined,
      winnerTeamId: s(e["WinningTeamID"]) || undefined,
      manOfTheMatch: s(e["MOM"]) || undefined,
      currentInnings: n(e["CurrentInnings"]) || undefined,
      innings,
      raw: e,
    },
    warnings,
  };
}
