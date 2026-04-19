import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import { convexFunctionModules as modules } from "../convex-test-modules";

describe("derived.recomputeStandings", () => {
  it("returns null and does not throw on a fake season id", async () => {
    const t = convexTest(schema, modules);
    const fakeId = await t.run(async (ctx) =>
      ctx.db.insert("seasons", {
        canonicalId: "season_ipl_2026",
        tournamentId: (await ctx.db.insert("tournaments", {
          canonicalId: "t",
          slug: "ipl",
          name: "IPL",
          governingBody: "BCCI",
        })) as never,
        year: 2026,
        displayName: "IPL 2026",
        status: "upcoming",
      }),
    );
    const r = await t.mutation(internal.derived.recomputeStandings, { seasonId: fakeId });
    expect(r).toBeNull();
  });
});

describe("derived.livePromotionSweep", () => {
  it("returns null when there is no IPL tournament yet", async () => {
    const t = convexTest(schema, modules);
    const r = await t.mutation(internal.derived.livePromotionSweep, {});
    expect(r).toBeNull();
  });

  it("returns null when the tournament exists but the 2026 season does not", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) =>
      ctx.db.insert("tournaments", {
        canonicalId: "tournament_ipl",
        slug: "ipl",
        name: "Indian Premier League",
        governingBody: "BCCI",
      }),
    );
    const r = await t.mutation(internal.derived.livePromotionSweep, {});
    expect(r).toBeNull();
  });

  it("re-arms matchPoller for live/toss/innings_break matches", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const tid = await ctx.db.insert("tournaments", {
        canonicalId: "tournament_ipl",
        slug: "ipl",
        name: "Indian Premier League",
        governingBody: "BCCI",
      });
      const sid = await ctx.db.insert("seasons", {
        canonicalId: "season_ipl_2026",
        tournamentId: tid,
        year: 2026,
        displayName: "IPL 2026",
        status: "live",
      });
      await ctx.db.insert("matches", {
        canonicalId: "iplt20_2026_1",
        seasonId: sid,
        homeTeamId: "team_a",
        awayTeamId: "team_b",
        scheduledStartAt: Date.now(),
        status: "live",
        lastCanonicalSeq: 0,
        lastUpdatedAt: Date.now(),
        pollingMatch: true,
        pollingLive: true,
      });
      await ctx.db.insert("matches", {
        canonicalId: "iplt20_2026_2",
        seasonId: sid,
        homeTeamId: "team_a",
        awayTeamId: "team_b",
        scheduledStartAt: Date.now() + 60_000,
        status: "scheduled",
        lastCanonicalSeq: 0,
        lastUpdatedAt: Date.now(),
      });
    });
    await t.mutation(internal.derived.livePromotionSweep, {});
    const scheduled = await t.run(async (ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    const matchTickJobs = scheduled.filter((j) => /matchPoller(?:\.js)?:tick$/.test(j.name));
    const liveTickJobs = scheduled.filter((j) => /livePoller(?:\.js)?:tick$/.test(j.name));
    expect(matchTickJobs.length).toBe(1);
    expect(liveTickJobs.length).toBe(1);
  });

  it("does not schedule anything when there are no live matches", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const tid = await ctx.db.insert("tournaments", {
        canonicalId: "tournament_ipl",
        slug: "ipl",
        name: "Indian Premier League",
        governingBody: "BCCI",
      });
      const sid = await ctx.db.insert("seasons", {
        canonicalId: "season_ipl_2026",
        tournamentId: tid,
        year: 2026,
        displayName: "IPL 2026",
        status: "upcoming",
      });
      await ctx.db.insert("matches", {
        canonicalId: "iplt20_2026_1",
        seasonId: sid,
        homeTeamId: "team_a",
        awayTeamId: "team_b",
        scheduledStartAt: Date.now() + 60_000,
        status: "scheduled",
        lastCanonicalSeq: 0,
        lastUpdatedAt: Date.now(),
      });
    });
    await t.mutation(internal.derived.livePromotionSweep, {});
    const scheduled = await t.run(async (ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    expect(scheduled).toHaveLength(0);
  });
});

describe("promote.noop", () => {
  it("returns null", async () => {
    const t = convexTest(schema, modules);
    const r = await t.mutation(internal.promote.noop, {});
    expect(r).toBeNull();
  });
});
