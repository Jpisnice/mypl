import { convexTest } from "convex-test";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { convexFunctionModules as modules } from "../convex-test-modules";

function res(status: number, body: string, headers: Record<string, string> = {}): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: `HTTP ${status}`,
    headers: new Headers(headers),
    text: async () => body,
  } as unknown as Response;
}

async function insertMatch(
  t: ReturnType<typeof convexTest>,
  opts: {
    status:
      | "scheduled"
      | "live"
      | "completed"
      | "abandoned"
      | "delayed"
      | "toss"
      | "innings_break";
    canonicalId?: string;
    iplt20MatchId?: string;
    scheduledStartAt?: number;
  },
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
      canonicalId: opts.canonicalId ?? "iplt20_2026_2432",
      seasonId: sid,
      homeTeamId: "team_a",
      awayTeamId: "team_b",
      scheduledStartAt: opts.scheduledStartAt ?? Date.now() + 60 * 60 * 1000,
      status: opts.status,
      lastCanonicalSeq: 0,
      lastUpdatedAt: Date.now(),
      iplt20MatchId: opts.iplt20MatchId,
    });
  });
}

describe("matchPoller.tick", () => {
  const originalFetch = globalThis.fetch;
  beforeEach(() => {
    process.env.SCRAPE_MIN_DELAY_MS = "0";
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("returns null when the match does not exist", async () => {
    const t = convexTest(schema, modules);
    const r = await t.action(internal.matchPoller.tick, {
      matchCanonicalId: "missing",
    });
    expect(r).toBeNull();
    const sched = await t.run(async (ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    expect(sched).toHaveLength(0);
  });

  it("returns null and does not schedule when the match is completed", async () => {
    const t = convexTest(schema, modules);
    await insertMatch(t, { status: "completed", iplt20MatchId: "2432" });
    await t.action(internal.matchPoller.tick, {
      matchCanonicalId: "iplt20_2026_2432",
    });
    const sched = await t.run(async (ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    expect(sched).toHaveLength(0);
  });

  it("returns null and does not schedule when the match is abandoned", async () => {
    const t = convexTest(schema, modules);
    await insertMatch(t, { status: "abandoned", iplt20MatchId: "2432" });
    await t.action(internal.matchPoller.tick, {
      matchCanonicalId: "iplt20_2026_2432",
    });
    const sched = await t.run(async (ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    expect(sched).toHaveLength(0);
  });

  it("schedules a 60s retry when iplt20MatchId is missing", async () => {
    const t = convexTest(schema, modules);
    await insertMatch(t, { status: "scheduled" });
    await t.action(internal.matchPoller.tick, {
      matchCanonicalId: "iplt20_2026_2432",
    });
    const sched = await t.run(async (ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    expect(sched).toHaveLength(1);
    expect(sched[0]!.name).toMatch(/matchPoller(?:\.js)?:tick$/);
  });

  it("schedules a 30s retry when the upstream fetch fails", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(res(500, "boom")) as unknown as typeof fetch;
    const t = convexTest(schema, modules);
    await insertMatch(t, { status: "scheduled", iplt20MatchId: "2432" });
    await t.action(internal.matchPoller.tick, {
      matchCanonicalId: "iplt20_2026_2432",
    });
    const sched = await t.run(async (ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    expect(sched).toHaveLength(1);
  });

  it("schedules a retry on 304 Not Modified without writing a projection", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(res(304, "")) as unknown as typeof fetch;
    const t = convexTest(schema, modules);
    await insertMatch(t, { status: "scheduled", iplt20MatchId: "2432" });
    await t.action(internal.matchPoller.tick, {
      matchCanonicalId: "iplt20_2026_2432",
    });
    const projection = await t.query(api.queries.getLiveProjection, {
      canonicalId: "iplt20_2026_2432",
    });
    expect(projection).toBeNull();
    const sched = await t.run(async (ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    expect(sched).toHaveLength(1);
  });

  it("schedules a retry on a body that is not valid JSON", async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(res(200, "<html>not json</html>")) as unknown as typeof fetch;
    const t = convexTest(schema, modules);
    await insertMatch(t, { status: "scheduled", iplt20MatchId: "2432" });
    await t.action(internal.matchPoller.tick, {
      matchCanonicalId: "iplt20_2026_2432",
    });
    const projection = await t.query(api.queries.getLiveProjection, {
      canonicalId: "iplt20_2026_2432",
    });
    expect(projection).toBeNull();
    const sched = await t.run(async (ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    expect(sched).toHaveLength(1);
  });

  it("upserts a live projection from a parseable body and schedules another tick", async () => {
    const matchSummaryBody = JSON.stringify({
      MatchSummary: [
        {
          MatchID: "2432",
          MatchName: "CSK vs DC",
          MatchStatus: "Live",
          IsMatchEnd: 0,
          MatchDateTime: "2026-04-19 15:30:00",
          HomeTeamID: "1",
          HomeTeamName: "Chennai Super Kings",
          HomeTeamCode: "CSK",
          AwayTeamID: "2",
          AwayTeamName: "Delhi Capitals",
          AwayTeamCode: "DC",
          FirstBattingTeamID: "1",
          SecondBattingTeamID: "2",
          "1Summary": "120/3 (15.2)",
          "1FallScore": 120,
          "1FallWickets": 3,
          "1FallOvers": 15.2,
          "1InningsName": "CSK Inn",
          "1RunRate": 7.8,
        },
      ],
    });
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(res(200, matchSummaryBody)) as unknown as typeof fetch;
    const t = convexTest(schema, modules);
    await insertMatch(t, { status: "live", iplt20MatchId: "2432" });
    await t.action(internal.matchPoller.tick, {
      matchCanonicalId: "iplt20_2026_2432",
    });
    const projection = await t.query(api.queries.getLiveProjection, {
      canonicalId: "iplt20_2026_2432",
    });
    expect(projection).not.toBeNull();
    const payload = projection!.payload as { scoreline: string };
    expect(payload.scoreline).toContain("120/3");
    const sched = await t.run(async (ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    expect(sched).toHaveLength(1);
    expect(sched[0]!.name).toMatch(/matchPoller(?:\.js)?:tick$/);
  });
});
