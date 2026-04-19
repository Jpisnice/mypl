import { describe, it, expect } from "vitest";
import {
  classifyCommentaryBall,
  parseCricbuzzCommentaryJson,
} from "./cricbuzzCommentary.js";

describe("classifyCommentaryBall", () => {
  const base = {
    commText: "",
    event: "",
    batRuns: 0,
    totalRuns: 0,
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
    isWicket: false,
    isBoundary: false,
  };

  it("classifies DOT", () => {
    expect(classifyCommentaryBall({ ...base, totalRuns: 0 })).toBe("DOT");
  });

  it("classifies RUNS for non-zero off the bat", () => {
    expect(classifyCommentaryBall({ ...base, batRuns: 1, totalRuns: 1 })).toBe("RUNS");
  });

  it("classifies FOUR and SIX", () => {
    expect(classifyCommentaryBall({ ...base, batRuns: 4, totalRuns: 4 })).toBe("FOUR");
    expect(classifyCommentaryBall({ ...base, event: "FOUR", batRuns: 0, totalRuns: 4 })).toBe("FOUR");
    expect(classifyCommentaryBall({ ...base, batRuns: 6, totalRuns: 6 })).toBe("SIX");
  });

  it("classifies extras before boundaries", () => {
    expect(classifyCommentaryBall({ ...base, wides: 1, totalRuns: 1, batRuns: 0 })).toBe("WIDE");
    expect(classifyCommentaryBall({ ...base, noBalls: 1, totalRuns: 1, batRuns: 0 })).toBe("NO_BALL");
    expect(classifyCommentaryBall({ ...base, byes: 2, totalRuns: 2, batRuns: 0 })).toBe("BYE");
    expect(classifyCommentaryBall({ ...base, legByes: 1, totalRuns: 1, batRuns: 0 })).toBe("LEG_BYE");
    expect(
      classifyCommentaryBall({
        ...base,
        commText: "1 leg bye",
        legByes: 0,
        totalRuns: 1,
        batRuns: 0,
      }),
    ).toBe("LEG_BYE");
  });

  it("classifies FREE_HIT", () => {
    expect(
      classifyCommentaryBall({
        ...base,
        commText: "Free hit coming up",
        totalRuns: 0,
      }),
    ).toBe("FREE_HIT");
  });

  it("classifies OVER_BREAK", () => {
    expect(
      classifyCommentaryBall({
        ...base,
        event: "OVER_BREAK",
        commText: "",
        totalRuns: 0,
      }),
    ).toBe("OVER_BREAK");
    expect(
      classifyCommentaryBall({
        ...base,
        commText: "End of over 12",
        totalRuns: 0,
      }),
    ).toBe("OVER_BREAK");
  });

  it("classifies WICKET with priority", () => {
    expect(
      classifyCommentaryBall({
        ...base,
        isWicket: true,
        batRuns: 4,
        totalRuns: 4,
      }),
    ).toBe("WICKET");
  });
});

describe("parseCricbuzzCommentaryJson", () => {
  it("returns empty for malformed root", () => {
    const r = parseCricbuzzCommentaryJson(null);
    expect(r.items).toEqual([]);
    expect(r.warnings.length).toBeGreaterThan(0);
  });

  it("parses commentaryList tail and normalizes extras", () => {
    const json = {
      commentaryList: [
        {
          commId: "c1",
          inningsNumber: 1,
          overNumber: 3,
          ballNbr: 4,
          commText: "Wide down leg",
          totalRuns: 1,
          wides: 1,
          batsmanRuns: 0,
        },
        {
          commId: "c2",
          inningsNumber: 1,
          overNumber: 3,
          ballNbr: 5,
          commText: "SIX! Over long-on",
          totalRuns: 6,
          batsmanRuns: 6,
          event: "SIX",
        },
      ],
    };
    const { items, warnings } = parseCricbuzzCommentaryJson(json, { observedAt: 42 });
    expect(warnings).toEqual([]);
    expect(items).toHaveLength(2);
    expect(items[0]!.commId).toBe("c1");
    expect(items[0]!.wides).toBe(1);
    expect(items[0]!.eventType).toBe("WIDE");
    expect(items[1]!.eventType).toBe("SIX");
    expect(items[1]!.batRuns).toBe(6);
    expect(items[1]!.observedAt).toBe(42);
  });

  it("parses comm_lines legacy shape", () => {
    const { items, warnings } = parseCricbuzzCommentaryJson(
      {
        comm_lines: [
          { comm: "Quiet dot", o_no: "1.1" },
          { comm: "FOUR through point", o_no: "1.2" },
        ],
      },
      { tailSize: 10 },
    );
    expect(warnings).toEqual([]);
    expect(items).toHaveLength(2);
    expect(items[0]!.eventType).toBe("DOT");
    expect(items[1]!.eventType).toBe("FOUR");
    expect(items[1]!.totalRuns).toBe(4);
    expect(items[1]!.overNumber).toBe(1);
    expect(items[1]!.ballInOver).toBe(2);
  });
});
