import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import { convexFunctionModules as modules } from "../convex-test-modules";

function ballRow(over: number, ball: number, overrides: Record<string, unknown>) {
  return {
    BallID: `B-${over}-${ball}`,
    BallUniqueID: `BU-${over}-${ball}`,
    ActualBallNo: (over - 1) * 6 + ball,
    MatchID: 2468,
    InningsNo: 1,
    BattingTeamID: 18,
    StrikerID: "S1",
    NonStrikerID: "S2",
    BatsManName: "Yashasvi Jaiswal",
    BowlerID: "BW1",
    BowlerName: "Sunil Narine",
    BowlerType: "OB",
    OverNo: over,
    OverName: `${over - 1}.${ball}`,
    BallNo: ball,
    Runs: 0,
    BallRuns: 0,
    TotalRuns: 0,
    Extras: 0,
    Wides: 0,
    NoBalls: 0,
    Byes: 0,
    LegByes: 0,
    PenaltyRuns: 0,
    IsOne: 0,
    IsTwo: 0,
    IsThree: 0,
    IsDotball: 1,
    IsFour: 0,
    IsSix: 0,
    IsWide: 0,
    IsNoBall: 0,
    IsBye: 0,
    IsLegBye: 0,
    IsWicket: 0,
    IsFreeHit: 0,
    IsBouncer: 0,
    IsMaiden: 0,
    IsExtra: 0,
    UPDCommentry: "Dot ball",
    NewCommentry: "Dot ball",
    Commentry: "Dot ball",
    ...overrides,
  };
}

describe("liveIngest.applyIplt20InningsDelta", () => {
  it("ingests OverHistory rows into ballEvents + matchEventLog with proper classification", async () => {
    const t = convexTest(schema, modules);
    const mid = "iplt20_2026_test_innings";

    const fixture = {
      Innings1: {
        OverHistory: [
          ballRow(1, 1, {}),
          ballRow(1, 2, {
            IsFour: 1,
            Runs: 4,
            BallRuns: 4,
            TotalRuns: 4,
            UPDCommentry: "FOUR through covers",
          }),
          ballRow(1, 3, {
            IsWide: 1,
            Wides: 1,
            Extras: 1,
            Runs: 1,
            BallRuns: 0,
            TotalRuns: 1,
          }),
          ballRow(1, 4, {
            IsWicket: 1,
            WicketType: "caught",
            OutBatsManID: "S1",
          }),
        ],
      },
    };

    const r = await t.mutation(internal.liveIngest.applyIplt20InningsDelta, {
      matchCanonicalId: mid,
      inningsJson: JSON.stringify(fixture),
    });
    expect(r.newBalls).toBe(4);

    const balls = await t.run((ctx) =>
      ctx.db
        .query("ballEvents")
        .withIndex("by_match_seq", (q) => q.eq("matchId", mid))
        .collect(),
    );
    expect(balls).toHaveLength(4);
    const four = balls.find((b) => b.canonicalId.endsWith("BU-1-2"));
    const wide = balls.find((b) => b.canonicalId.endsWith("BU-1-3"));
    const wicket = balls.find((b) => b.canonicalId.endsWith("BU-1-4"));
    expect(four?.batRuns).toBe(4);
    expect(wide?.wides).toBe(1);
    expect(wicket?.isWicket).toBe(true);
    expect(wicket?.dismissedPlayerId).toBe("S1");

    const events = await t.run((ctx) =>
      ctx.db
        .query("matchEventLog")
        .withIndex("by_match_seq", (q) => q.eq("matchId", mid))
        .collect(),
    );
    const types = events.map((e) => e.type).sort();
    expect(types).toEqual(["DOT", "FOUR", "WICKET", "WIDE"]);
  });

  it("is idempotent across repeated polls", async () => {
    const t = convexTest(schema, modules);
    const mid = "iplt20_2026_idempotent";
    const fixture = {
      Innings1: {
        OverHistory: [
          ballRow(1, 1, {}),
          ballRow(1, 2, { IsSix: 1, Runs: 6, BallRuns: 6, TotalRuns: 6 }),
        ],
      },
    };
    const json = JSON.stringify(fixture);
    const a = await t.mutation(internal.liveIngest.applyIplt20InningsDelta, {
      matchCanonicalId: mid,
      inningsJson: json,
    });
    const b = await t.mutation(internal.liveIngest.applyIplt20InningsDelta, {
      matchCanonicalId: mid,
      inningsJson: json,
    });
    expect(a.newBalls).toBe(2);
    expect(b.newBalls).toBe(0);
    const balls = await t.run((ctx) =>
      ctx.db
        .query("ballEvents")
        .withIndex("by_match_seq", (q) => q.eq("matchId", mid))
        .collect(),
    );
    expect(balls).toHaveLength(2);
  });
});
