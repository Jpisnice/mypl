import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import { convexFunctionModules as modules } from "../convex-test-modules";

describe("seed.ensureSources", () => {
  it("creates one row per source on first call", async () => {
    const t = convexTest(schema, modules);
    const ids = await t.mutation(internal.seed.ensureSources, {});
    expect(ids.iplt20).toBeDefined();
    expect(ids.bcci).toBeDefined();
    expect(ids.cricbuzz).toBeDefined();
    expect(ids.espn).toBeDefined();
    const sources = await t.run(async (ctx) => ctx.db.query("sources").collect());
    expect(sources).toHaveLength(4);
    const names = sources.map((s) => s.name).sort();
    expect(names).toEqual(["bcci", "cricbuzz", "espn", "iplt20"]);
  });

  it("is idempotent — repeated calls do not create duplicates", async () => {
    const t = convexTest(schema, modules);
    const a = await t.mutation(internal.seed.ensureSources, {});
    const b = await t.mutation(internal.seed.ensureSources, {});
    expect(a).toEqual(b);
    const sources = await t.run(async (ctx) => ctx.db.query("sources").collect());
    expect(sources).toHaveLength(4);
  });

  it("assigns the documented priority to each source", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(internal.seed.ensureSources, {});
    const sources = await t.run(async (ctx) => ctx.db.query("sources").collect());
    const byName = Object.fromEntries(sources.map((s) => [s.name, s] as const));
    expect(byName.iplt20!.priority).toBe(1);
    expect(byName.bcci!.priority).toBe(1);
    expect(byName.cricbuzz!.priority).toBe(2);
    expect(byName.espn!.priority).toBe(3);
    for (const s of sources) expect(s.enabled).toBe(true);
  });

  it("rows have stable canonicalIds keyed by name", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(internal.seed.ensureSources, {});
    const sources = await t.run(async (ctx) => ctx.db.query("sources").collect());
    for (const s of sources) {
      expect(s.canonicalId).toBe(`source_${s.name}`);
    }
  });
});
