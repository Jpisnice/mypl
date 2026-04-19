import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";

async function seasonByYear(ctx: QueryCtx, year: number) {
  const t = await ctx.db
    .query("tournaments")
    .withIndex("by_slug", (q) => q.eq("slug", "ipl"))
    .unique();
  if (!t) return null;
  return await ctx.db
    .query("seasons")
    .withIndex("by_tournament_year", (q) => q.eq("tournamentId", t._id).eq("year", year))
    .unique();
}

export const seasonMeta = query({
  args: { year: v.number() },
  returns: v.union(
    v.null(),
    v.object({
      seasonId: v.id("seasons"),
      tournamentId: v.id("tournaments"),
      displayName: v.string(),
    }),
  ),
  handler: async (ctx, args) => {
    const t = await ctx.db
      .query("tournaments")
      .withIndex("by_slug", (q) => q.eq("slug", "ipl"))
      .unique();
    if (!t) return null;
    const s = await ctx.db
      .query("seasons")
      .withIndex("by_tournament_year", (q) =>
        q.eq("tournamentId", t._id).eq("year", args.year),
      )
      .unique();
    if (!s) return null;
    return {
      seasonId: s._id,
      tournamentId: t._id,
      displayName: s.displayName,
    };
  },
});

const teamLite = v.object({
  canonicalId: v.string(),
  name: v.string(),
  shortName: v.optional(v.string()),
  abbr: v.optional(v.string()),
  slug: v.string(),
  primaryColor: v.optional(v.string()),
  secondaryColor: v.optional(v.string()),
});

const cricbuzzInningsScoreLite = v.object({
  runs: v.number(),
  wickets: v.number(),
  oversDisplay: v.string(),
  state: v.optional(v.string()),
  inningsId: v.optional(v.number()),
  battingTeamShortName: v.optional(v.string()),
});

async function teamLiteByCanonicalId(ctx: QueryCtx, canonicalId: string) {
  const t = await ctx.db
    .query("teams")
    .withIndex("by_canonicalId", (q) => q.eq("canonicalId", canonicalId))
    .unique();
  if (!t) return null;
  return {
    canonicalId: t.canonicalId,
    name: t.name,
    shortName: t.shortName,
    abbr: t.abbr,
    slug: t.slug,
    primaryColor: t.primaryColor,
    secondaryColor: t.secondaryColor,
  };
}

function readProjectionInningsScores(
  payload: unknown,
): Array<{ runs: number; wickets: number; oversDisplay: string; state?: string; inningsId?: number; battingTeamShortName?: string }> {
  if (!payload || typeof payload !== "object") return [];
  const mini = (payload as { cricbuzzMini?: unknown }).cricbuzzMini;
  if (!mini || typeof mini !== "object") return [];
  const arr = (mini as { inningsScores?: unknown }).inningsScores;
  if (!Array.isArray(arr)) return [];
  const out: Array<{ runs: number; wickets: number; oversDisplay: string; state?: string; inningsId?: number; battingTeamShortName?: string }> = [];
  for (const raw of arr) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    if (typeof r.runs !== "number" || typeof r.wickets !== "number") continue;
    out.push({
      runs: r.runs,
      wickets: r.wickets,
      oversDisplay: typeof r.oversDisplay === "string" ? r.oversDisplay : "",
      state: typeof r.state === "string" ? r.state : undefined,
      inningsId: typeof r.inningsId === "number" ? r.inningsId : undefined,
      battingTeamShortName:
        typeof r.battingTeamShortName === "string" ? r.battingTeamShortName : undefined,
    });
  }
  return out;
}

