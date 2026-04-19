import { convexTest } from "convex-test";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import { convexFunctionModules as modules } from "../convex-test-modules";

function fixturesJsonResponse(body: string, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: `HTTP ${status}`,
    headers: new Headers(),
    text: async () => body,
  } as unknown as Response;
}

describe("discover.run — full extraction + upsertion pipeline", () => {
  const originalFetch = globalThis.fetch;
  beforeEach(() => {
    process.env.SCRAPE_MIN_DELAY_MS = "0";
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("returns ok with the count of upserted matches on a valid feed", async () => {
    const body = JSON.stringify({
      matchScheduleMap: [
        {
          matchInfo: {
            matchId: "2432",
            team1: { teamName: "Chennai Super Kings", teamId: "CSK" },
            team2: { teamName: "Royal Challengers Bengaluru", teamId: "RCB" },
            venue: { ground: "Chepauk", city: "Chennai" },
            startDate: "2026-03-22T14:00:00Z",
            matchNumber: 1,
            matchDesc: "Match 1",
            status: "Scheduled",
          },
        },
        {
          matchInfo: {
            matchId: "2433",
            team1: { teamName: "Mumbai Indians", teamId: "MI" },
            team2: { teamName: "Gujarat Titans", teamId: "GT" },
            venue: { ground: "Wankhede", city: "Mumbai" },
            startDate: "2026-03-23T14:00:00Z",
            matchNumber: 2,
            matchDesc: "Match 2",
            status: "Scheduled",
          },
        },
      ],
    });
    globalThis.fetch = vi.fn().mockResolvedValue(fixturesJsonResponse(body)) as unknown as typeof fetch;

    const t = convexTest(schema, modules);
    const r = await t.action(internal.discover.run, {});
    expect(r.ok).toBe(true);
    expect(r.count).toBe(2);
    const matches = await t.run(async (ctx) => ctx.db.query("matches").collect());
    expect(matches).toHaveLength(2);
  });

  it("strips a JSONP wrapper before parsing", async () => {
    const body = `cb({"matchScheduleMap":[{"matchInfo":{"matchId":"1","team1":{"teamName":"A"},"team2":{"teamName":"B"},"venue":{},"status":"Scheduled"}}]});`;
    globalThis.fetch = vi.fn().mockResolvedValue(fixturesJsonResponse(body)) as unknown as typeof fetch;

    const t = convexTest(schema, modules);
    const r = await t.action(internal.discover.run, {});
    expect(r.ok).toBe(true);
    expect(r.count).toBe(1);
  });

  it("returns ok=false when the upstream fetch fails", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(fixturesJsonResponse("server down", 500)) as unknown as typeof fetch;
    const t = convexTest(schema, modules);
    const r = await t.action(internal.discover.run, {});
    expect(r.ok).toBe(false);
    expect(r.count).toBe(0);
    expect(r.message).toContain("server down");
  });

  it("returns ok=false when the body is not valid JSON", async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(fixturesJsonResponse("<html>not json</html>")) as unknown as typeof fetch;
    const t = convexTest(schema, modules);
    const r = await t.action(internal.discover.run, {});
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/JSON parse failed/);
  });

  it("returns ok=true with a parser warning when the JSON has no schedule key", async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(fixturesJsonResponse(JSON.stringify({ unrelated: 1 }))) as unknown as typeof fetch;
    const t = convexTest(schema, modules);
    const r = await t.action(internal.discover.run, {});
    expect(r.ok).toBe(true);
    expect(r.count).toBe(0);
    expect(r.message).toMatch(/matchScheduleMap\/matches not found/);
  });

  it("works with an empty schedule (ok=true, count=0, no warnings)", async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(fixturesJsonResponse(JSON.stringify({ matchScheduleMap: [] }))) as unknown as typeof fetch;
    const t = convexTest(schema, modules);
    const r = await t.action(internal.discover.run, {});
    expect(r.ok).toBe(true);
    expect(r.count).toBe(0);
    expect(r.message).toBe("ok");
  });

  it("creates source rows as a side effect on first run", async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(fixturesJsonResponse(JSON.stringify({ matchScheduleMap: [] }))) as unknown as typeof fetch;
    const t = convexTest(schema, modules);
    await t.action(internal.discover.run, {});
    const sources = await t.run(async (ctx) => ctx.db.query("sources").collect());
    expect(sources).toHaveLength(4);
  });

  it("repeated runs are idempotent on the matches table", async () => {
    const body = JSON.stringify({
      matchScheduleMap: [
        {
          matchInfo: {
            matchId: "1",
            team1: { teamName: "A" },
            team2: { teamName: "B" },
            venue: {},
            status: "Scheduled",
          },
        },
      ],
    });
    globalThis.fetch = vi.fn().mockResolvedValue(fixturesJsonResponse(body)) as unknown as typeof fetch;
    const t = convexTest(schema, modules);
    await t.action(internal.discover.run, {});
    await t.action(internal.discover.run, {});
    const matches = await t.run(async (ctx) => ctx.db.query("matches").collect());
    expect(matches).toHaveLength(1);
  });
});
