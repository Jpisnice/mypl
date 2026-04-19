import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import { convexFunctionModules as modules } from "../convex-test-modules";

describe("liveIngest.recordLifecycleEventIfChanged", () => {
  it("emits STATUS_CHANGE when status changes (non innings_break)", async () => {
    const t = convexTest(schema, modules);
    const mid = "m_lc_1";
    const r = await t.mutation(internal.liveIngest.recordLifecycleEventIfChanged, {
      matchCanonicalId: mid,
      beforeStatus: "scheduled",
      afterStatus: "live",
    });
    expect(r.eventsEmitted).toBe(1);
    const rows = await t.run(async (ctx) =>
      ctx.db
        .query("matchEventLog")
        .withIndex("by_match_seq", (q) => q.eq("matchId", mid))
        .collect(),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.type).toBe("STATUS_CHANGE");
    const p = rows[0]!.payload as { from: string; to: string };
    expect(p.from).toBe("scheduled");
    expect(p.to).toBe("live");
  });

  it("emits INNINGS_BREAK when transitioning to innings_break", async () => {
    const t = convexTest(schema, modules);
    const mid = "m_lc_2";
    await t.mutation(internal.liveIngest.recordLifecycleEventIfChanged, {
      matchCanonicalId: mid,
      beforeStatus: "live",
      afterStatus: "innings_break",
    });
    const rows = await t.run(async (ctx) =>
      ctx.db
        .query("matchEventLog")
        .withIndex("by_match_seq", (q) => q.eq("matchId", mid))
        .collect(),
    );
    expect(rows[0]!.type).toBe("INNINGS_BREAK");
  });

  it("emits no status row when status unchanged", async () => {
    const t = convexTest(schema, modules);
    const mid = "m_lc_3";
    const r = await t.mutation(internal.liveIngest.recordLifecycleEventIfChanged, {
      matchCanonicalId: mid,
      beforeStatus: "live",
      afterStatus: "live",
    });
    expect(r.eventsEmitted).toBe(0);
    const rows = await t.run(async (ctx) =>
      ctx.db
        .query("matchEventLog")
        .withIndex("by_match_seq", (q) => q.eq("matchId", mid))
        .collect(),
    );
    expect(rows).toHaveLength(0);
  });

  it("emits TOSS once per distinct tossDetails", async () => {
    const t = convexTest(schema, modules);
    const mid = "m_lc_4";
    const r1 = await t.mutation(internal.liveIngest.recordLifecycleEventIfChanged, {
      matchCanonicalId: mid,
      beforeStatus: "toss",
      afterStatus: "toss",
      tossDetails: "CSK won the toss and elected to bat",
    });
    expect(r1.eventsEmitted).toBe(1);
    const r2 = await t.mutation(internal.liveIngest.recordLifecycleEventIfChanged, {
      matchCanonicalId: mid,
      beforeStatus: "toss",
      afterStatus: "toss",
      tossDetails: "CSK won the toss and elected to bat",
    });
    expect(r2.eventsEmitted).toBe(0);
    const rows = await t.run(async (ctx) =>
      ctx.db
        .query("matchEventLog")
        .withIndex("by_match_seq", (q) => q.eq("matchId", mid))
        .collect(),
    );
    expect(rows.filter((x) => x.type === "TOSS")).toHaveLength(1);
  });
});
