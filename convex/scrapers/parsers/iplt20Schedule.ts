/**
 * Parses the IPL match-schedule JSONP feed (`<cid>-matchschedule.js`).
 *
 * Three on-the-wire shapes are supported:
 *  - legacy `matchScheduleMap[].matchInfo.{team1,team2,venue,startDate}` (older feeds + tests)
 *  - flat `Matchsummary[]` rows from the live S3 bucket (current iplt20.com)
 *  - generic `matches[]` arrays from upstream-tooled crawlers
 */

export type NormalizedFixture = {
  entityType: "match";
  entityExternalId: string;
  payload: {
    homeTeamSlug: string;
    awayTeamSlug: string;
    homeTeamExternalId: string;
    awayTeamExternalId: string;
    homeTeamName?: string;
    awayTeamName?: string;
    homeTeamShort?: string;
    awayTeamShort?: string;
    venueName: string;
    venueCity: string;
    venueExternalId?: string;
    scheduledStartAt: number;
    officialMatchNumber?: number;
    status: string;
    title: string;
    /** Pre-parsed result text, e.g. `"Royal Challengers Bengaluru Won by 6 Runs"`. */
    resultText?: string;
    tossWinner?: string;
    tossDecision?: string;
  };
};

export type ParseResult = { data: NormalizedFixture[]; warnings: string[] };

function slug(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "tba"
  );
}

function pickString(...candidates: unknown[]): string {
  for (const c of candidates) {
    if (typeof c === "string" && c.trim().length > 0) return c.trim();
    if (typeof c === "number") return String(c);
  }
  return "";
}

function parseDateLike(raw: unknown): number {
  if (raw == null) return 0;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string") {
    const d = Date.parse(raw);
    return Number.isFinite(d) ? d : 0;
  }
  return 0;
}

/**
 * Combine the GMT date/time fields from the Sports Mechanic feed.
 *  - `GMTMatchDate` like `"2026-04-19"`
 *  - `GMTMatchTime` like `"10:00 GMT"` or `"10:00:00"`
 */
function parseGmtDateTime(date: unknown, time: unknown): number {
  if (typeof date !== "string" || date.length === 0) return 0;
  let timePart = "00:00:00";
  if (typeof time === "string" && time.length > 0) {
    const m = time.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (m) {
      const hh = m[1]!.padStart(2, "0");
      const mm = m[2]!;
      const ss = (m[3] ?? "00").padStart(2, "0");
      timePart = `${hh}:${mm}:${ss}`;
    }
  }
  const iso = `${date}T${timePart}Z`;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : 0;
}

function extractTeam(
  matchInfo: Record<string, unknown>,
  side: "home" | "away",
): {
  externalId: string;
  name: string;
  shortName: string;
  rawSide: "first" | "second" | "home" | "away";
} {
  const wrapKey = side === "home" ? "team1" : "team2";
  const wrap = matchInfo[wrapKey] as Record<string, unknown> | undefined;
  if (wrap && typeof wrap === "object") {
    const externalId = pickString(wrap["teamId"], wrap["TeamID"]);
    const name = pickString(wrap["teamName"], wrap["TeamName"]);
    const shortName = pickString(wrap["teamSName"], wrap["TeamShortName"], wrap["TeamCode"]);
    if (name || externalId) {
      return { externalId, name, shortName, rawSide: side === "home" ? "first" : "second" };
    }
  }
  const homeKeys =
    side === "home"
      ? { id: "HomeTeamID", name: "HomeTeamName", code: "HomeTeamCode" }
      : { id: "AwayTeamID", name: "AwayTeamName", code: "AwayTeamCode" };
  const homeId = pickString(matchInfo[homeKeys.id]);
  const homeName = pickString(matchInfo[homeKeys.name]);
  if (homeId || homeName) {
    return {
      externalId: homeId,
      name: homeName,
      shortName: pickString(matchInfo[homeKeys.code]),
      rawSide: side,
    };
  }
  // Fall back to first/second batting team — this is what current S3 schedule rows expose.
  const battingKeys =
    side === "home"
      ? {
          id: "FirstBattingTeamID",
          name: "FirstBattingTeamName",
          code: "FirstBattingTeamCode",
        }
      : {
          id: "SecondBattingTeamID",
          name: "SecondBattingTeamName",
          code: "SecondBattingTeamCode",
        };
  return {
    externalId: pickString(matchInfo[battingKeys.id]),
    name: pickString(matchInfo[battingKeys.name]),
    shortName: pickString(matchInfo[battingKeys.code]),
    rawSide: side === "home" ? "first" : "second",
  };
}

