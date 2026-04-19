import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, type MutationCtx } from "./_generated/server";
import type { NormalizedFixture } from "./scrapers/parsers/iplt20Schedule.js";
import type { NormalizedStandingsRow } from "./scrapers/parsers/iplt20Standings.js";
import type { NormalizedLiveMatch } from "./scrapers/parsers/iplt20LiveMatches.js";
import type { NormalizedMatchSummary } from "./scrapers/parsers/iplt20MatchSummary.js";
import type {
  NormalizedSquadPlayer,
  NormalizedSquadTeam,
} from "./scrapers/parsers/iplt20CompetitionSquad.js";

type MappedStatus =
  | "scheduled"
  | "live"
  | "completed"
  | "abandoned"
  | "delayed"
  | "toss"
  | "innings_break";

/**
 * Map a free-form upstream status hint (iplt20.com / Sports Mechanic vocab) to
 * our enum. Common values: "Upcoming", "Live", "Post", "Result", "Abandoned".
 */
export function mapMatchStatus(hint: string): MappedStatus {
  const s = hint.toLowerCase();
  if (!s.trim()) return "scheduled";
  if (s.includes("innings break") || s.includes("innings_break")) return "innings_break";
  if (s.includes("toss")) return "toss";
  if (s.includes("abandon")) return "abandoned";
  if (s.includes("delay")) return "delayed";
  if (s.includes("live")) return "live";
  if (s === "post" || s === "result" || s.includes("complete") || s.includes("won")) {
    return "completed";
  }
  if (s === "upcoming" || s === "scheduled" || s === "fixture") return "scheduled";
  return "scheduled";
}

function teamSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "tba"
  );
}

async function ensureIplSeason(
  ctx: MutationCtx,
  year: number,
): Promise<{ seasonId: import("./_generated/dataModel").Id<"seasons"> }> {
  let tournament = await ctx.db
    .query("tournaments")
    .withIndex("by_slug", (q) => q.eq("slug", "ipl"))
    .unique();
  if (!tournament) {
    const tid = await ctx.db.insert("tournaments", {
      canonicalId: "tournament_ipl",
      slug: "ipl",
      name: "Indian Premier League",
      governingBody: "BCCI",
    });
    tournament = (await ctx.db.get(tid))!;
  }
  let season = await ctx.db
    .query("seasons")
    .withIndex("by_tournament_year", (q) =>
      q.eq("tournamentId", tournament._id).eq("year", year),
    )
    .unique();
  if (!season) {
    const sid = await ctx.db.insert("seasons", {
      canonicalId: `season_ipl_${year}`,
      tournamentId: tournament._id,
      year,
      displayName: `IPL ${year}`,
      status: "upcoming",
    });
    season = (await ctx.db.get(sid))!;
  }
  return { seasonId: season._id };
}

async function ensureTeam(
  ctx: MutationCtx,
  iplt20SourceId: import("./_generated/dataModel").Id<"sources">,
  externalId: string,
  name: string,
  shortName?: string,
): Promise<string> {
  const slug = teamSlug(name || shortName || externalId);
  const canonicalId = `team_${slug}`;
  const existing = await ctx.db
    .query("teams")
    .withIndex("by_canonicalId", (q) => q.eq("canonicalId", canonicalId))
    .unique();
  if (!existing) {
    await ctx.db.insert("teams", {
      canonicalId,
      name: name || slug,
      slug,
      shortName: shortName || undefined,
    });
  }
  if (externalId) {
    const eref = await ctx.db
      .query("externalRefs")
      .withIndex("by_source_external", (q) =>
        q.eq("sourceId", iplt20SourceId).eq("entityType", "team").eq("externalId", externalId),
      )
      .unique();
    if (!eref) {
      await ctx.db.insert("externalRefs", {
        canonicalId: `eref_${canonicalId}_iplt20_${externalId}`,
        entityType: "team",
        entityId: canonicalId,
        sourceId: iplt20SourceId,
        externalId,
      });
    }
  }
  return canonicalId;
}