export const listLiveMatches = query({
  args: {},
  returns: v.array(
    v.object({
      canonicalId: v.string(),
      title: v.string(),
      status: v.string(),
      scheduledStartAt: v.number(),
      scoreline: v.optional(v.string()),
      statusText: v.optional(v.string()),
      home: v.union(v.null(), teamLite),
      away: v.union(v.null(), teamLite),
      inningsScores: v.array(cricbuzzInningsScoreLite),
    }),
  ),
  handler: async (ctx) => {
    const season = await seasonByYear(ctx, 2026);
    if (!season) return [];
    const matches = (await ctx.db
      .query("matches")
      .withIndex("by_season", (q) => q.eq("seasonId", season._id))
      .collect()).filter((m) =>
      ["live", "toss", "innings_break"].includes(m.status),
    );

    const out: Array<{
      canonicalId: string;
      title: string;
      status: string;
      scheduledStartAt: number;
      scoreline?: string;
      statusText?: string;
      home: { canonicalId: string; name: string; shortName?: string; abbr?: string; slug: string; primaryColor?: string; secondaryColor?: string } | null;
      away: { canonicalId: string; name: string; shortName?: string; abbr?: string; slug: string; primaryColor?: string; secondaryColor?: string } | null;
      inningsScores: Array<{ runs: number; wickets: number; oversDisplay: string; state?: string; inningsId?: number; battingTeamShortName?: string }>;
    }> = [];
    for (const m of matches) {
      const proj = await ctx.db
        .query("liveMatchProjections")
        .withIndex("by_matchId", (q) => q.eq("matchId", m.canonicalId))
        .unique();
      let scoreline: string | undefined;
      let statusText: string | undefined;
      if (proj?.payload && typeof proj.payload === "object") {
        const p = proj.payload as Record<string, unknown>;
        scoreline = typeof p.scoreline === "string" ? p.scoreline : undefined;
        statusText = typeof p.statusText === "string" ? p.statusText : undefined;
      }
      out.push({
        canonicalId: m.canonicalId,
        title: m.displayTitle ?? m.canonicalId,
        status: m.status,
        scheduledStartAt: m.scheduledStartAt,
        scoreline,
        statusText,
        home: await teamLiteByCanonicalId(ctx, m.homeTeamId),
        away: await teamLiteByCanonicalId(ctx, m.awayTeamId),
        inningsScores: readProjectionInningsScores(proj?.payload),
      });
    }
    return out;
  },
});

const fixtureRowValidator = v.object({
  canonicalId: v.string(),
  title: v.string(),
  status: v.string(),
  scheduledStartAt: v.number(),
  home: v.union(v.null(), teamLite),
  away: v.union(v.null(), teamLite),
});

async function enrichFixtureRow(
  ctx: QueryCtx,
  m: { canonicalId: string; displayTitle?: string; status: string; scheduledStartAt: number; homeTeamId: string; awayTeamId: string },
) {
  return {
    canonicalId: m.canonicalId,
    title: m.displayTitle ?? m.canonicalId,
    status: m.status,
    scheduledStartAt: m.scheduledStartAt,
    home: await teamLiteByCanonicalId(ctx, m.homeTeamId),
    away: await teamLiteByCanonicalId(ctx, m.awayTeamId),
  };
}

export const listFixturesForDay = query({
  args: {
    seasonYear: v.number(),
    dayStartMs: v.number(),
  },
  returns: v.array(fixtureRowValidator),
  handler: async (ctx, args) => {
    const season = await seasonByYear(ctx, args.seasonYear);
    if (!season) return [];
    const end = args.dayStartMs + 86_400_000;
    const all = await ctx.db
      .query("matches")
      .withIndex("by_season", (q) => q.eq("seasonId", season._id))
      .collect();
    const filtered = all
      .filter((m) => m.scheduledStartAt >= args.dayStartMs && m.scheduledStartAt < end)
      .sort((a, b) => a.scheduledStartAt - b.scheduledStartAt);
    const out = [];
    for (const m of filtered) out.push(await enrichFixtureRow(ctx, m));
    return out;
  },
});

export const listSeasonMatches = query({
  args: { seasonYear: v.number() },
  returns: v.array(fixtureRowValidator),
  handler: async (ctx, args) => {
    const season = await seasonByYear(ctx, args.seasonYear);
    if (!season) return [];
    const all = await ctx.db
      .query("matches")
      .withIndex("by_season", (q) => q.eq("seasonId", season._id))
      .collect();
    const sorted = all.sort((a, b) => a.scheduledStartAt - b.scheduledStartAt);
    const out = [];
    for (const m of sorted) out.push(await enrichFixtureRow(ctx, m));
    return out;
  },
});