export function parseFixturesJson(data: unknown, season: string): ParseResult {
  const warnings: string[] = [];
  const fixtures: NormalizedFixture[] = [];

  let root: Record<string, unknown> | null = null;
  if (data && typeof data === "object" && !Array.isArray(data)) {
    root = data as Record<string, unknown>;
  } else if (Array.isArray(data)) {
    root = { Matchsummary: data };
  }
  if (!root) {
    warnings.push("iplt20: matchScheduleMap/matches not found in JSON");
    return { data: [], warnings };
  }

  const matchSchedule = (root["matchScheduleMap"] ??
    root["Matchsummary"] ??
    root["matches"] ??
    root["MatchSchedule"]) as unknown;
  if (!Array.isArray(matchSchedule)) {
    warnings.push("iplt20: matchScheduleMap/matches not found in JSON");
    return { data: [], warnings };
  }

  for (const entry of matchSchedule) {
    try {
      const e = (entry ?? {}) as Record<string, unknown>;
      const matchInfo =
        (e["matchInfo"] && typeof e["matchInfo"] === "object"
          ? (e["matchInfo"] as Record<string, unknown>)
          : e) ?? {};
      const id = pickString(
        matchInfo["matchId"],
        matchInfo["MatchID"],
        matchInfo["match_id"],
        matchInfo["MID"],
      );
      if (!id) continue;

      const home = extractTeam(matchInfo, "home");
      const away = extractTeam(matchInfo, "away");

      const venue = matchInfo["venue"] as Record<string, unknown> | undefined;
      const venueName = pickString(
        venue?.["ground"],
        venue?.["VenueName"],
        venue?.["name"],
        matchInfo["GroundName"],
        matchInfo["GN"],
      );
      const venueCity = pickString(
        venue?.["city"],
        venue?.["VenueCity"],
        matchInfo["VenueCity"],
        matchInfo["cty"],
      );
      const venueExternalId = pickString(venue?.["id"], venue?.["VenueID"], matchInfo["GroundID"]);

      const startDate =
        matchInfo["startDate"] ??
        matchInfo["MatchDateNew"] ??
        matchInfo["date"] ??
        matchInfo["MDT"];
      let scheduledStartAt = parseDateLike(startDate);
      if (!scheduledStartAt) {
        // Use GMT date/time when present (current S3 feed shape).
        scheduledStartAt = parseGmtDateTime(
          matchInfo["GMTMatchDate"] ?? matchInfo["MGDt"],
          matchInfo["GMTMatchTime"] ?? matchInfo["MGTm"],
        );
      }
      if (!scheduledStartAt && typeof matchInfo["MatchDate"] === "string") {
        scheduledStartAt = parseGmtDateTime(matchInfo["MatchDate"], matchInfo["MatchTime"]);
      }

      fixtures.push({
        entityType: "match",
        entityExternalId: `iplt20_${season}_${id}`,
        payload: {
          homeTeamSlug: slug(home.name || home.shortName || "tba"),
          awayTeamSlug: slug(away.name || away.shortName || "tba"),
          homeTeamExternalId: home.externalId,
          awayTeamExternalId: away.externalId,
          homeTeamName: home.name || undefined,
          awayTeamName: away.name || undefined,
          homeTeamShort: home.shortName || undefined,
          awayTeamShort: away.shortName || undefined,
          venueName,
          venueCity,
          venueExternalId: venueExternalId || undefined,
          scheduledStartAt,
          officialMatchNumber:
            Number(matchInfo["matchNumber"] ?? matchInfo["MatchOrder"] ?? matchInfo["MO"] ?? 0) ||
            undefined,
          status: pickString(
            matchInfo["status"],
            matchInfo["MatchStatus"],
            matchInfo["MS"],
          ),
          title: pickString(matchInfo["matchDesc"], matchInfo["MatchName"], matchInfo["MN"]),
          resultText: pickString(matchInfo["Commentss"], matchInfo["Comments"], matchInfo["Cmts"]) || undefined,
          tossWinner: pickString(matchInfo["TossTeam"], matchInfo["TT"]) || undefined,
          tossDecision: pickString(matchInfo["TossDetails"], matchInfo["TD"]) || undefined,
        },
      });
    } catch (err) {
      warnings.push(`iplt20 fixture parse error: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return { data: fixtures, warnings };
}
