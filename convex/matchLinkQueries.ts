import { v } from "convex/values";
import { internalQuery } from "./_generated/server";

export const listMatchesForExternalLink = internalQuery({
  args: { seasonYear: v.number() },
  returns: v.array(
    v.object({
      canonicalId: v.string(),
      scheduledStartAt: v.number(),
      homeTeamId: v.string(),
      awayTeamId: v.string(),
      homeSlug: v.string(),
      awaySlug: v.string(),
      cricbuzzMatchId: v.optional(v.string()),
      espnSeriesId: v.optional(v.string()),
      espnMatchId: v.optional(v.string()),
    }),
  ),
  handler: async (ctx, args) => {
    const tournament = await ctx.db
      .query("tournaments")
      .withIndex("by_slug", (q) => q.eq("slug", "ipl"))
      .unique();
    if (!tournament) return [];
    const season = await ctx.db
      .query("seasons")
      .withIndex("by_tournament_year", (q) =>
        q.eq("tournamentId", tournament._id).eq("year", args.seasonYear),
      )
      .unique();
    if (!season) return [];

    const matches = await ctx.db
      .query("matches")
      .withIndex("by_season", (q) => q.eq("seasonId", season._id))
      .collect();

    const out: Array<{
      canonicalId: string;
      scheduledStartAt: number;
      homeTeamId: string;
      awayTeamId: string;
      homeSlug: string;
      awaySlug: string;
      cricbuzzMatchId?: string;
      espnSeriesId?: string;
      espnMatchId?: string;
    }> = [];

    for (const m of matches) {
      const home = await ctx.db
        .query("teams")
        .withIndex("by_canonicalId", (q) => q.eq("canonicalId", m.homeTeamId))
        .unique();
      const away = await ctx.db
        .query("teams")
        .withIndex("by_canonicalId", (q) => q.eq("canonicalId", m.awayTeamId))
        .unique();
      out.push({
        canonicalId: m.canonicalId,
        scheduledStartAt: m.scheduledStartAt,
        homeTeamId: m.homeTeamId,
        awayTeamId: m.awayTeamId,
        homeSlug: home?.slug ?? "",
        awaySlug: away?.slug ?? "",
        cricbuzzMatchId: m.cricbuzzMatchId,
        espnSeriesId: m.espnSeriesId,
        espnMatchId: m.espnMatchId,
      });
    }
    return out;
  },
});