export const recordRawFetch = internalMutation({
  args: {
    canonicalId: v.string(),
    sourceEndpointId: v.id("sourceEndpoints"),
    fetchedAt: v.number(),
    requestUrl: v.string(),
    statusCode: v.number(),
    contentHash: v.string(),
    stableHash: v.optional(v.string()),
    storageKey: v.string(),
    etag: v.optional(v.string()),
    lastModified: v.optional(v.string()),
    durationMs: v.number(),
  },
  returns: v.id("rawFetches"),
  handler: async (ctx, args) => {
    return await ctx.db.insert("rawFetches", {
      canonicalId: args.canonicalId,
      sourceEndpointId: args.sourceEndpointId,
      fetchedAt: args.fetchedAt,
      requestUrl: args.requestUrl,
      statusCode: args.statusCode,
      contentHash: args.contentHash,
      stableHash: args.stableHash,
      storageKey: args.storageKey,
      etag: args.etag,
      lastModified: args.lastModified,
      durationMs: args.durationMs,
    });
  },
});

export const recordNormalizedRecord = internalMutation({
  args: {
    canonicalId: v.string(),
    sourceId: v.id("sources"),
    entityType: v.union(
      v.literal("tournament"),
      v.literal("season"),
      v.literal("match"),
      v.literal("team"),
      v.literal("player"),
      v.literal("squadMembership"),
      v.literal("ballEvent"),
      v.literal("scoreSnapshot"),
      v.literal("standings_row"),
      v.literal("innings"),
    ),
    entityExternalId: v.string(),
    observedAt: v.number(),
    payload: v.any(),
    hash: v.string(),
    rawFetchId: v.optional(v.id("rawFetches")),
  },
  returns: v.id("normalizedRecords"),
  handler: async (ctx, args) => {
    return await ctx.db.insert("normalizedRecords", {
      canonicalId: args.canonicalId,
      sourceId: args.sourceId,
      entityType: args.entityType,
      entityExternalId: args.entityExternalId,
      observedAt: args.observedAt,
      payload: args.payload,
      hash: args.hash,
      rawFetchId: args.rawFetchId,
    });
  },
});

export const recordDeadLetter = internalMutation({
  args: {
    canonicalId: v.string(),
    sourceId: v.id("sources"),
    stage: v.string(),
    error: v.string(),
    payload: v.optional(v.any()),
    rawFetchId: v.optional(v.id("rawFetches")),
    createdAt: v.number(),
  },
  returns: v.id("deadLetterQueue"),
  handler: async (ctx, args) => {
    return await ctx.db.insert("deadLetterQueue", {
      canonicalId: args.canonicalId,
      sourceId: args.sourceId,
      stage: args.stage,
      error: args.error,
      payload: args.payload,
      rawFetchId: args.rawFetchId,
      createdAt: args.createdAt,
    });
  },
});