export const getMatchByCanonicalId = query({
  args: { canonicalId: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      _id: v.id("matches"),
      canonicalId: v.string(),
      displayTitle: v.optional(v.string()),
      status: v.string(),
      scheduledStartAt: v.number(),
      homeTeamId: v.string(),
      awayTeamId: v.string(),
      iplt20MatchId: v.optional(v.string()),
      cricbuzzMatchId: v.optional(v.string()),
      espnSeriesId: v.optional(v.string()),
      espnMatchId: v.optional(v.string()),
      pollingMatch: v.optional(v.boolean()),
      pollingLive: v.optional(v.boolean()),
    }),
  ),
  handler: async (ctx, args) => {
    const m = await ctx.db
      .query("matches")
      .withIndex("by_canonicalId", (q) => q.eq("canonicalId", args.canonicalId))
      .unique();
    if (!m) return null;
    return {
      _id: m._id,
      canonicalId: m.canonicalId,
      displayTitle: m.displayTitle,
      status: m.status,
      scheduledStartAt: m.scheduledStartAt,
      homeTeamId: m.homeTeamId,
      awayTeamId: m.awayTeamId,
      iplt20MatchId: m.iplt20MatchId,
      cricbuzzMatchId: m.cricbuzzMatchId,
      espnSeriesId: m.espnSeriesId,
      espnMatchId: m.espnMatchId,
      pollingMatch: m.pollingMatch,
      pollingLive: m.pollingLive,
    };
  },
});

export const getLiveProjection = query({
  args: { canonicalId: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      matchId: v.string(),
      payload: v.any(),
      seq: v.number(),
      updatedAt: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    const p = await ctx.db
      .query("liveMatchProjections")
      .withIndex("by_matchId", (q) => q.eq("matchId", args.canonicalId))
      .unique();
    if (!p) return null;
    return { matchId: p.matchId, payload: p.payload, seq: p.seq, updatedAt: p.updatedAt };
  },
});

const matchEventRowValidator = v.object({
  seq: v.number(),
  emittedAt: v.number(),
  type: v.string(),
  payload: v.any(),
});

function mapMatchEventRows(
  rows: Array<{ seq: number; emittedAt: number; type: string; payload: unknown }>,
) {
  return rows.map((r) => ({
    seq: r.seq,
    emittedAt: r.emittedAt,
    type: r.type,
    payload: r.payload,
  }));
}

export const listMatchEventsSince = query({
  args: {
    matchId: v.string(),
    afterSeq: v.number(),
    limit: v.number(),
    types: v.optional(v.array(v.string())),
    direction: v.optional(v.union(v.literal("asc"), v.literal("desc"))),
  },
  returns: v.array(matchEventRowValidator),
  handler: async (ctx, args) => {
    const lim = Math.min(Math.max(1, args.limit), 200);
    const direction = args.direction ?? "asc";
    const types = (args.types ?? []).filter((t) => t.trim().length > 0);

    if (types.length === 0) {
      if (direction === "asc") {
        const rows = await ctx.db
          .query("matchEventLog")
          .withIndex("by_match_seq", (q) =>
            q.eq("matchId", args.matchId).gt("seq", args.afterSeq),
          )
          .order("asc")
          .take(lim);
        return mapMatchEventRows(rows);
      }
      const rows = await ctx.db
        .query("matchEventLog")
        .withIndex("by_match_seq", (q) =>
          args.afterSeq > 0
            ? q.eq("matchId", args.matchId).lt("seq", args.afterSeq)
            : q.eq("matchId", args.matchId),
        )
        .order("desc")
        .take(lim);
      return mapMatchEventRows(rows);
    }

    const buckets: Array<
      Array<{ seq: number; emittedAt: number; type: string; payload: unknown }>
    > = [];
    for (const t of types) {
      if (direction === "asc") {
        const rows = await ctx.db
          .query("matchEventLog")
          .withIndex("by_match_type_seq", (q) =>
            q.eq("matchId", args.matchId).eq("type", t).gt("seq", args.afterSeq),
          )
          .order("asc")
          .take(lim);
        buckets.push(rows);
      } else {
        const rows = await ctx.db
          .query("matchEventLog")
          .withIndex("by_match_type_seq", (q) =>
            args.afterSeq > 0
              ? q.eq("matchId", args.matchId).eq("type", t).lt("seq", args.afterSeq)
              : q.eq("matchId", args.matchId).eq("type", t),
          )
          .order("desc")
          .take(lim);
        buckets.push(rows);
      }
    }

    const merged = buckets.flat();
    merged.sort((a, b) => (direction === "asc" ? a.seq - b.seq : b.seq - a.seq));
    const seen = new Set<number>();
    const deduped: typeof merged = [];
    for (const row of merged) {
      if (seen.has(row.seq)) continue;
      seen.add(row.seq);
      deduped.push(row);
      if (deduped.length >= lim) break;
    }
    return mapMatchEventRows(deduped);
  },
});

