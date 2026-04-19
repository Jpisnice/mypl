import { describe, expect, it } from "vitest";
import { parseIplt20InningsJson } from "./iplt20Innings";

function makeBall(overrides: Record<string, unknown>) {
  return {
    BallID: "B1",
    BallUniqueID: "BU1",
    ActualBallNo: 1,
    MatchID: 2468,
    InningsNo: 1,
    BattingTeamID: 18,
    StrikerID: "S1",
    NonStrikerID: "S2",
    BatsManName: "Yashasvi Jaiswal",
    BowlerID: "BW1",
    BowlerName: "Sunil Narine",
    BowlerType: "OB",
    OverNo: 1,
    OverName: "0.1",
    BallNo: 1,
    Runs: 0,
    BallRuns: 0,
    TotalRuns: 0,
    Extras: 0,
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
    PenaltyRuns: 0,
    Wides: 0,
    NoBalls: 0,
    Byes: 0,
    LegByes: 0,
    Commentry: "Dot ball",
    UPDCommentry: "Dot ball",
    NewCommentry: "Dot ball",
    ...overrides,
  };
}

function wrap(...balls: Record<string, unknown>[]) {
  return { Innings1: { OverHistory: balls } };
}

describe("parseIplt20InningsJson", () => {
  it("classifies typical ball outcomes correctly", () => {
    const fixture = wrap(
      makeBall({}),
      makeBall({
        BallID: "B2",
        BallUniqueID: "BU2",
        ActualBallNo: 2,
        OverNo: 1,
        BallNo: 2,
        IsFour: 1,
        Runs: 4,
        BallRuns: 4,
        TotalRuns: 4,
        Commentry: "FOUR through covers!",
        NewCommentry: "FOUR through covers!",
        UPDCommentry: "FOUR through covers!",
      }),
      makeBall({
        BallID: "B3",
        BallUniqueID: "BU3",
        ActualBallNo: 3,
        OverNo: 1,
        BallNo: 3,
        IsSix: 1,
        Runs: 6,
        BallRuns: 6,
        TotalRuns: 6,
      }),
      makeBall({
        BallID: "B4",
        BallUniqueID: "BU4",
        ActualBallNo: 4,
        OverNo: 1,
        BallNo: 4,
        IsWide: 1,
        Wides: 1,
        Extras: 1,
        Runs: 1,
        BallRuns: 0,
        TotalRuns: 1,
      }),
      makeBall({
        BallID: "B5",
        BallUniqueID: "BU5",
        ActualBallNo: 5,
        OverNo: 1,
        BallNo: 5,
        IsNoBall: 1,
        IsFreeHit: 1,
        NoBalls: 1,
        Extras: 1,
        Runs: 1,
        BallRuns: 0,
        TotalRuns: 1,
      }),
      makeBall({
        BallID: "B6",
        BallUniqueID: "BU6",
        ActualBallNo: 6,
        OverNo: 1,
        BallNo: 6,
        IsLegBye: 1,
        LegByes: 1,
        Extras: 1,
        Runs: 1,
        TotalRuns: 1,
      }),
      makeBall({
        BallID: "B7",
        BallUniqueID: "BU7",
        ActualBallNo: 7,
        OverNo: 2,
        BallNo: 1,
        IsWicket: 1,
        WicketType: "caught",
        OutBatsManID: "S1",
      }),
      // free-hit follow-up: not a no-ball/wide → classified FREE_HIT
      makeBall({
        BallID: "B8",
        BallUniqueID: "BU8",
        ActualBallNo: 8,
        OverNo: 2,
        BallNo: 2,
        IsFreeHit: 1,
        Runs: 1,
        BallRuns: 1,
        TotalRuns: 1,
      }),
    );

    const r = parseIplt20InningsJson(fixture);
    expect(r).not.toBeNull();
    const types = r!.items.map((i) => i.eventType);
    expect(types).toEqual([
      "DOT",
      "FOUR",
      "SIX",
      "WIDE",
      "NO_BALL",
      "LEG_BYE",
      "WICKET",
      "FREE_HIT",
    ]);

    const four = r!.items[1];
    expect(four.batRuns).toBe(4);
    expect(four.totalRuns).toBe(4);
    expect(four.shortText).toContain("FOUR");

    const wide = r!.items[3];
    expect(wide.wides).toBe(1);
    expect(wide.batRuns).toBe(0);
    expect(wide.totalRuns).toBe(1);

    const wicket = r!.items[6];
    expect(wicket.isWicket).toBe(true);
    expect(wicket.wicketType).toBe("caught");
    expect(wicket.outBatsmanExternalId).toBe("S1");
  });

  it("strips JSONP wrapper when given as string", () => {
    const inner = JSON.stringify(wrap(makeBall({ IsFour: 1, BallRuns: 4, TotalRuns: 4 })));
    const jsonp = `onScoring(${inner});`;
    const r = parseIplt20InningsJson(jsonp);
    expect(r?.items).toHaveLength(1);
    expect(r?.items[0].eventType).toBe("FOUR");
  });

  it("skips end-of-over boundary rows (BallNo===0)", () => {
    const fixture = wrap(
      makeBall({}),
      makeBall({
        BallID: "B-end",
        BallUniqueID: "BU-end",
        OverNo: 1,
        BallNo: 0,
        Commentry: "End of Over",
      }),
    );
    const r = parseIplt20InningsJson(fixture);
    expect(r?.items).toHaveLength(1);
  });

  it("returns null for malformed payloads", () => {
    expect(parseIplt20InningsJson(null)).toBeNull();
    expect(parseIplt20InningsJson("not json")).toBeNull();
    expect(parseIplt20InningsJson({ Foo: 1 })).toBeNull();
  });
});