export const applyFixturesBatch = internalMutation({
  args: {
    seasonYear: v.number(),
    fixtures: v.array(v.any()),
    iplt20SourceId: v.id("sources"),
  },
  returns: v.object({ upsertedMatches: v.number(), warnings: v.array(v.string()) }),
  handler: async (ctx, args) => {
    const warnings: string[] = [];
    const year = args.seasonYear;
    const fixtures = args.fixtures as NormalizedFixture[];

    let tournament = await ctx.db
      .query("tournaments")
      .withIndex("by_slug", (q) => q.eq("slug", "ipl"))
      .unique();
    if (!tournament) {
      const tid = await ctx.db.insert("tournaments", {
        canonicalId: "tournament_ipl",
        slug: "ipl",
        name: "Indian Premier League",
        governingBody: "BCCI",
      });
      tournament = (await ctx.db.get(tid))!;
    }

    let season = await ctx.db
      .query("seasons")
      .withIndex("by_tournament_year", (q) =>
        q.eq("tournamentId", tournament._id).eq("year", year),
      )
      .unique();
    if (!season) {
      const sid = await ctx.db.insert("seasons", {
        canonicalId: `season_ipl_${year}`,
        tournamentId: tournament._id,
        year,
        displayName: `IPL ${year}`,
        status: "upcoming",
      });
      season = (await ctx.db.get(sid))!;
    }
    if (!season) {
      throw new Error("Failed to resolve IPL season row");
    }
    const seasonRow = season;

    const iplt20SourceId = args.iplt20SourceId;

    async function upsertTeam(slug: string, nameHint: string): Promise<string> {
      const canonicalId = `team_${slug}`;
      const existing = await ctx.db
        .query("teams")
        .withIndex("by_canonicalId", (q) => q.eq("canonicalId", canonicalId))
        .unique();
      if (existing) return canonicalId;
      await ctx.db.insert("teams", {
        canonicalId,
        name: nameHint || slug,
        slug,
      });
      const eref = await ctx.db
        .query("externalRefs")
        .withIndex("by_source_external", (q) =>
          q.eq("sourceId", iplt20SourceId).eq("entityType", "team").eq("externalId", slug),
        )
        .unique();
      if (!eref) {
        await ctx.db.insert("externalRefs", {
          canonicalId: `eref_${canonicalId}_iplt20`,
          entityType: "team",
          entityId: canonicalId,
          sourceId: iplt20SourceId,
          externalId: slug,
        });
      }
      const ts = await ctx.db
        .query("teamSeasons")
        .withIndex("by_team_season", (q) =>
          q.eq("teamId", canonicalId).eq("seasonId", seasonRow._id),
        )
        .unique();
      if (!ts) {
        await ctx.db.insert("teamSeasons", {
          canonicalId: `ts_${canonicalId}_${year}`,
          teamId: canonicalId,
          seasonId: seasonRow._id,
        });
      }
      return canonicalId;
    }

    let n = 0;
    for (const f of fixtures) {
      if (f.entityType !== "match") continue;
      const p = f.payload;
      const homeId = await upsertTeam(p.homeTeamSlug, p.homeTeamSlug);
      const awayId = await upsertTeam(p.awayTeamSlug, p.awayTeamSlug);

      const matchCanonical = f.entityExternalId;
      const m = matchCanonical.match(/iplt20_\d+_(.+)$/);
      const iplt20MatchId = m?.[1] ?? "";

      const existingMatch = await ctx.db
        .query("matches")
        .withIndex("by_canonicalId", (q) => q.eq("canonicalId", matchCanonical))
        .unique();

      const status = mapMatchStatus(p.status);
      const row = {
        canonicalId: matchCanonical,
        seasonId: seasonRow._id,
        displayTitle: p.title || `${p.homeTeamSlug} vs ${p.awayTeamSlug}`,
        homeTeamId: homeId,
        awayTeamId: awayId,
        venueId: undefined,
        scheduledStartAt: p.scheduledStartAt || Date.now(),
        status,
        officialMatchNumber: p.officialMatchNumber,
        lastCanonicalSeq: 0,
        lastUpdatedAt: Date.now(),
        iplt20MatchId: iplt20MatchId || undefined,
        pollingMatch: status === "live" || status === "toss" || status === "innings_break",
        pollingLive: status === "live",
      };

      if (existingMatch) {
        await ctx.db.patch(existingMatch._id, {
          displayTitle: row.displayTitle,
          status: row.status,
          scheduledStartAt: row.scheduledStartAt,
          lastUpdatedAt: Date.now(),
          pollingMatch: row.pollingMatch,
          pollingLive: row.pollingLive,
          iplt20MatchId: row.iplt20MatchId,
        });
      } else {
        await ctx.db.insert("matches", row);
      }
      if (row.pollingMatch) {
        await ctx.scheduler.runAfter(0, internal.matchPoller.tick, {
          matchCanonicalId: matchCanonical,
        });
      }
      if (row.pollingLive) {
        await ctx.scheduler.runAfter(0, internal.livePoller.tick, {
          matchCanonicalId: matchCanonical,
        });
      }
      n++;
    }

    return { upsertedMatches: n, warnings };
  },
});

