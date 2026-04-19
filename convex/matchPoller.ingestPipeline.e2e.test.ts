/**
 * End-to-end data path: match row + Cricbuzz commentary JSON → ballEvents + matchEventLog.
 * (Network `matchPoller.tick` is not run here; this proves ingest + queries work for real payloads.)
 */
import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { convexFunctionModules as modules } from "../convex-test-modules";

describe("match commentary ingest pipeline (e2e)", () => {
  it("ingests commentaryList into ballEvents and exposes them via listCommentary", async () => {
    const t = convexTest(schema, modules);
    const matchId = "iplt20_2026_e2e_commentary";

    await t.run(async (ctx) => {
      const tid = await ctx.db.insert("tournaments", {
        canonicalId: "tournament_ipl_e2e",
        slug: "ipl-e2e",
        name: "IPL",
        governingBody: "BCCI",
      });
      const sid = await ctx.db.insert("seasons", {
        canonicalId: "season_ipl_2026_e2e",
        tournamentId: tid,
        year: 2026,
        displayName: "IPL 2026 e2e",
        status: "live",
      });
      await ctx.db.insert("matches", {
        canonicalId: matchId,
        seasonId: sid,
        homeTeamId: "team_a",
        awayTeamId: "team_b",
        scheduledStartAt: Date.now(),
        status: "toss",
        lastCanonicalSeq: 0,
        lastUpdatedAt: Date.now(),
        cricbuzzMatchId: "999001",
        iplt20MatchId: "2400",
        pollingMatch: true,
        pollingLive: false,
      });
    });

    const commentary = {
      commentaryList: [
        {
          commId: "e2e_1",
          inningsNumber: 1,
          overNumber: 2,
          ballNbr: 3,
          commText: "2 runs",
          totalRuns: 2,
          batsmanRuns: 2,
        },
        {
          commId: "e2e_2",
          inningsNumber: 1,
          overNumber: 2,
          ballNbr: 4,
          commText: "SIX over midwicket",
          totalRuns: 6,
          batsmanRuns: 6,
          event: "SIX",
        },
      ],
    };

    const r = await t.mutation(internal.liveIngest.applyCricbuzzCommentaryDelta, {
      matchCanonicalId: matchId,
      commentaryJson: JSON.stringify(commentary),
    });
    expect(r.newBalls).toBe(2);

    const page = await t.query(api.queries.listCommentary, {
      matchId,
      paginationOpts: { numItems: 10, cursor: null },
    });
    expect(page.page.length).toBeGreaterThanOrEqual(2);
    const six = page.page.find((b: { shortText?: string }) => (b.shortText ?? "").includes("midwicket"));
    expect(six).toBeDefined();
    expect((six as { totalRuns?: number }).totalRuns).toBe(6);

    const live = await t.query(api.queries.listLiveMatchEvents, { matchId, limit: 20 });
    const types = new Set(live.map((e) => e.type));
    expect(types.has("RUNS") || types.has("SIX")).toBe(true);
  });

  it("ingests legacy comm_lines shape (no commId)", async () => {
    const t = convexTest(schema, modules);
    const matchId = "iplt20_2026_e2e_legacy_lines";

    await t.run(async (ctx) => {
      const tid = await ctx.db.insert("tournaments", {
        canonicalId: "tournament_ipl_e2e2",
        slug: "ipl-e2e2",
        name: "IPL",
        governingBody: "BCCI",
      });
      const sid = await ctx.db.insert("seasons", {
        canonicalId: "season_ipl_2026_e2e2",
        tournamentId: tid,
        year: 2026,
        displayName: "IPL 2026 e2e2",
        status: "live",
      });
      await ctx.db.insert("matches", {
        canonicalId: matchId,
        seasonId: sid,
        homeTeamId: "team_a",
        awayTeamId: "team_b",
        scheduledStartAt: Date.now(),
        status: "innings_break",
        lastCanonicalSeq: 0,
        lastUpdatedAt: Date.now(),
        cricbuzzMatchId: "999002",
        pollingMatch: true,
        pollingLive: false,
      });
    });

    const legacy = {
      comm_lines: [
        { comm: "Dot ball", o_no: "4.1" },
        { comm: "FOUR through the covers", o_no: "4.2" },
      ],
    };

    const r = await t.mutation(internal.liveIngest.applyCricbuzzCommentaryDelta, {
      matchCanonicalId: matchId,
      commentaryJson: JSON.stringify(legacy),
    });
    expect(r.newBalls).toBe(2);

    const balls = await t.run(async (ctx) =>
      ctx.db
        .query("ballEvents")
        .withIndex("by_match_seq", (q) => q.eq("matchId", matchId))
        .collect(),
    );
    expect(balls).toHaveLength(2);
    expect(balls.some((b) => b.batRuns === 4)).toBe(true);
  });
});
