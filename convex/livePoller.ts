import { v } from "convex/values";
import { api, internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { ladderFetchText } from "./scrapers/lib/fetchLadder.js";
import { iplt20Urls, knownSeriesIds } from "./scrapers/lib/urls.js";
import { parseLiveMatchesJson } from "./scrapers/parsers/iplt20LiveMatches.js";

/**
 * Per-match live tick. Originally this poller pulled the season-wide live feed
 * and wrote per-match projections, but that races with both `livePoller.sweep`
 * (cron) and `matchPoller.tick` for the same `liveMatchProjections[matchId]`
 * row. We now treat this poller purely as a self-rescheduling heartbeat: it
 * verifies the match is still live and re-arms itself. All actual ingest work
 * is owned by `livePoller.sweep` (matches table) and `matchPoller.tick`
 * (per-match projection from the matchsummary feed), so there is exactly one
 * writer per row.
 */
export const tick = internalAction({
  args: { matchCanonicalId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const match = await ctx.runQuery(api.queries.getMatchByCanonicalId, {
      canonicalId: args.matchCanonicalId,
    });
    if (!match || match.status !== "live") {
      return null;
    }

    const intervalMs = Number.parseInt(process.env.LIVE_TICK_MS ?? "4000", 10) || 4000;
    await ctx.scheduler.runAfter(intervalMs, internal.livePoller.tick, {
      matchCanonicalId: args.matchCanonicalId,
    });
    return null;
  },
});

/**
 * Cron-driven sweep that pulls the season-wide live-matches feed and promotes
 * any active matches into the `matches` table. Runs whether or not a per-match
 * tick is already scheduled, so it self-heals after a deploy or scheduler miss.
 *
 * Does NOT write `liveMatchProjections` — `matchPoller.tick` owns that row so
 * there is a single writer per `matchId` and no OCC contention on the hot row.
 */
export const sweep = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const sources = await ctx.runMutation(internal.seed.ensureSources, {});
    const season = knownSeriesIds["2026"]?.iplt20Season ?? "2026";
    let url: string;
    try {
      url = iplt20Urls.liveMatches(season);
    } catch {
      return null;
    }
    const res = await ladderFetchText({ url, referer: iplt20Urls.home });
    if (!res.ok || !res.body) return null;
    let json: unknown;
    try {
      json = JSON.parse(res.body);
    } catch {
      return null;
    }
    const { data: live } = parseLiveMatchesJson(json);
    if (live.length === 0) return null;
    await ctx.runMutation(internal.ingest.applyLiveMatchesBatch, {
      seasonYear: Number(season),
      matches: live,
      iplt20SourceId: sources.iplt20,
    });
    return null;
  },
});
