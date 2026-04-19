import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import { api, internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import schema from "./schema";
import type { NormalizedFixture } from "./scrapers/parsers/iplt20Schedule";
import { convexFunctionModules as modules } from "../convex-test-modules";

function fixture(overrides: Partial<NormalizedFixture["payload"]> = {}, id = "2432"): NormalizedFixture {
  return {
    entityType: "match",
    entityExternalId: `iplt20_2026_${id}`,
    payload: {
      homeTeamSlug: "chennai-super-kings",
      awayTeamSlug: "royal-challengers-bengaluru",
      homeTeamExternalId: "CSK",
      awayTeamExternalId: "RCB",
      venueName: "M. A. Chidambaram",
      venueCity: "Chennai",
      scheduledStartAt: Date.parse("2026-03-22T14:00:00Z"),
      officialMatchNumber: 1,
      status: "Scheduled",
      title: "Match 1: CSK vs RCB",
      ...overrides,
    },
  };
}

async function setupSources(t: ReturnType<typeof convexTest>) {
  return await t.mutation(internal.seed.ensureSources, {});
}

async function makeEndpoint(t: ReturnType<typeof convexTest>, sourceId: string) {
  return await t.run(async (ctx) =>
    ctx.db.insert("sourceEndpoints", {
      canonicalId: "ep_iplt20_fixtures",
      sourceId: sourceId as never,
      kind: "fixtures" as const,
      urlPattern: "https://example.com/fixtures",
      parserVersion: "1",
    }),
  );
}

describe("ingest.recordRawFetch", () => {
  it("inserts a rawFetches row with all the supplied fields", async () => {
    const t = convexTest(schema, modules);
    const sources = await setupSources(t);
    const endpoint = await makeEndpoint(t, sources.iplt20);
    const rid = await t.mutation(internal.ingest.recordRawFetch, {
      canonicalId: "raw_x",
      sourceEndpointId: endpoint,
      fetchedAt: 1,
      requestUrl: "https://example.com/x",
      statusCode: 200,
      contentHash: "h1",
      stableHash: "h1s",
      storageKey: "s3:foo",
      etag: "W/abc",
      lastModified: "now",
      durationMs: 42,
    });
    const row = (await t.run(async (ctx) => ctx.db.get(rid))) as Doc<"rawFetches"> | null;
    expect(row).not.toBeNull();
    expect(row!.statusCode).toBe(200);
    expect(row!.contentHash).toBe("h1");
    expect(row!.stableHash).toBe("h1s");
    expect(row!.etag).toBe("W/abc");
    expect(row!.durationMs).toBe(42);
  });

  it("supports optional fields being omitted", async () => {
    const t = convexTest(schema, modules);
    const sources = await setupSources(t);
    const endpoint = await makeEndpoint(t, sources.iplt20);
    const rid = await t.mutation(internal.ingest.recordRawFetch, {
      canonicalId: "raw_y",
      sourceEndpointId: endpoint,
      fetchedAt: 2,
      requestUrl: "https://example.com/y",
      statusCode: 304,
      contentHash: "h2",
      storageKey: "s3:bar",
      durationMs: 0,
    });
    const row = (await t.run(async (ctx) => ctx.db.get(rid))) as Doc<"rawFetches"> | null;
    expect(row!.etag).toBeUndefined();
    expect(row!.lastModified).toBeUndefined();
    expect(row!.stableHash).toBeUndefined();
  });
});

describe("ingest.recordNormalizedRecord", () => {
  it("inserts a normalizedRecords row", async () => {
    const t = convexTest(schema, modules);
    const sources = await setupSources(t);
    const id = await t.mutation(internal.ingest.recordNormalizedRecord, {
      canonicalId: "norm_match_1",
      sourceId: sources.iplt20,
      entityType: "match",
      entityExternalId: "iplt20_2026_2432",
      observedAt: 100,
      payload: { foo: 1 },
      hash: "abc",
    });
    const row = (await t.run(async (ctx) => ctx.db.get(id))) as Doc<"normalizedRecords"> | null;
    expect(row!.entityType).toBe("match");
    expect(row!.payload).toEqual({ foo: 1 });
    expect(row!.hash).toBe("abc");
  });

  it("rejects an entity type that is not in the validator", async () => {
    const t = convexTest(schema, modules);
    const sources = await setupSources(t);
    await expect(
      t.mutation(internal.ingest.recordNormalizedRecord, {
        canonicalId: "norm_x",
        sourceId: sources.iplt20,
        entityType: "venue" as never,
        entityExternalId: "v1",
        observedAt: 0,
        payload: {},
        hash: "h",
      }),
    ).rejects.toThrow();
  });
});

describe("ingest.recordDeadLetter", () => {
  it("inserts a DLQ row preserving the supplied error context", async () => {
    const t = convexTest(schema, modules);
    const sources = await setupSources(t);
    const id = await t.mutation(internal.ingest.recordDeadLetter, {
      canonicalId: "dlq_1",
      sourceId: sources.iplt20,
      stage: "parser",
      error: "boom",
      payload: { offending: true },
      createdAt: 999,
    });
    const row = (await t.run(async (ctx) => ctx.db.get(id))) as Doc<"deadLetterQueue"> | null;
    expect(row!.stage).toBe("parser");
    expect(row!.error).toBe("boom");
    expect(row!.payload).toEqual({ offending: true });
    expect(row!.createdAt).toBe(999);
  });
});

describe("ingest.applyFixturesBatch — bootstrapping", () => {
  it("creates tournament+season the first time it runs", async () => {
    const t = convexTest(schema, modules);
    const sources = await setupSources(t);
    const r = await t.mutation(internal.ingest.applyFixturesBatch, {
      seasonYear: 2026,
      iplt20SourceId: sources.iplt20,
      fixtures: [fixture()],
    });
    expect(r.upsertedMatches).toBe(1);
    expect(r.warnings).toEqual([]);
    const tournaments = await t.run(async (ctx) =>
      ctx.db.query("tournaments").collect(),
    );
    expect(tournaments).toHaveLength(1);
    expect(tournaments[0]!.slug).toBe("ipl");
    const seasons = await t.run(async (ctx) => ctx.db.query("seasons").collect());
    expect(seasons).toHaveLength(1);
    expect(seasons[0]!.year).toBe(2026);
  });

  it("does not duplicate the tournament/season on subsequent runs", async () => {
    const t = convexTest(schema, modules);
    const sources = await setupSources(t);
    await t.mutation(internal.ingest.applyFixturesBatch, {
      seasonYear: 2026,
      iplt20SourceId: sources.iplt20,
      fixtures: [fixture()],
    });
    await t.mutation(internal.ingest.applyFixturesBatch, {
      seasonYear: 2026,
      iplt20SourceId: sources.iplt20,
      fixtures: [fixture({}, "2433")],
    });
    const tournaments = await t.run(async (ctx) => ctx.db.query("tournaments").collect());
    const seasons = await t.run(async (ctx) => ctx.db.query("seasons").collect());
    expect(tournaments).toHaveLength(1);
    expect(seasons).toHaveLength(1);
  });
});

describe("ingest.applyFixturesBatch — team upsert", () => {
  it("creates the team + externalRef + teamSeason the first time", async () => {
    const t = convexTest(schema, modules);
    const sources = await setupSources(t);
    await t.mutation(internal.ingest.applyFixturesBatch, {
      seasonYear: 2026,
      iplt20SourceId: sources.iplt20,
      fixtures: [fixture()],
    });
    const teams = await t.run(async (ctx) => ctx.db.query("teams").collect());
    expect(teams.map((x) => x.slug).sort()).toEqual([
      "chennai-super-kings",
      "royal-challengers-bengaluru",
    ]);
    const erefs = await t.run(async (ctx) => ctx.db.query("externalRefs").collect());
    expect(erefs).toHaveLength(2);
    for (const e of erefs) {
      expect(e.entityType).toBe("team");
      expect(e.sourceId).toBe(sources.iplt20);
    }
    const tss = await t.run(async (ctx) => ctx.db.query("teamSeasons").collect());
    expect(tss).toHaveLength(2);
  });

  it("does not create duplicate teams across multiple fixtures with the same teams", async () => {
    const t = convexTest(schema, modules);
    const sources = await setupSources(t);
    await t.mutation(internal.ingest.applyFixturesBatch, {
      seasonYear: 2026,
      iplt20SourceId: sources.iplt20,
      fixtures: [fixture({}, "1"), fixture({}, "2"), fixture({}, "3")],
    });
    const teams = await t.run(async (ctx) => ctx.db.query("teams").collect());
    expect(teams).toHaveLength(2);
    const erefs = await t.run(async (ctx) => ctx.db.query("externalRefs").collect());
    expect(erefs).toHaveLength(2);
  });
});

describe("ingest.applyFixturesBatch — match upsert", () => {
  it("inserts a new match row and parses the iplt20MatchId", async () => {
    const t = convexTest(schema, modules);
    const sources = await setupSources(t);
    await t.mutation(internal.ingest.applyFixturesBatch, {
      seasonYear: 2026,
      iplt20SourceId: sources.iplt20,
      fixtures: [fixture({}, "2432")],
    });
    const matches = await t.run(async (ctx) => ctx.db.query("matches").collect());
    expect(matches).toHaveLength(1);
    expect(matches[0]!.canonicalId).toBe("iplt20_2026_2432");
    expect(matches[0]!.iplt20MatchId).toBe("2432");
    expect(matches[0]!.status).toBe("scheduled");
    expect(matches[0]!.pollingMatch).toBe(false);
    expect(matches[0]!.pollingLive).toBe(false);
  });

  it("patches an existing match instead of inserting a duplicate", async () => {
    const t = convexTest(schema, modules);
    const sources = await setupSources(t);
    await t.mutation(internal.ingest.applyFixturesBatch, {
      seasonYear: 2026,
      iplt20SourceId: sources.iplt20,
      fixtures: [fixture({ status: "Scheduled", title: "Original" })],
    });
    await t.mutation(internal.ingest.applyFixturesBatch, {
      seasonYear: 2026,
      iplt20SourceId: sources.iplt20,
      fixtures: [fixture({ status: "Live", title: "Updated" })],
    });
    const matches = await t.run(async (ctx) => ctx.db.query("matches").collect());
    expect(matches).toHaveLength(1);
    expect(matches[0]!.status).toBe("live");
    expect(matches[0]!.displayTitle).toBe("Updated");
    expect(matches[0]!.pollingMatch).toBe(true);
    expect(matches[0]!.pollingLive).toBe(true);
  });

  it("derives mapped status from a variety of upstream hints", async () => {
    const t = convexTest(schema, modules);
    const sources = await setupSources(t);
    await t.mutation(internal.ingest.applyFixturesBatch, {
      seasonYear: 2026,
      iplt20SourceId: sources.iplt20,
      fixtures: [
        fixture({ status: "Match Completed" }, "10"),
        fixture({ status: "Won by 8 wickets" }, "11"),
        fixture({ status: "Abandoned due to rain" }, "12"),
        fixture({ status: "Delayed start" }, "13"),
        fixture({ status: "Toss" }, "14"),
        fixture({ status: "Innings Break" }, "15"),
        fixture({ status: "Live" }, "16"),
        fixture({ status: "" }, "17"),
      ],
    });
    const matches = await t.run(async (ctx) => ctx.db.query("matches").collect());
    const byMid = Object.fromEntries(
      matches.map((m) => [m.canonicalId, m.status] as const),
    );
    expect(byMid["iplt20_2026_10"]).toBe("completed");
    expect(byMid["iplt20_2026_11"]).toBe("completed");
    expect(byMid["iplt20_2026_12"]).toBe("abandoned");
    expect(byMid["iplt20_2026_13"]).toBe("delayed");
    expect(byMid["iplt20_2026_14"]).toBe("toss");
    expect(byMid["iplt20_2026_15"]).toBe("innings_break");
    expect(byMid["iplt20_2026_16"]).toBe("live");
    expect(byMid["iplt20_2026_17"]).toBe("scheduled");
  });

  it("uses a fallback displayTitle when title is empty", async () => {
    const t = convexTest(schema, modules);
    const sources = await setupSources(t);
    await t.mutation(internal.ingest.applyFixturesBatch, {
      seasonYear: 2026,
      iplt20SourceId: sources.iplt20,
      fixtures: [fixture({ title: "" })],
    });
    const matches = await t.run(async (ctx) => ctx.db.query("matches").collect());
    expect(matches[0]!.displayTitle).toBe("chennai-super-kings vs royal-challengers-bengaluru");
  });

  it("ignores entries whose entityType is not 'match'", async () => {
    const t = convexTest(schema, modules);
    const sources = await setupSources(t);
    const fakeFixtures: NormalizedFixture[] = [
      fixture({}, "1"),
      // typecast to bypass the union when sending arbitrary v.any() through the validator
      ({ ...fixture({}, "2"), entityType: "venue" } as unknown) as NormalizedFixture,
    ];
    const r = await t.mutation(internal.ingest.applyFixturesBatch, {
      seasonYear: 2026,
      iplt20SourceId: sources.iplt20,
      fixtures: fakeFixtures,
    });
    expect(r.upsertedMatches).toBe(1);
    const matches = await t.run(async (ctx) => ctx.db.query("matches").collect());
    expect(matches).toHaveLength(1);
  });

  it("schedules the match poller for live/toss/innings_break statuses", async () => {
    const t = convexTest(schema, modules);
    const sources = await setupSources(t);
    await t.mutation(internal.ingest.applyFixturesBatch, {
      seasonYear: 2026,
      iplt20SourceId: sources.iplt20,
      fixtures: [
        fixture({ status: "Live" }, "100"),
        fixture({ status: "Scheduled" }, "101"),
      ],
    });
    const scheduled = await t.run(async (ctx) =>
      ctx.db.system.query("_scheduled_functions").collect(),
    );
    const matchTickJobs = scheduled.filter((j) => /matchPoller(?:\.js)?:tick$/.test(j.name));
    const liveTickJobs = scheduled.filter((j) => /livePoller(?:\.js)?:tick$/.test(j.name));
    expect(matchTickJobs.length).toBeGreaterThanOrEqual(1);
    expect(liveTickJobs.length).toBeGreaterThanOrEqual(1);
  });

  it("reports zero upserts for an empty batch", async () => {
    const t = convexTest(schema, modules);
    const sources = await setupSources(t);
    const r = await t.mutation(internal.ingest.applyFixturesBatch, {
      seasonYear: 2026,
      iplt20SourceId: sources.iplt20,
      fixtures: [],
    });
    expect(r.upsertedMatches).toBe(0);
    const matches = await t.run(async (ctx) => ctx.db.query("matches").collect());
    expect(matches).toHaveLength(0);
  });

  it("falls back to Date.now() when scheduledStartAt is 0", async () => {
    const t = convexTest(schema, modules);
    const sources = await setupSources(t);
    const before = Date.now();
    await t.mutation(internal.ingest.applyFixturesBatch, {
      seasonYear: 2026,
      iplt20SourceId: sources.iplt20,
      fixtures: [fixture({ scheduledStartAt: 0 })],
    });
    const matches = await t.run(async (ctx) => ctx.db.query("matches").collect());
    expect(matches[0]!.scheduledStartAt).toBeGreaterThanOrEqual(before);
  });

  it("upserts the same match across different statuses preserving the row id", async () => {
    const t = convexTest(schema, modules);
    const sources = await setupSources(t);
    await t.mutation(internal.ingest.applyFixturesBatch, {
      seasonYear: 2026,
      iplt20SourceId: sources.iplt20,
      fixtures: [fixture({ status: "Scheduled" })],
    });
    const beforeIds = (
      await t.run(async (ctx) => ctx.db.query("matches").collect())
    ).map((m) => m._id);
    await t.mutation(internal.ingest.applyFixturesBatch, {
      seasonYear: 2026,
      iplt20SourceId: sources.iplt20,
      fixtures: [fixture({ status: "Match Completed" })],
    });
    const afterIds = (
      await t.run(async (ctx) => ctx.db.query("matches").collect())
    ).map((m) => m._id);
    expect(afterIds).toEqual(beforeIds);
  });
});

describe("queries on top of the upsertion pipeline", () => {
  it("listSeasonMatches returns matches sorted by scheduledStartAt", async () => {
    const t = convexTest(schema, modules);
    const sources = await setupSources(t);
    await t.mutation(internal.ingest.applyFixturesBatch, {
      seasonYear: 2026,
      iplt20SourceId: sources.iplt20,
      fixtures: [
        fixture({ scheduledStartAt: 3000 }, "c"),
        fixture({ scheduledStartAt: 1000 }, "a"),
        fixture({ scheduledStartAt: 2000 }, "b"),
      ],
    });
    const list = await t.query(api.queries.listSeasonMatches, { seasonYear: 2026 });
    type ListSeasonMatchRow = { canonicalId: string; title: string; status: string; scheduledStartAt: number };
    expect(list.map((m: ListSeasonMatchRow) => m.canonicalId)).toEqual([
      "iplt20_2026_a",
      "iplt20_2026_b",
      "iplt20_2026_c",
    ]);
  });

  it("getMatchByCanonicalId returns the upserted row", async () => {
    const t = convexTest(schema, modules);
    const sources = await setupSources(t);
    await t.mutation(internal.ingest.applyFixturesBatch, {
      seasonYear: 2026,
      iplt20SourceId: sources.iplt20,
      fixtures: [fixture()],
    });
    const m = await t.query(api.queries.getMatchByCanonicalId, {
      canonicalId: "iplt20_2026_2432",
    });
    expect(m).not.toBeNull();
    expect(m!.iplt20MatchId).toBe("2432");
  });

  it("listSeasonMatches returns [] when the season does not exist yet", async () => {
    const t = convexTest(schema, modules);
    const list = await t.query(api.queries.listSeasonMatches, { seasonYear: 2026 });
    expect(list).toEqual([]);
  });
});
