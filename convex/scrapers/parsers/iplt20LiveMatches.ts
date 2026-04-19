/**
 * Parses the IPL live-matches feed (`<cid>-livematches.js`).
 * The body is a raw JSON array (no JSONP wrapper). Each element is a flat
 * object with abbreviated keys (CID, MID, MS, FBID, MGDt, MGTm, ...).
 */

export type NormalizedLiveMatch = {
  matchExternalId: string;
  matchName: string;
  status: string;
  scheduledStartAt: number;
  homeTeamExternalId: string;
  homeTeamName: string;
  homeTeamCode?: string;
  awayTeamExternalId: string;
  awayTeamName: string;
  awayTeamCode?: string;
  venueName: string;
  venueCity?: string;
  firstBattingTeamId?: string;
  secondBattingTeamId?: string;
  tossWinner?: string;
  tossDecision?: string;
  resultText?: string;
  /** Compact summary like "41/0 (5.0 Ov)". */
  firstInningsSummary?: string;
  secondInningsSummary?: string;
  /** Pass-through of the full row so downstream consumers can keep digging. */
  raw: Record<string, unknown>;
};

export type LiveMatchesParseResult = {
  data: NormalizedLiveMatch[];
  warnings: string[];
};

function s(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  return "";
}

function parseGmt(date: unknown, time: unknown): number {
  const d = s(date);
  if (!d) return 0;
  let timePart = "00:00:00";
  const t = s(time);
  if (t) {
    const m = t.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (m) timePart = `${m[1]!.padStart(2, "0")}:${m[2]!}:${(m[3] ?? "00").padStart(2, "0")}`;
  }
  const ms = Date.parse(`${d}T${timePart}Z`);
  return Number.isFinite(ms) ? ms : 0;
}

export function parseLiveMatchesJson(data: unknown): LiveMatchesParseResult {
  const warnings: string[] = [];
  if (!Array.isArray(data)) {
    warnings.push("iplt20: livematches root is not an array");
    return { data: [], warnings };
  }
  const out: NormalizedLiveMatch[] = [];
  for (const entry of data) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    const matchId = s(e["MID"]);
    if (!matchId) continue;
    const homeId = s(e["HTID"]) || s(e["FBID"]);
    const awayId = s(e["ATID"]) || s(e["SBID"]);
    out.push({
      matchExternalId: matchId,
      matchName: s(e["MN"]),
      status: s(e["MS"]),
      scheduledStartAt: parseGmt(e["MGDt"], e["MGTm"]) || Date.parse(s(e["MDT"])) || 0,
      homeTeamExternalId: homeId,
      homeTeamName: s(e["HTN"]) || s(e["FBN"]),
      homeTeamCode: s(e["HTC"]) || s(e["FBC"]) || undefined,
      awayTeamExternalId: awayId,
      awayTeamName: s(e["ATN"]) || s(e["SBN"]),
      awayTeamCode: s(e["ATC"]) || s(e["SBC"]) || undefined,
      venueName: s(e["GN"]),
      venueCity: s(e["cty"]) || undefined,
      firstBattingTeamId: s(e["FBID"]) || undefined,
      secondBattingTeamId: s(e["SBID"]) || undefined,
      tossWinner: s(e["TT"]) || undefined,
      tossDecision: s(e["TD"]) || undefined,
      resultText: s(e["Cmts"]) || undefined,
      firstInningsSummary: s(e["FBSum"]) || undefined,
      secondInningsSummary: s(e["SBSum"]) || undefined,
      raw: e,
    });
  }
  return { data: out, warnings };
}