/** Latest match events (newest first) for live ticker UIs. */
export const listLiveMatchEvents = query({
  args: {
    matchId: v.string(),
    limit: v.number(),
  },
  returns: v.array(matchEventRowValidator),
  handler: async (ctx, args) => {
    const lim = Math.min(Math.max(1, args.limit), 200);
    const rows = await ctx.db
      .query("matchEventLog")
      .withIndex("by_match_seq", (q) => q.eq("matchId", args.matchId))
      .order("desc")
      .take(lim);
    return mapMatchEventRows(rows);
  },
});

export const listScorecard = query({
  args: {
    matchId: v.string(),
    inningsNumber: v.number(),
  },
  returns: v.object({
    innings: v.array(v.any()),
    recentBalls: v.array(v.any()),
  }),
  handler: async (ctx, args) => {
    const innings = await ctx.db
      .query("innings")
      .withIndex("by_match_number", (q) =>
        q.eq("matchId", args.matchId).eq("number", args.inningsNumber),
      )
      .collect();
    const balls = await ctx.db
      .query("ballEvents")
      .withIndex("by_match_innings_seq", (q) =>
        q.eq("matchId", args.matchId).eq("inningsNumber", args.inningsNumber),
      )
      .order("desc")
      .take(12);
    return { innings, recentBalls: balls };
  },
});

export const listCommentary = query({
  args: {
    matchId: v.string(),
    paginationOpts: paginationOptsValidator,
  },
  returns: v.object({
    page: v.array(v.any()),
    isDone: v.boolean(),
    continueCursor: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, args) => {
    const res = await ctx.db
      .query("ballEvents")
      .withIndex("by_match_seq", (q) => q.eq("matchId", args.matchId))
      .order("desc")
      .paginate(args.paginationOpts);
    return { page: res.page, isDone: res.isDone, continueCursor: res.continueCursor };
  },
});

export const listStandings = query({
  args: { seasonYear: v.number() },
  returns: v.array(
    v.object({
      teamId: v.string(),
      teamName: v.string(),
      teamSlug: v.optional(v.string()),
      teamShortName: v.optional(v.string()),
      teamAbbr: v.optional(v.string()),
      primaryColor: v.optional(v.string()),
      secondaryColor: v.optional(v.string()),
      position: v.number(),
      played: v.number(),
      won: v.number(),
      lost: v.number(),
      noResult: v.number(),
      points: v.number(),
      netRunRate: v.number(),
      qualifiedStatus: v.optional(v.string()),
    }),
  ),
  handler: async (ctx, args) => {
    const season = await seasonByYear(ctx, args.seasonYear);
    if (!season) return [];
    const rows = await ctx.db
      .query("standingsRows")
      .withIndex("by_season", (q) => q.eq("seasonId", season._id))
      .collect();
    const enriched = [];
    for (const r of rows.sort((a, b) => a.position - b.position)) {
      const team = await ctx.db
        .query("teams")
        .withIndex("by_canonicalId", (q) => q.eq("canonicalId", r.teamId))
        .unique();
      enriched.push({
        teamId: r.teamId,
        teamName: team?.name ?? r.teamId,
        teamSlug: team?.slug,
        teamShortName: team?.shortName,
        teamAbbr: team?.abbr,
        primaryColor: team?.primaryColor,
        secondaryColor: team?.secondaryColor,
        position: r.position,
        played: r.played,
        won: r.won,
        lost: r.lost,
        noResult: r.noResult,
        points: r.points,
        netRunRate: r.netRunRate,
        qualifiedStatus: r.qualifiedStatus,
      });
    }
    return enriched;
  },
});

/** Both teams for a match, enriched with colors/abbreviations for UI rendering. */
export const getMatchTeams = query({
  args: { canonicalId: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      home: v.union(v.null(), teamLite),
      away: v.union(v.null(), teamLite),
    }),
  ),
  handler: async (ctx, args) => {
    const m = await ctx.db
      .query("matches")
      .withIndex("by_canonicalId", (q) => q.eq("canonicalId", args.canonicalId))
      .unique();
    if (!m) return null;
    return {
      home: await teamLiteByCanonicalId(ctx, m.homeTeamId),
      away: await teamLiteByCanonicalId(ctx, m.awayTeamId),
    };
  },
});

