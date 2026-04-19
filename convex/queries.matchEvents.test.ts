import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import { convexFunctionModules as modules } from "../convex-test-modules";

describe("queries.listMatchEventsSince", () => {
  it("returns events with seq greater than afterSeq", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      await ctx.db.insert("matchEventLog", {
        matchId: "iplt20_2026_x",
        seq: 1,
        emittedAt: 100,
        type: "score_snapshot",
        payload: { x: 1 },
      });
      await ctx.db.insert("matchEventLog", {
        matchId: "iplt20_2026_x",
        seq: 2,
        emittedAt: 200,
        type: "ball",
        payload: { y: 2 },
      });
    });
    const rows = await t.query(api.queries.listMatchEventsSince, {
      matchId: "iplt20_2026_x",
      afterSeq: 1,
      limit: 10,
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.seq).toBe(2);
    expect(rows[0]!.type).toBe("ball");
  });

  it("filters by types and merges by seq ascending", async () => {
    const t = convexTest(schema, modules);
    const mid = "m_filter_types";
    await t.run(async (ctx) => {
      await ctx.db.insert("matchEventLog", {
        matchId: mid,
        seq: 1,
        emittedAt: 1,
        type: "DOT",
        payload: {},
      });
      await ctx.db.insert("matchEventLog", {
        matchId: mid,
        seq: 2,
        emittedAt: 2,
        type: "FOUR",
        payload: {},
      });
      await ctx.db.insert("matchEventLog", {
        matchId: mid,
        seq: 3,
        emittedAt: 3,
        type: "SIX",
        payload: {},
      });
      await ctx.db.insert("matchEventLog", {
        matchId: mid,
        seq: 4,
        emittedAt: 4,
        type: "WIDE",
        payload: {},
      });
    });
    const rows = await t.query(api.queries.listMatchEventsSince, {
      matchId: mid,
      afterSeq: 0,
      limit: 10,
      types: ["FOUR", "SIX"],
    });
    expect(rows.map((r) => r.type)).toEqual(["FOUR", "SIX"]);
    expect(rows.map((r) => r.seq)).toEqual([2, 3]);
  });
});

describe("queries.listLiveMatchEvents", () => {
  it("returns latest events first", async () => {
    const t = convexTest(schema, modules);
    const mid = "m_live_api";
    await t.run(async (ctx) => {
      for (const seq of [1, 2, 5]) {
        await ctx.db.insert("matchEventLog", {
          matchId: mid,
          seq,
          emittedAt: seq * 10,
          type: "RUNS",
          payload: { n: seq },
        });
      }
    });
    const rows = await t.query(api.queries.listLiveMatchEvents, { matchId: mid, limit: 2 });
    expect(rows.map((r) => r.seq)).toEqual([5, 2]);
  });
});
