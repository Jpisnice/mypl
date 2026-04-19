import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import schema from "./schema";
import { convexFunctionModules as modules } from "../convex-test-modules";

describe("merge.upsertExternalRef", () => {
  it("inserts a new external ref when none exists", async () => {
    const t = convexTest(schema, modules);
    const sources = await t.mutation(internal.seed.ensureSources, {});
    const id = await t.mutation(internal.merge.upsertExternalRef, {
      canonicalId: "eref_team_csk_iplt20",
      entityType: "team",
      entityId: "team_csk",
      sourceId: sources.iplt20,
      externalId: "csk",
      sourceUrl: "https://www.iplt20.com/teams/csk",
    });
    expect(id).toBeDefined();
    const rows = await t.run(async (ctx) => ctx.db.query("externalRefs").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0]!.entityId).toBe("team_csk");
    expect(rows[0]!.sourceUrl).toBe("https://www.iplt20.com/teams/csk");
  });

  it("updates the existing row when (sourceId, entityType, externalId) matches", async () => {
    const t = convexTest(schema, modules);
    const sources = await t.mutation(internal.seed.ensureSources, {});
    const first = await t.mutation(internal.merge.upsertExternalRef, {
      canonicalId: "eref_team_csk_iplt20",
      entityType: "team",
      entityId: "team_csk_v1",
      sourceId: sources.iplt20,
      externalId: "csk",
    });
    const second = await t.mutation(internal.merge.upsertExternalRef, {
      canonicalId: "eref_team_csk_iplt20",
      entityType: "team",
      entityId: "team_csk_v2",
      sourceId: sources.iplt20,
      externalId: "csk",
      sourceUrl: "https://example.com/x",
    });
    expect(second).toBe(first);
    const row = (await t.run(async (ctx) => ctx.db.get(first))) as Doc<"externalRefs"> | null;
    expect(row!.entityId).toBe("team_csk_v2");
    expect(row!.sourceUrl).toBe("https://example.com/x");
    const all = await t.run(async (ctx) => ctx.db.query("externalRefs").collect());
    expect(all).toHaveLength(1);
  });

  it("treats different sources as separate rows", async () => {
    const t = convexTest(schema, modules);
    const sources = await t.mutation(internal.seed.ensureSources, {});
    await t.mutation(internal.merge.upsertExternalRef, {
      canonicalId: "eref_team_csk_iplt20",
      entityType: "team",
      entityId: "team_csk",
      sourceId: sources.iplt20,
      externalId: "csk",
    });
    await t.mutation(internal.merge.upsertExternalRef, {
      canonicalId: "eref_team_csk_cricbuzz",
      entityType: "team",
      entityId: "team_csk",
      sourceId: sources.cricbuzz,
      externalId: "csk",
    });
    const all = await t.run(async (ctx) => ctx.db.query("externalRefs").collect());
    expect(all).toHaveLength(2);
  });

  it("treats different entity types as separate rows", async () => {
    const t = convexTest(schema, modules);
    const sources = await t.mutation(internal.seed.ensureSources, {});
    await t.mutation(internal.merge.upsertExternalRef, {
      canonicalId: "a",
      entityType: "team",
      entityId: "team_csk",
      sourceId: sources.iplt20,
      externalId: "csk",
    });
    await t.mutation(internal.merge.upsertExternalRef, {
      canonicalId: "b",
      entityType: "player",
      entityId: "player_dhoni",
      sourceId: sources.iplt20,
      externalId: "csk",
    });
    const all = await t.run(async (ctx) => ctx.db.query("externalRefs").collect());
    expect(all).toHaveLength(2);
  });
});