/**
 * Upserts the per-source endpoint catalog row for a given URL pattern.
 * Idempotent: returns the same id on repeated calls.
 */
export const ensureSourceEndpoint = internalMutation({
  args: {
    sourceId: v.id("sources"),
    kind: v.union(
      v.literal("fixtures"),
      v.literal("team"),
      v.literal("squad"),
      v.literal("player"),
      v.literal("match"),
      v.literal("stats"),
      v.literal("standings"),
      v.literal("announcement"),
      v.literal("live"),
    ),
    canonicalId: v.string(),
    urlPattern: v.string(),
    parserVersion: v.string(),
    pollProfile: v.optional(v.string()),
  },
  returns: v.id("sourceEndpoints"),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("sourceEndpoints")
      .withIndex("by_canonicalId", (q) => q.eq("canonicalId", args.canonicalId))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, {
        urlPattern: args.urlPattern,
        parserVersion: args.parserVersion,
        pollProfile: args.pollProfile,
      });
      return existing._id;
    }
    return await ctx.db.insert("sourceEndpoints", {
      canonicalId: args.canonicalId,
      sourceId: args.sourceId,
      kind: args.kind,
      urlPattern: args.urlPattern,
      parserVersion: args.parserVersion,
      pollProfile: args.pollProfile,
    });
  },
});

export const applyStandings = internalMutation({
  args: {
    seasonYear: v.number(),
    rows: v.array(v.any()),
    iplt20SourceId: v.id("sources"),
  },
  returns: v.object({ upserted: v.number(), warnings: v.array(v.string()) }),
  handler: async (ctx, args) => {
    const warnings: string[] = [];
    const { seasonId } = await ensureIplSeason(ctx, args.seasonYear);
    const rows = args.rows as NormalizedStandingsRow[];
    let n = 0;
    for (const r of rows) {
      const teamCanonical = await ensureTeam(
        ctx,
        args.iplt20SourceId,
        r.teamExternalId,
        r.teamName,
        r.teamCode,
      );
      const ts = await ctx.db
        .query("teamSeasons")
        .withIndex("by_team_season", (q) =>
          q.eq("teamId", teamCanonical).eq("seasonId", seasonId),
        )
        .unique();
      if (!ts) {
        await ctx.db.insert("teamSeasons", {
          canonicalId: `ts_${teamCanonical}_${args.seasonYear}`,
          teamId: teamCanonical,
          seasonId,
        });
      }
      const canonicalId = `standings_${args.seasonYear}_${teamCanonical}`;
      const existing = await ctx.db
        .query("standingsRows")
        .withIndex("by_season_team", (q) =>
          q.eq("seasonId", seasonId).eq("teamId", teamCanonical),
        )
        .unique();
      const data = {
        canonicalId,
        seasonId,
        teamId: teamCanonical,
        played: r.played,
        won: r.won,
        lost: r.lost,
        noResult: r.noResult,
        points: r.points,
        netRunRate: r.netRunRate,
        position: r.position,
        qualifiedStatus: r.qualifiedStatus,
      };
      if (existing) {
        await ctx.db.patch(existing._id, data);
      } else {
        await ctx.db.insert("standingsRows", data);
      }
      n += 1;
    }
    if (n > 0) {
      const seasonDoc = await ctx.db.get(seasonId);
      if (seasonDoc && seasonDoc.status !== "live") {
        const totalGames = rows.reduce((acc, r) => acc + r.played, 0);
        if (totalGames > 0) {
          await ctx.db.patch(seasonId, { status: "live" });
        }
      }
    }
    return { upserted: n, warnings };
  },
});