const playerLiteValidator = v.object({
  canonicalId: v.string(),
  fullName: v.string(),
  displayName: v.optional(v.string()),
  slug: v.string(),
  primaryRole: v.optional(v.string()),
  isOverseas: v.optional(v.boolean()),
  profileImageUrl: v.optional(v.string()),
});

/** Batch fetch player profiles by canonical IDs (used for scorecard/commentary avatars). */
export const getPlayersByIds = query({
  args: { canonicalIds: v.array(v.string()) },
  returns: v.array(playerLiteValidator),
  handler: async (ctx, args) => {
    const out: Array<{
      canonicalId: string;
      fullName: string;
      displayName?: string;
      slug: string;
      primaryRole?: string;
      isOverseas?: boolean;
      profileImageUrl?: string;
    }> = [];
    const seen = new Set<string>();
    for (const id of args.canonicalIds) {
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const p = await ctx.db
        .query("players")
        .withIndex("by_canonicalId", (q) => q.eq("canonicalId", id))
        .unique();
      if (!p) continue;
      out.push({
        canonicalId: p.canonicalId,
        fullName: p.fullName,
        displayName: p.displayName,
        slug: p.slug,
        primaryRole: p.primaryRole,
        isOverseas: p.isOverseas,
        profileImageUrl: p.profileImageUrl,
      });
    }
    return out;
  },
});

export const getTeamBySlug = query({
  args: { slug: v.string() },
  returns: v.union(v.null(), v.any()),
  handler: async (ctx, args) => {
    return await ctx.db
      .query("teams")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique();
  },
});

export const getPlayerBySlug = query({
  args: { slug: v.string() },
  returns: v.union(v.null(), v.any()),
  handler: async (ctx, args) => {
    return await ctx.db
      .query("players")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .unique();
  },
});

/** Standings row for a single team in a season — used on team page. */
export const getTeamStandingForSeason = query({
  args: { teamCanonicalId: v.string(), seasonYear: v.number() },
  returns: v.union(
    v.null(),
    v.object({
      position: v.number(),
      played: v.number(),
      won: v.number(),
      lost: v.number(),
      noResult: v.number(),
      points: v.number(),
      netRunRate: v.number(),
      qualifiedStatus: v.optional(v.string()),
    }),
  ),
  handler: async (ctx, args) => {
    const season = await seasonByYear(ctx, args.seasonYear);
    if (!season) return null;
    const row = await ctx.db
      .query("standingsRows")
      .withIndex("by_season_team", (q) =>
        q.eq("seasonId", season._id).eq("teamId", args.teamCanonicalId),
      )
      .unique();
    if (!row) return null;
    return {
      position: row.position,
      played: row.played,
      won: row.won,
      lost: row.lost,
      noResult: row.noResult,
      points: row.points,
      netRunRate: row.netRunRate,
      qualifiedStatus: row.qualifiedStatus,
    };
  },
});

/** Active squad for a team in a season — used on team page. */
export const listTeamSquad = query({
  args: { teamCanonicalId: v.string(), seasonYear: v.number() },
  returns: v.array(
    v.object({
      canonicalId: v.string(),
      fullName: v.string(),
      displayName: v.optional(v.string()),
      slug: v.string(),
      primaryRole: v.optional(v.string()),
      isOverseas: v.optional(v.boolean()),
      profileImageUrl: v.optional(v.string()),
      shirtNumber: v.optional(v.number()),
    }),
  ),
  handler: async (ctx, args) => {
    const season = await seasonByYear(ctx, args.seasonYear);
    if (!season) return [];
    const memberships = await ctx.db
      .query("squadMemberships")
      .withIndex("by_team_season", (q) =>
        q.eq("teamId", args.teamCanonicalId).eq("seasonId", season._id),
      )
      .collect();
    const out = [];
    for (const m of memberships) {
      const p = await ctx.db
        .query("players")
        .withIndex("by_canonicalId", (q) => q.eq("canonicalId", m.playerId))
        .unique();
      if (!p) continue;
      out.push({
        canonicalId: p.canonicalId,
        fullName: p.fullName,
        displayName: p.displayName,
        slug: p.slug,
        primaryRole: p.primaryRole,
        isOverseas: p.isOverseas,
        profileImageUrl: p.profileImageUrl,
        shirtNumber: m.shirtNumber,
      });
    }
    return out.sort((a, b) =>
      (a.displayName ?? a.fullName).localeCompare(b.displayName ?? b.fullName),
    );
  },
});
