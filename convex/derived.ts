import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";

/** Recompute derived stats (standings, leaderboards) — extend as data grows. */
export const recomputeStandings = internalMutation({
  args: { seasonId: v.id("seasons") },
  returns: v.null(),
  handler: async () => null,
});

/**
 * Re-arms match/live pollers for active fixtures so a transient scheduler miss
 * self-heals. We only look at matches that are currently in an active state
 * (live/toss/innings_break) and re-fire one tick for each. Both pollers are
 * idempotent and self-cancel when the match is no longer live, so an
 * occasional duplicate tick is cheap (it reads the row, sees no work, exits
 * or reschedules a single follow-up).
 *
 * IMPORTANT: do NOT scan `_scheduled_functions` here. That table can hold
 * thousands of pending entries during a backlog and a `.collect()` will blow
 * the mutation's read budget, causing the whole sweep to time out.
 */
export const livePromotionSweep = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const tournament = await ctx.db
      .query("tournaments")
      .withIndex("by_slug", (q) => q.eq("slug", "ipl"))
      .unique();
    if (!tournament) return null;
    const season = await ctx.db
      .query("seasons")
      .withIndex("by_tournament_year", (q) =>
        q.eq("tournamentId", tournament._id).eq("year", 2026),
      )
      .unique();
    if (!season) return null;
    const matches = await ctx.db
      .query("matches")
      .withIndex("by_season", (q) => q.eq("seasonId", season._id))
      .collect();

    for (const m of matches) {
      const isActive = ["live", "toss", "innings_break"].includes(m.status);
      if (isActive) {
        await ctx.scheduler.runAfter(0, internal.matchPoller.tick, {
          matchCanonicalId: m.canonicalId,
        });
      }
      if (m.status === "live" && m.pollingLive) {
        await ctx.scheduler.runAfter(0, internal.livePoller.tick, {
          matchCanonicalId: m.canonicalId,
        });
      }
    }
    return null;
  },
});