export const applyCompetitionSquad = internalMutation({
  args: {
    seasonYear: v.number(),
    teams: v.array(v.any()),
    players: v.array(v.any()),
    iplt20SourceId: v.id("sources"),
  },
  returns: v.object({
    teamsUpserted: v.number(),
    playersUpserted: v.number(),
    membershipsUpserted: v.number(),
    warnings: v.array(v.string()),
  }),
  handler: async (ctx, args) => {
    const warnings: string[] = [];
    const { seasonId } = await ensureIplSeason(ctx, args.seasonYear);
    const teams = args.teams as NormalizedSquadTeam[];
    const players = args.players as NormalizedSquadPlayer[];

    const teamCanonicalByExternal = new Map<string, string>();
    let teamsUpserted = 0;
    for (const t of teams) {
      const canonical = await ensureTeam(
        ctx,
        args.iplt20SourceId,
        t.teamExternalId,
        t.teamName,
        t.teamCode,
      );
      teamCanonicalByExternal.set(t.teamExternalId, canonical);
      const ts = await ctx.db
        .query("teamSeasons")
        .withIndex("by_team_season", (q) =>
          q.eq("teamId", canonical).eq("seasonId", seasonId),
        )
        .unique();
      if (!ts) {
        await ctx.db.insert("teamSeasons", {
          canonicalId: `ts_${canonical}_${args.seasonYear}`,
          teamId: canonical,
          seasonId,
        });
      }
      teamsUpserted += 1;
    }

    let playersUpserted = 0;
    let membershipsUpserted = 0;
    for (const p of players) {
      if (!p.playerExternalId || !p.playerName) continue;
      const playerCanonical = `player_iplt20_${p.playerExternalId}`;
      const slug =
        p.playerName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") || `player-${p.playerExternalId}`;
      const existingPlayer = await ctx.db
        .query("players")
        .withIndex("by_canonicalId", (q) => q.eq("canonicalId", playerCanonical))
        .unique();
      const playerData = {
        canonicalId: playerCanonical,
        fullName: p.playerName,
        displayName: p.playerShortName || p.playerName,
        slug,
        battingStyle: p.battingStyle,
        bowlingStyle: p.bowlingStyle,
        primaryRole: p.role,
        profileImageUrl: p.playerImageUrl,
      };
      if (existingPlayer) {
        await ctx.db.patch(existingPlayer._id, playerData);
      } else {
        await ctx.db.insert("players", playerData);
      }
      playersUpserted += 1;

      const eref = await ctx.db
        .query("externalRefs")
        .withIndex("by_source_external", (q) =>
          q
            .eq("sourceId", args.iplt20SourceId)
            .eq("entityType", "player")
            .eq("externalId", p.playerExternalId),
        )
        .unique();
      if (!eref) {
        await ctx.db.insert("externalRefs", {
          canonicalId: `eref_${playerCanonical}_iplt20_${p.playerExternalId}`,
          entityType: "player",
          entityId: playerCanonical,
          sourceId: args.iplt20SourceId,
          externalId: p.playerExternalId,
        });
      }

      const teamCanonical =
        teamCanonicalByExternal.get(p.teamExternalId) ||
        (await ensureTeam(ctx, args.iplt20SourceId, p.teamExternalId, "", p.teamCode));

      const sm = await ctx.db
        .query("squadMemberships")
        .withIndex("by_player_season", (q) =>
          q.eq("playerId", playerCanonical).eq("seasonId", seasonId),
        )
        .unique();
      const smData = {
        canonicalId: `sm_${args.seasonYear}_${teamCanonical}_${playerCanonical}`,
        seasonId,
        teamId: teamCanonical,
        playerId: playerCanonical,
        status: "active" as const,
      };
      if (sm) {
        await ctx.db.patch(sm._id, smData);
      } else {
        await ctx.db.insert("squadMemberships", smData);
      }
      membershipsUpserted += 1;
    }

    return { teamsUpserted, playersUpserted, membershipsUpserted, warnings };
  },
});

