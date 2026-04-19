import { convexTest } from "convex-test";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import { convexFunctionModules as modules } from "../convex-test-modules";

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      new Response("[]", { status: 200, headers: { "content-type": "application/json" } }),
    ),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function insertMatch(
  t: ReturnType<typeof convexTest>,
  status:
    | "scheduled"
    | "live"
    | "completed"
    | "abandoned"
    | "delayed"
    | "toss"
    | "innings_break",
  canonicalId = "iplt20_2026_2432",
) {
  await t.run(async (ctx) => {
    const tid = await ctx.db.insert("tournaments", {
      canonicalId: "tournament_ipl",
      slug: "ipl",
      name: "IPL",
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
      canonicalId,
      seasonId: sid,
      homeTeamId: "team_a",
      awayTeamId: "team_b",
      scheduledStartAt: Date.now(),
      status,
      lastCanonicalSeq: 0,
      lastUpdatedAt: Date.now(),
    });
  });
}

describe("livePoller.tick", () => {
  it("returns null and does not schedule when the match does not exist", async () => {
    const t = convexTest(schema, modules);
    const r = await t.action(internal.livePoller.tick, {
      matchCanonicalId: "missing",
    });
    expect(r).toBeNull();
    const sched = await t.run(async (ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    expect(sched).toHaveLength(0);
  });

  it("does not schedule when the match is not live (e.g. scheduled)", async () => {
    const t = convexTest(schema, modules);
    await insertMatch(t, "scheduled");
    await t.action(internal.livePoller.tick, { matchCanonicalId: "iplt20_2026_2432" });
    const sched = await t.run(async (ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    expect(sched).toHaveLength(0);
  });

  it("does not schedule when the match is completed/abandoned", async () => {
    const t = convexTest(schema, modules);
    await insertMatch(t, "completed", "iplt20_2026_done");
    await t.action(internal.livePoller.tick, { matchCanonicalId: "iplt20_2026_done" });
    const sched = await t.run(async (ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    expect(sched).toHaveLength(0);
  });

  it("re-schedules another livePoller.tick when the match is live", async () => {
    const t = convexTest(schema, modules);
    await insertMatch(t, "live");
    process.env.LIVE_TICK_MS = "500";
    await t.action(internal.livePoller.tick, { matchCanonicalId: "iplt20_2026_2432" });
    const sched = await t.run(async (ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    expect(sched).toHaveLength(1);
    expect(sched[0]!.name).toMatch(/livePoller(?:\.js)?:tick$/);
  });
});
