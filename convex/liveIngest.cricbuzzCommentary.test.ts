import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import { convexFunctionModules as modules } from "../convex-test-modules";

const commentaryFixture = {
  commentaryList: [
    {
      commId: "9001",
      inningsNumber: 1,
      overNumber: 5,
      ballNbr: 3,
      commText: "FOUR through covers",
      totalRuns: 4,
      batsmanRuns: 4,
      event: "FOUR",
    },
    {
      commId: "9002",
      inningsNumber: 1,
      overNumber: 5,
      ballNbr: 4,
      commText: "Wide",
      totalRuns: 1,
      wides: 1,
      batsmanRuns: 0,
    },
  ],
};

describe("liveIngest.applyCricbuzzCommentaryDelta", () => {
  it("inserts ballEvents and classified matchEventLog rows", async () => {
    const t = convexTest(schema, modules);
    const mid = "iplt20_2026_test_cb";
    const json = JSON.stringify(commentaryFixture);

    const r1 = await t.mutation(internal.liveIngest.applyCricbuzzCommentaryDelta, {
      matchCanonicalId: mid,
      commentaryJson: json,
    });
    expect(r1.newBalls).toBe(2);

    const balls = await t.run(async (ctx) =>
      ctx.db
        .query("ballEvents")
        .withIndex("by_match_seq", (q) => q.eq("matchId", mid))
        .collect(),
    );
    expect(balls).toHaveLength(2);
    const four = balls.find((b) => b.canonicalId.endsWith("9001"));
    const wide = balls.find((b) => b.canonicalId.endsWith("9002"));
    expect(four?.batRuns).toBe(4);
    expect(four?.wides).toBe(0);
    expect(wide?.wides).toBe(1);
    expect(wide?.batRuns).toBe(0);

    const events = await t.run(async (ctx) =>
      ctx.db
        .query("matchEventLog")
        .withIndex("by_match_seq", (q) => q.eq("matchId", mid))
        .order("asc")
        .collect(),
    );
    expect(events.map((e) => e.type)).toEqual(["FOUR", "WIDE"]);

    const r2 = await t.mutation(internal.liveIngest.applyCricbuzzCommentaryDelta, {
      matchCanonicalId: mid,
      commentaryJson: json,
    });
    expect(r2.newBalls).toBe(0);

    const ballsAfter = await t.run(async (ctx) =>
      ctx.db
        .query("ballEvents")
        .withIndex("by_match_seq", (q) => q.eq("matchId", mid))
        .collect(),
    );
    expect(ballsAfter).toHaveLength(2);
  });

  it("returns newBalls 0 for invalid JSON", async () => {
    const t = convexTest(schema, modules);
    const r = await t.mutation(internal.liveIngest.applyCricbuzzCommentaryDelta, {
      matchCanonicalId: "x",
      commentaryJson: "not-json",
    });
    expect(r.newBalls).toBe(0);
  });
});