export const applyMatchSummary = internalMutation({
  args: {
    seasonYear: v.number(),
    summary: v.any(),
    iplt20SourceId: v.id("sources"),
  },
  returns: v.object({ matchUpserted: v.boolean(), warnings: v.array(v.string()) }),
  handler: async (ctx, args) => {
    const warnings: string[] = [];
    const summary = args.summary as NormalizedMatchSummary;
    if (!summary?.matchExternalId) {
      warnings.push("applyMatchSummary: missing matchExternalId");
      return { matchUpserted: false, warnings };
    }
    const { seasonId } = await ensureIplSeason(ctx, args.seasonYear);
    const homeId = await ensureTeam(
      ctx,
      args.iplt20SourceId,
      summary.homeTeamExternalId,
      summary.homeTeamName,
      summary.homeTeamCode,
    );
    const awayId = await ensureTeam(
      ctx,
      args.iplt20SourceId,
      summary.awayTeamExternalId,
      summary.awayTeamName,
      summary.awayTeamCode,
    );

    const matchCanonical = `iplt20_${args.seasonYear}_${summary.matchExternalId}`;
    const status = mapMatchStatus(summary.status);
    const existingMatch = await ctx.db
      .query("matches")
      .withIndex("by_canonicalId", (q) => q.eq("canonicalId", matchCanonical))
      .unique();
    const winnerTeamId = summary.winnerTeamId
      ? await ensureTeam(ctx, args.iplt20SourceId, summary.winnerTeamId, "", undefined)
      : undefined;
    const desired = {
      displayTitle: summary.matchName || `${homeId} vs ${awayId}`,
      homeTeamId: homeId,
      awayTeamId: awayId,
      scheduledStartAt: summary.scheduledStartAt || Date.now(),
      status,
      iplt20MatchId: summary.matchExternalId,
      pollingMatch: status === "live" || status === "toss" || status === "innings_break",
      pollingLive: status === "live",
      winnerTeamId,
    };
    if (existingMatch) {
      const changed =
        existingMatch.displayTitle !== desired.displayTitle ||
        existingMatch.homeTeamId !== desired.homeTeamId ||
        existingMatch.awayTeamId !== desired.awayTeamId ||
        existingMatch.status !== desired.status ||
        existingMatch.iplt20MatchId !== desired.iplt20MatchId ||
        (existingMatch.pollingMatch ?? false) !== desired.pollingMatch ||
        (existingMatch.pollingLive ?? false) !== desired.pollingLive ||
        (existingMatch.winnerTeamId ?? undefined) !== desired.winnerTeamId;
      if (!changed) {
        return { matchUpserted: false, warnings };
      }
      await ctx.db.patch(existingMatch._id, {
        ...desired,
        lastUpdatedAt: Date.now(),
      });
    } else {
      await ctx.db.insert("matches", {
        ...desired,
        lastUpdatedAt: Date.now(),
        canonicalId: matchCanonical,
        seasonId,
        lastCanonicalSeq: 0,
      });
    }

    return { matchUpserted: true, warnings };
  },
});

/**
 * Bulk upsert from the season-wide live-matches feed.
 *
 * NOTE: this mutation is intentionally **idempotent and side-effect free** —
 * it only patches a row when one of the polled fields actually changed, and it
 * does NOT schedule any follow-up pollers. The cron sweep + matchPoller's own
 * self-rescheduling cover that. Doing both here used to fan out N×N writes per
 * cycle and trigger OCC retries on every `matches` document.
 */
