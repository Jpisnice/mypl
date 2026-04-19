import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { convexFunctionModules as modules } from "../convex-test-modules";

describe("live.setProjection", () => {
  it("inserts a new projection on first call", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(internal.live.setProjection, {
      matchId: "iplt20_2026_2432",
      payload: { score: "120/3" },
      seq: 1,
    });
    const proj = await t.query(api.queries.getLiveProjection, {
      canonicalId: "iplt20_2026_2432",
    });
    expect(proj).not.toBeNull();
    expect(proj!.seq).toBe(1);
    expect((proj!.payload as { score: string }).score).toBe("120/3");
  });

  it("patches the existing projection in place (single row per match)", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(internal.live.setProjection, {
      matchId: "iplt20_2026_2432",
      payload: { score: "10/0" },
      seq: 1,
    });
    await t.mutation(internal.live.setProjection, {
      matchId: "iplt20_2026_2432",
      payload: { score: "55/2" },
      seq: 2,
    });
    const all = await t.run(async (ctx) =>
      ctx.db.query("liveMatchProjections").collect(),
    );
    expect(all).toHaveLength(1);
    expect(all[0]!.seq).toBe(2);
    expect((all[0]!.payload as { score: string }).score).toBe("55/2");
  });

  it("keeps projections for different matches isolated", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(internal.live.setProjection, {
      matchId: "match_a",
      payload: { who: "a" },
      seq: 1,
    });
    await t.mutation(internal.live.setProjection, {
      matchId: "match_b",
      payload: { who: "b" },
      seq: 1,
    });
    const a = await t.query(api.queries.getLiveProjection, { canonicalId: "match_a" });
    const b = await t.query(api.queries.getLiveProjection, { canonicalId: "match_b" });
    expect((a!.payload as { who: string }).who).toBe("a");
    expect((b!.payload as { who: string }).who).toBe("b");
  });

  it("returns null when looking up a match with no projection", async () => {
    const t = convexTest(schema, modules);
    const r = await t.query(api.queries.getLiveProjection, { canonicalId: "missing" });
    expect(r).toBeNull();
  });
});