export const applyLiveMatchesBatch = internalMutation({
  args: {
    seasonYear: v.number(),
    matches: v.array(v.any()),
    iplt20SourceId: v.id("sources"),
  },
  returns: v.object({ upserted: v.number(), warnings: v.array(v.string()) }),
  handler: async (ctx, args) => {
    const warnings: string[] = [];
    const { seasonId } = await ensureIplSeason(ctx, args.seasonYear);
    const items = args.matches as NormalizedLiveMatch[];
    const newlyLive: string[] = [];
    let n = 0;
    for (const m of items) {
      if (!m.matchExternalId) continue;
      const homeId = await ensureTeam(
        ctx,
        args.iplt20SourceId,
        m.homeTeamExternalId,
        m.homeTeamName,
        m.homeTeamCode,
      );
      const awayId = await ensureTeam(
        ctx,
        args.iplt20SourceId,
        m.awayTeamExternalId,
        m.awayTeamName,
        m.awayTeamCode,
      );
      const matchCanonical = `iplt20_${args.seasonYear}_${m.matchExternalId}`;
      const status = mapMatchStatus(m.status);
      const existing = await ctx.db
        .query("matches")
        .withIndex("by_canonicalId", (q) => q.eq("canonicalId", matchCanonical))
        .unique();
      const pollingMatch =
        status === "live" || status === "toss" || status === "innings_break";
      const pollingLive = status === "live";
      const desired = {
        displayTitle: m.matchName || `${m.homeTeamName} vs ${m.awayTeamName}`,
        homeTeamId: homeId,
        awayTeamId: awayId,
        scheduledStartAt: m.scheduledStartAt || Date.now(),
        status,
        iplt20MatchId: m.matchExternalId,
        pollingMatch,
        pollingLive,
      };
      if (existing) {
        const changed =
          existing.displayTitle !== desired.displayTitle ||
          existing.homeTeamId !== desired.homeTeamId ||
          existing.awayTeamId !== desired.awayTeamId ||
          existing.status !== desired.status ||
          existing.iplt20MatchId !== desired.iplt20MatchId ||
          (existing.pollingMatch ?? false) !== desired.pollingMatch ||
          (existing.pollingLive ?? false) !== desired.pollingLive;
        if (!changed) continue;
        const wasPollingMatch =
          existing.status === "live" ||
          existing.status === "toss" ||
          existing.status === "innings_break";
        if (pollingMatch && !wasPollingMatch) newlyLive.push(matchCanonical);
        await ctx.db.patch(existing._id, {
          ...desired,
          lastUpdatedAt: Date.now(),
        });
      } else {
        if (pollingMatch) newlyLive.push(matchCanonical);
        await ctx.db.insert("matches", {
          ...desired,
          lastUpdatedAt: Date.now(),
          canonicalId: matchCanonical,
          seasonId,
          lastCanonicalSeq: 0,
        });
      }
      n += 1;
    }
    // Kickstart matchPoller for newly-live matches only. matchPoller
    // self-reschedules from there, so this is a one-shot promotion, not
    // a per-cycle fan-out.
    for (const id of newlyLive) {
      await ctx.scheduler.runAfter(0, internal.matchPoller.tick, {
        matchCanonicalId: id,
      });
    }
    if (newlyLive.length > 0 && process.env.SKIP_EXTERNAL_MATCH_LINK !== "1") {
      await ctx.scheduler.runAfter(2_000, internal.externalMatchLink.run, {
        seasonYear: args.seasonYear,
      });
    }
    return { upserted: n, warnings };
  },
});

export const patchMatchExternalIds = internalMutation({
  args: {
    patches: v.array(
      v.object({
        canonicalId: v.string(),
        cricbuzzMatchId: v.optional(v.string()),
        espnSeriesId: v.optional(v.string()),
        espnMatchId: v.optional(v.string()),
      }),
    ),
  },
  returns: v.object({ updated: v.number() }),
  handler: async (ctx, args) => {
    let updated = 0;
    for (const p of args.patches) {
      const m = await ctx.db
        .query("matches")
        .withIndex("by_canonicalId", (q) => q.eq("canonicalId", p.canonicalId))
        .unique();
      if (!m) continue;
      const nextCb = p.cricbuzzMatchId?.trim();
      const nextEs = p.espnSeriesId?.trim();
      const nextEm = p.espnMatchId?.trim();
      const patch: Record<string, unknown> = { lastUpdatedAt: Date.now() };
      if (nextCb) patch.cricbuzzMatchId = nextCb;
      if (nextEs) patch.espnSeriesId = nextEs;
      if (nextEm) patch.espnMatchId = nextEm;
      const changed =
        (patch.cricbuzzMatchId !== undefined && patch.cricbuzzMatchId !== m.cricbuzzMatchId) ||
        (patch.espnSeriesId !== undefined && patch.espnSeriesId !== m.espnSeriesId) ||
        (patch.espnMatchId !== undefined && patch.espnMatchId !== m.espnMatchId);
      if (changed) {
        await ctx.db.patch(m._id, patch);
        updated += 1;
      }
    }
    return { updated };
  },
});
